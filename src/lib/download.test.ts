import { describe, expect, it } from 'vitest';
import { downloadFileName } from './download';

describe('downloadFileName', () => {
  it('uses the PDF name with .insight.json', () => {
    expect(downloadFileName('umowa.pdf')).toBe('umowa.insight.json');
  });

  it('keeps Polish letters and replaces spaces and symbols', () => {
    expect(downloadFileName('Oferta dla Żabki (v2).PDF')).toBe('Oferta_dla_Żabki_v2_.insight.json');
  });

  it('falls back to "dokument" when nothing usable is left', () => {
    expect(downloadFileName('.pdf')).toBe('dokument.insight.json');
    expect(downloadFileName('???.pdf')).toBe('dokument.insight.json');
  });
});
