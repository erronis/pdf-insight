// Splits long text into fragments for separate analysis (SPEC §8.9, F-08). Whole pages are kept
// together where possible, using the "--- Page N ---" markers from pdfText.ts.
import { CHUNK_CHARS, MAX_CHUNKS } from './config';

export interface Chunks {
  chunks: string[];
  /** True when text was left over after MAX_CHUNKS fragments. */
  truncated: boolean;
}

/** Splits before each page marker, keeping the marker with its page. */
function splitIntoPages(text: string): string[] {
  return text.split(/(?=--- Page \d+ ---)/).filter((page) => page.trim() !== '');
}

/**
 * Cuts one oversized piece into parts of at most `max` characters: at a blank line if possible,
 * otherwise at the last space, otherwise exactly at `max`.
 */
export function splitOversized(text: string, max: number): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const window = rest.slice(0, max);
    let cut = window.lastIndexOf('\n\n');
    if (cut <= 0) cut = window.search(/\s\S*$/); // last whitespace in the window
    if (cut <= 0) cut = max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut);
  }
  if (rest.trim() !== '') parts.push(rest.trim());
  return parts;
}

/** Packs pages greedily into fragments of at most `max` characters. */
function packPages(pages: string[], max: number): string[] {
  const chunks: string[] = [];
  let current = '';
  for (const page of pages) {
    const pieces = page.length > max ? splitOversized(page, max) : [page];
    for (const piece of pieces) {
      const separator = current === '' ? '' : '\n\n';
      if (current !== '' && current.length + separator.length + piece.length > max) {
        chunks.push(current);
        current = piece;
      } else {
        current += separator + piece;
      }
    }
  }
  if (current !== '') chunks.push(current);
  return chunks;
}

export function splitIntoChunks(
  text: string,
  maxChars: number = CHUNK_CHARS,
  maxChunks: number = MAX_CHUNKS,
): Chunks {
  if (text.length <= maxChars) return { chunks: [text], truncated: false };
  const all = packPages(splitIntoPages(text), maxChars);
  return { chunks: all.slice(0, maxChunks), truncated: all.length > maxChunks };
}
