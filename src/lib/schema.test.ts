import { describe, expect, it } from 'vitest';
import { AiExtractionSchema, DOCUMENT_TYPES, InsightSchema, isRealCalendarDate } from './schema';

/**
 * The brief §04 example plus the added `meta` field. The brief's example lists one keyPoint
 * although its own rule says 3–7, so two more are added here (as in SPEC §5.5).
 */
function briefExample() {
  return {
    document: {
      fileName: 'umowa.pdf',
      pages: 4,
      language: 'pl',
      type: 'umowa',
      title: 'Umowa serwisowa',
      date: '2026-09-01',
    },
    summary: 'Umowa określa zasady świadczenia usług serwisowych.',
    keyPoints: ['Okres umowy 12 mies.', 'Wynagrodzenie 12 500 PLN', 'SLA 24 h'],
    entities: { organizations: ['Przykład sp. z o.o.'], people: [] as string[] },
    amounts: [{ value: 12500.0, currency: 'PLN' as string | null, context: 'wynagrodzenie' }],
    dates: [{ date: '2026-10-01', context: 'termin płatności' }],
    keywords: ['serwis', 'SLA'],
    meta: {
      schemaVersion: '1.0',
      provider: 'gemini',
      model: 'test-model',
      analyzedAt: '2026-12-01T10:00:00.000Z',
      durationMs: 8400,
      extraction: 'text',
      chunks: 1,
      truncated: false,
      textChars: 9120,
    },
  };
}

type Example = ReturnType<typeof briefExample>;

/** Validates the example after applying one change to a fresh copy. */
function isValidWith(change: (example: Example) => void): boolean {
  const example = briefExample();
  change(example);
  return InsightSchema.safeParse(example).success;
}

/** Same, but for an arbitrary value at a path the typed example can't hold (e.g. a string value). */
function isValidWithRaw(change: (example: Record<string, unknown>) => void): boolean {
  const example: Record<string, unknown> = briefExample();
  change(example);
  return InsightSchema.safeParse(example).success;
}

function listOf(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `Punkt ${i + 1}`);
}

describe('InsightSchema: overall shape (brief §04)', () => {
  it('accepts the brief §04 example with meta', () => {
    expect(InsightSchema.safeParse(briefExample()).success).toBe(true);
  });

  it('accepts extra unknown fields (fields may be added) and strips them', () => {
    const example = { ...briefExample(), extraField: 'x' };
    const result = InsightSchema.safeParse(example);
    expect(result.success).toBe(true);
    expect(result.success && 'extraField' in result.data).toBe(false);
  });

  it('outputs document.fileName and pages first, as in the brief', () => {
    const parsed = InsightSchema.parse(briefExample());
    expect(Object.keys(parsed.document).slice(0, 2)).toEqual(['fileName', 'pages']);
  });

  it.each([
    ['summary', (e: Record<string, unknown>) => delete e.summary],
    ['keyPoints', (e: Record<string, unknown>) => delete e.keyPoints],
    ['entities', (e: Record<string, unknown>) => delete e.entities],
    ['meta', (e: Record<string, unknown>) => delete e.meta],
  ])('rejects a missing %s', (_name, remove) => {
    expect(isValidWithRaw(remove)).toBe(false);
  });

  it('rejects a missing entities.people', () => {
    expect(
      isValidWith((e) => {
        const entities: Record<string, unknown> = e.entities;
        delete entities.people;
      }),
    ).toBe(false);
  });

  it('rejects a missing document.type', () => {
    expect(
      isValidWith((e) => {
        const doc: Record<string, unknown> = e.document;
        delete doc.type;
      }),
    ).toBe(false);
  });
});

describe('keyPoints: 3–7 items', () => {
  it.each([
    [2, false],
    [3, true],
    [7, true],
    [8, false],
  ])('%i items → valid: %s', (count, expected) => {
    expect(isValidWith((e) => (e.keyPoints = listOf(count)))).toBe(expected);
  });

  it('rejects an empty string as a key point', () => {
    expect(isValidWith((e) => (e.keyPoints = ['a', 'b', '']))).toBe(false);
  });
});

describe('document.type: faktura | umowa | oferta | raport | inne', () => {
  it.each(DOCUMENT_TYPES)('accepts "%s"', (type) => {
    expect(isValidWith((e) => (e.document.type = type))).toBe(true);
  });

  it('rejects "invoice" (values stay in Polish)', () => {
    expect(isValidWith((e) => (e.document.type = 'invoice'))).toBe(false);
  });
});

