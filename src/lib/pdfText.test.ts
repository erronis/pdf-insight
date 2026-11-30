// The pdf.js part needs a browser worker; here we test the pure helpers around it.
import { describe, expect, it } from 'vitest';
import { cleanExtractedText, hasTextLayer } from './pdfText';

describe('cleanExtractedText', () => {
  it('collapses runs of spaces and tabs', () => {
    expect(cleanExtractedText('Umowa  \t  serwisowa')).toBe('Umowa serwisowa');
  });

  it('collapses 3+ newlines to one blank line and trims line ends', () => {
    expect(cleanExtractedText('a  \n\n\n\n  b')).toBe('a\n\nb');
  });

  it('rejoins words hyphenated across lines, Polish letters included', () => {
    expect(cleanExtractedText('wyna-\ngrodzenie i zobo- \nwiązania')).toBe(
      'wynagrodzenie i zobowiązania',
    );
  });

  it('keeps a hyphen that is not at a line break', () => {
    expect(cleanExtractedText('Bielsko-Biała')).toBe('Bielsko-Biała');
  });

  it('removes NUL characters', () => {
    expect(cleanExtractedText('a\u0000b')).toBe('ab');
  });
});

describe('hasTextLayer (detects scans)', () => {
  it('needs at least 10 visible characters per page on average', () => {
    expect(hasTextLayer({ text: '', pages: 2, nonWhitespaceChars: 20 })).toBe(true);
    expect(hasTextLayer({ text: '', pages: 2, nonWhitespaceChars: 19 })).toBe(false);
    expect(hasTextLayer({ text: '', pages: 1, nonWhitespaceChars: 0 })).toBe(false);
  });
});
