// Cleans raw AI output before Zod validation (SPEC §5.3). It only cleans and never invents values:
// anything it can't fix is left as it is, so validation fails and triggers the retry.
// Pure function, shared by the Worker; no DOM or Worker APIs.

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns a copy with every string trimmed, at any depth. */
function trimDeep(value: unknown): unknown {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(trimDeep);
  if (isObject(value)) {
    const copy: JsonObject = {};
    for (const [key, child] of Object.entries(value)) copy[key] = trimDeep(child);
    return copy;
  }
  return value;
}

/** Applies `fix` to obj[key] only when the key exists, so missing fields stay missing. */
function fixField(obj: JsonObject, key: string, fix: (value: unknown) => unknown): void {
  if (key in obj) obj[key] = fix(obj[key]);
}

function emptyToNull(value: unknown): unknown {
  return value === '' ? null : value;
}

/** "pl-PL" / "PL" → "pl". Anything that isn't a string is left alone. */
function normalizeLanguage(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const [primary = ''] = value.toLowerCase().split(/[-_]/);
  return primary;
}

function toLowerCaseIfString(value: unknown): unknown {
  return typeof value === 'string' ? value.toLowerCase() : value;
}

// Symbols and local spellings the model sometimes returns instead of ISO 4217 codes.
const CURRENCY_ALIASES: Record<string, string | null> = {
  ZŁ: 'PLN',
  ZL: 'PLN',
  '€': 'EUR',
  '£': 'GBP',
  $: null, // USD, CAD, AUD…: ambiguous, so we don't guess
};

function normalizeCurrency(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  if (value === '') return null;
  const upper = value.toUpperCase();
  const alias = CURRENCY_ALIASES[upper];
  return alias === undefined ? upper : alias;
}

/** "12 500,00" → 12500, "12500.00" → 12500. Strings that aren't clearly numbers stay unchanged. */
function parseAmountValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  // Remove thousand separators. In JS regex, \s also matches the no-break spaces (U+00A0, U+202F)
  // that Polish number formatting uses.
  let candidate = value.replace(/\s/g, '');
  // Only a comma: it's the decimal separator ("12500,50"). Both "," and "." is ambiguous: leave it.
  if (candidate.includes(',') && !candidate.includes('.')) {
    candidate = candidate.replace(',', '.');
  }
  return /^-?\d+(\.\d+)?$/.test(candidate) ? Number(candidate) : value;
}

/** Drops empty strings and case-insensitive duplicates (keeps the first spelling). */
function cleanStringList(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  const seen = new Set<string>();
  const result: unknown[] = [];
  for (const item of value) {
    if (item === '') continue;
    if (typeof item === 'string') {
      const key = item.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
    }
    result.push(item);
  }
  return result;
}

function takeFirst(value: unknown, max: number): unknown {
  return Array.isArray(value) ? value.slice(0, max) : value;
}

/** Removes duplicate objects that produce the same key. Items that aren't objects are kept. */
function dedupeObjects(value: unknown, keyOf: (item: JsonObject) => string): unknown {
  if (!Array.isArray(value)) return value;
  const seen = new Set<string>();
  const result: unknown[] = [];
  for (const item of value) {
    if (isObject(item)) {
      const key = keyOf(item);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    result.push(item);
  }
  return result;
}

function lowerText(value: unknown): string {
  return typeof value === 'string' ? value.toLowerCase() : String(value);
}

function normalizeAmounts(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  const cleaned = value.map((item: unknown) => {
    if (!isObject(item)) return item;
    const amount = { ...item };
    fixField(amount, 'value', parseAmountValue);
    fixField(amount, 'currency', normalizeCurrency);
    return amount;
  });
  return dedupeObjects(
    cleaned,
    (a) => `${String(a.value)}|${String(a.currency)}|${lowerText(a.context)}`,
  );
}

function normalizeDates(value: unknown): unknown {
  return dedupeObjects(value, (d) => `${String(d.date)}|${lowerText(d.context)}`);
}

/**
 * Cleans the raw AI output: trims strings, fixes letter case and common currency spellings,
 * parses numeric strings in amounts, removes duplicates and caps list lengths.
 * Never pads lists or fills in missing fields. A non-object is returned unchanged.
 */
export function normalizeAiOutput(raw: unknown): unknown {
  const data = trimDeep(raw);
  if (!isObject(data)) return data;

  const doc = data.document;
  if (isObject(doc)) {
    fixField(doc, 'language', normalizeLanguage);
    fixField(doc, 'type', toLowerCaseIfString);
    fixField(doc, 'title', emptyToNull);
    fixField(doc, 'date', emptyToNull);
  }

  fixField(data, 'keyPoints', (v) => takeFirst(cleanStringList(v), 7));
  fixField(data, 'keywords', (v) => takeFirst(cleanStringList(v), 15));

  const entities = data.entities;
  if (isObject(entities)) {
    fixField(entities, 'organizations', cleanStringList);
    fixField(entities, 'people', cleanStringList);
  }

  fixField(data, 'amounts', normalizeAmounts);
  fixField(data, 'dates', normalizeDates);
  return data;
}
