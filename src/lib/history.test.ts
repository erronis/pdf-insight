import { describe, expect, it } from 'vitest';
import { composeInsight } from './compose';
import {
  HISTORY_KEY,
  MAX_HISTORY,
  clearHistory,
  loadHistory,
  removeFromHistory,
  saveToHistory,
  type StorageLike,
} from './history';
import type { Insight } from './schema';
import { validAiExtraction } from './testFixtures';

/** In-memory storage. `failWrites` makes the next N setItem calls throw "storage full". */
function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage = {
    failWrites: 0,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (storage.failWrites > 0) {
        storage.failWrites -= 1;
        throw new DOMException('full', 'QuotaExceededError');
      }
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
  return storage satisfies StorageLike;
}

function insight(fileName: string): Insight {
  return composeInsight({
    ai: validAiExtraction(),
    fileName,
    pages: 1,
    meta: {
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      durationMs: 1000,
      extraction: 'text',
      chunks: 1,
      truncated: false,
      textChars: 100,
    },
    now: new Date('2026-12-01T10:00:00.000Z'),
  });
}

function save(storage: StorageLike, fileName: string, id = fileName) {
  return saveToHistory(storage, insight(fileName), new Date('2026-12-01T10:00:00.000Z'), id);
}

const names = (entries: { insight: Insight }[]) => entries.map((e) => e.insight.document.fileName);

describe('history (F-09)', () => {
  it('starts empty', () => {
    expect(loadHistory(fakeStorage())).toEqual([]);
  });

  it('saves results newest first and reads them back', () => {
    const storage = fakeStorage();
    save(storage, 'a.pdf');
    save(storage, 'b.pdf');
    expect(names(loadHistory(storage))).toEqual(['b.pdf', 'a.pdf']);
  });

  it(`keeps only the newest ${MAX_HISTORY}`, () => {
    const storage = fakeStorage();
    for (let i = 1; i <= 12; i++) save(storage, `${i}.pdf`);
    const entries = loadHistory(storage);
    expect(entries).toHaveLength(MAX_HISTORY);
    expect(names(entries)[0]).toBe('12.pdf');
    expect(names(entries)).not.toContain('1.pdf');
  });

  it('removes one entry and clears all', () => {
    const storage = fakeStorage();
    save(storage, 'a.pdf');
    save(storage, 'b.pdf');
    expect(names(removeFromHistory(storage, 'a.pdf'))).toEqual(['b.pdf']);
    clearHistory(storage);
    expect(loadHistory(storage)).toEqual([]);
  });

  it('skips corrupted entries and keeps the valid ones', () => {
    const storage = fakeStorage();
    save(storage, 'ok.pdf');
    const stored = JSON.parse(storage.getItem(HISTORY_KEY) ?? '[]') as unknown[];
    stored.push({ id: 'x', savedAt: 'yesterday', insight: { summary: 'garbage' } }, 42, null);
    storage.setItem(HISTORY_KEY, JSON.stringify(stored));
    expect(names(loadHistory(storage))).toEqual(['ok.pdf']);
  });

  it.each([['not json {'], ['{"an":"object"}'], ['"a string"']])(
    'returns an empty list for unreadable storage: %s',
    (value) => {
      expect(loadHistory(fakeStorage({ [HISTORY_KEY]: value }))).toEqual([]);
    },
  );

  it('drops the oldest entry and retries once when storage is full', () => {
    const storage = fakeStorage();
    save(storage, 'a.pdf');
    save(storage, 'b.pdf');
    storage.failWrites = 1;
    expect(names(save(storage, 'c.pdf'))).toEqual(['c.pdf', 'b.pdf']);
  });

  it('gives up silently when storage stays full', () => {
    const storage = fakeStorage();
    save(storage, 'a.pdf');
    storage.failWrites = 2;
    expect(names(save(storage, 'b.pdf'))).toEqual(['a.pdf']);
  });
});
