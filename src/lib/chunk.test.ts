import { describe, expect, it } from 'vitest';
import { splitIntoChunks, splitOversized } from './chunk';

/** A fake extracted text: `count` pages of `size` characters each, with page markers. */
function pages(count: number, size: number): string {
  return Array.from({ length: count }, (_, i) => `--- Page ${i + 1} ---\n${'x'.repeat(size)}`).join(
    '\n\n',
  );
}

describe('splitIntoChunks (F-08)', () => {
  it('keeps short text as one chunk', () => {
    expect(splitIntoChunks('Krótki tekst', 100)).toEqual({
      chunks: ['Krótki tekst'],
      truncated: false,
    });
  });

  it('packs whole pages into chunks no longer than the limit', () => {
    const { chunks, truncated } = splitIntoChunks(pages(10, 30), 100, 10);
    expect(truncated).toBe(false);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(100);
    // Every chunk starts at a page boundary.
    for (const chunk of chunks) expect(chunk).toMatch(/^--- Page \d+ ---/);
  });

  it('keeps every page exactly once, in order', () => {
    const { chunks } = splitIntoChunks(pages(10, 30), 100, 10);
    const found = chunks.join('\n').match(/--- Page (\d+) ---/g) ?? [];
    expect(found).toEqual(Array.from({ length: 10 }, (_, i) => `--- Page ${i + 1} ---`));
  });

  it('splits a single page that is longer than the limit', () => {
    const { chunks } = splitIntoChunks(pages(1, 250), 100, 10);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(100);
  });

  it('stops after the maximum number of chunks and marks the result as truncated', () => {
    const { chunks, truncated } = splitIntoChunks(pages(20, 80), 100, 3);
    expect(chunks).toHaveLength(3);
    expect(truncated).toBe(true);
  });
});

describe('splitOversized', () => {
  it('prefers blank lines, then spaces', () => {
    expect(splitOversized('aaaa bbbb\n\ncccc dddd', 12)).toEqual(['aaaa bbbb', 'cccc dddd']);
    expect(splitOversized('aaaa bbbb cccc', 10)).toEqual(['aaaa bbbb', 'cccc']);
  });

  it('cuts hard when there is no whitespace', () => {
    expect(splitOversized('x'.repeat(25), 10)).toEqual([
      'x'.repeat(10),
      'x'.repeat(10),
      'x'.repeat(5),
    ]);
  });
});
