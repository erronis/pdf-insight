import { describe, expect, it } from 'vitest';
import { AnalyzeRequestSchema } from './requestSchemas';

const VALID = { mode: 'full', fileName: 'umowa.pdf', pages: 4, text: 'Treść' };

function isValid(body: object): boolean {
  return AnalyzeRequestSchema.safeParse(body).success;
}

describe('AnalyzeRequestSchema (the client sends data only)', () => {
  it('accepts a full-mode request', () => {
    expect(isValid(VALID)).toBe(true);
  });

  it.each(['prompt', 'model', 'provider', 'system'])(
    'rejects an extra "%s" field (not an open proxy)',
    (field) => {
      expect(isValid({ ...VALID, [field]: 'x' })).toBe(false);
    },
  );

  it('rejects empty text, an empty file name and 0 pages', () => {
    expect(isValid({ ...VALID, text: '' })).toBe(false);
    expect(isValid({ ...VALID, fileName: '' })).toBe(false);
    expect(isValid({ ...VALID, pages: 0 })).toBe(false);
  });

  it('requires chunk in chunk mode and forbids it in full mode', () => {
    expect(isValid({ ...VALID, mode: 'chunk' })).toBe(false);
    expect(isValid({ ...VALID, mode: 'chunk', chunk: { index: 1, count: 3 } })).toBe(true);
    expect(isValid({ ...VALID, chunk: { index: 1, count: 3 } })).toBe(false);
  });

  it('rejects chunk.index greater than chunk.count, and more than 10 chunks', () => {
    expect(isValid({ ...VALID, mode: 'chunk', chunk: { index: 4, count: 3 } })).toBe(false);
    expect(isValid({ ...VALID, mode: 'chunk', chunk: { index: 1, count: 11 } })).toBe(false);
  });
});