describe('document.language: ISO 639-1', () => {
  it.each([
    ['pl', true],
    ['en', true],
    ['pol', false],
    ['PL', false],
    ['', false],
  ])('"%s" → valid: %s', (language, expected) => {
    expect(isValidWith((e) => (e.document.language = language))).toBe(expected);
  });
});

describe('dates: ISO 8601 (YYYY, YYYY-MM, YYYY-MM-DD), real calendar dates', () => {
  it.each([
    ['2026-10-01', true],
    ['2026-10', true],
    ['2026', true],
    ['2028-02-29', true],
    ['01.10.2026', false],
    ['2026-13-01', false],
    ['2026-02-30', false],
    ['2026-02-29', false],
    ['2026-1-5', false],
    ['2026-10-01T10:00', false],
  ])('dates[].date "%s" → valid: %s', (date, expected) => {
    expect(isValidWith((e) => (e.dates = [{ date, context: 'termin' }]))).toBe(expected);
  });

  it('accepts document.date: null (no information = null)', () => {
    expect(isValidWith((e) => ((e.document as { date: string | null }).date = null))).toBe(true);
  });

  it('rejects document.date in a non-ISO format', () => {
    expect(isValidWith((e) => (e.document.date = '01.09.2026'))).toBe(false);
  });

  it('accepts document.title: null', () => {
    expect(isValidWith((e) => ((e.document as { title: string | null }).title = null))).toBe(true);
  });
});

describe('isRealCalendarDate', () => {
  it('handles month lengths and leap years', () => {
    expect(isRealCalendarDate('2026-04-30')).toBe(true);
    expect(isRealCalendarDate('2026-04-31')).toBe(false);
    expect(isRealCalendarDate('2000-02-29')).toBe(true); // divisible by 400
    expect(isRealCalendarDate('1900-02-29')).toBe(false); // divisible by 100, not 400
    expect(isRealCalendarDate('2026-00')).toBe(false);
    expect(isRealCalendarDate('2026-10-00')).toBe(false);
  });
});

describe('amounts: currency is ISO 4217 or null', () => {
  it.each([
    ['PLN', true],
    ['EUR', true],
    [null, true],
    ['zł', false],
    ['pln', false],
    ['PL', false],
  ])('currency %j → valid: %s', (currency, expected) => {
    expect(isValidWith((e) => (e.amounts[0]!.currency = currency))).toBe(expected);
  });
});

describe('amounts: value is a finite number', () => {
  it('accepts 12500.5', () => {
    expect(isValidWith((e) => (e.amounts[0]!.value = 12500.5))).toBe(true);
  });

  it.each([
    ['the string "12500"', '12500'],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('rejects %s', (_label, value) => {
    expect(
      isValidWith((e) => {
        const amount: Record<string, unknown> = e.amounts[0]!;
        amount.value = value;
      }),
    ).toBe(false);
  });

  it('rejects an amount without context', () => {
    expect(isValidWith((e) => (e.amounts[0]!.context = ''))).toBe(false);
  });
});

describe('entities: [] when empty, never null', () => {
  it('accepts people: []', () => {
    expect(isValidWith((e) => (e.entities.people = []))).toBe(true);
  });

  it('rejects people: null', () => {
    expect(
      isValidWith((e) => {
        const entities: Record<string, unknown> = e.entities;
        entities.people = null;
      }),
    ).toBe(false);
  });
});

describe('keywords and summary limits', () => {
  it('accepts 0 keywords and rejects 16', () => {
    expect(isValidWith((e) => (e.keywords = []))).toBe(true);
    expect(isValidWith((e) => (e.keywords = listOf(16)))).toBe(false);
  });

  it('rejects an empty summary and one over 1500 characters', () => {
    expect(isValidWith((e) => (e.summary = ''))).toBe(false);
    expect(isValidWith((e) => (e.summary = 'a'.repeat(1501)))).toBe(false);
  });
});

describe('AiExtractionSchema (what the model returns)', () => {
  it('accepts the example without fileName, pages and meta', () => {
    const { document, summary, keyPoints, entities, amounts, dates, keywords } = briefExample();
    const aiOutput = {
      document: {
        language: document.language,
        type: document.type,
        title: document.title,
        date: document.date,
      },
      summary,
      keyPoints,
      entities,
      amounts,
      dates,
      keywords,
    };
    expect(AiExtractionSchema.safeParse(aiOutput).success).toBe(true);
  });
});
