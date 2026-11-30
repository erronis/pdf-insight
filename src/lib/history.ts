// Analysis history in localStorage (F-09, SPEC §8.10). Only results are stored, never the PDF or
// its text. Functions take a Storage-like object so tests can use a fake one.
import { z } from 'zod';
import { InsightSchema, type Insight } from './schema';

export const HISTORY_KEY = 'pdf-insight:history:v1';
export const MAX_HISTORY = 10;

export const HistoryEntrySchema = z.object({
  id: z.string().min(1),
  savedAt: z.iso.datetime(),
  insight: InsightSchema,
});

export type HistoryEntry = z.infer<typeof HistoryEntrySchema>;

/** The part of the Web Storage API we use (window.localStorage, or a fake in tests). */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Reads the history, newest first. Anything that isn't a valid entry (edited by hand, old format,
 * broken JSON) is skipped silently: a bad entry must never crash the app.
 */
export function loadHistory(storage: StorageLike): HistoryEntry[] {
  let raw: unknown;
  try {
    raw = JSON.parse(storage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const entries: HistoryEntry[] = [];
  for (const item of raw) {
    const parsed = HistoryEntrySchema.safeParse(item);
    if (parsed.success) entries.push(parsed.data);
  }
  return entries.slice(0, MAX_HISTORY);
}

function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'QuotaExceededError';
}

/**
 * Writes the list. When storage is full, drops the oldest entry and tries once more; after that
 * gives up silently (history is a convenience, not worth an error message). Returns what was saved.
 */
function writeHistory(storage: StorageLike, entries: HistoryEntry[]): HistoryEntry[] {
  try {
    storage.setItem(HISTORY_KEY, JSON.stringify(entries));
    return entries;
  } catch (error) {
    if (!isQuotaError(error) || entries.length <= 1) return loadHistory(storage);
    const smaller = entries.slice(0, -1);
    try {
      storage.setItem(HISTORY_KEY, JSON.stringify(smaller));
      return smaller;
    } catch {
      return loadHistory(storage);
    }
  }
}

/** Adds a fresh analysis at the top and keeps the newest MAX_HISTORY. */
export function saveToHistory(
  storage: StorageLike,
  insight: Insight,
  now: Date = new Date(),
  id: string = crypto.randomUUID(),
): HistoryEntry[] {
  const entry: HistoryEntry = { id, savedAt: now.toISOString(), insight };
  return writeHistory(storage, [entry, ...loadHistory(storage)].slice(0, MAX_HISTORY));
}

export function removeFromHistory(storage: StorageLike, id: string): HistoryEntry[] {
  return writeHistory(
    storage,
    loadHistory(storage).filter((entry) => entry.id !== id),
  );
}

export function clearHistory(storage: StorageLike): void {
  storage.removeItem(HISTORY_KEY);
}
