import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, validateFile } from './validateFile';

const PDF_HEAD = '%PDF-1.7\n%âãÏÓ\n';

function pdfFile(name = 'umowa.pdf', type = 'application/pdf', content = `${PDF_HEAD}1 0 obj`) {
  return new File([content], name, { type });
}

async function errorCodeOf(files: File[]): Promise<string | undefined> {
  const result = await validateFile(files);
  return result !== null && 'error' in result ? result.error.code : undefined;
}

describe('validateFile (F-01: only PDF, max 10 MB)', () => {
  it('accepts a valid PDF', async () => {
    const file = pdfFile();
    expect(await validateFile([file])).toEqual({ file });
  });

  it('ignores an empty selection (dialog cancelled)', async () => {
    expect(await validateFile([])).toBeNull();
  });

  it('rejects more than one file', async () => {
    expect(await errorCodeOf([pdfFile(), pdfFile('b.pdf')])).toBe('FILE_MULTIPLE');
  });

  it('rejects an empty file', async () => {
    expect(await errorCodeOf([new File([], 'pusty.pdf', { type: 'application/pdf' })])).toBe(
      'FILE_EMPTY',
    );
  });

  it('rejects a file over 10 MB', async () => {
    const big = new File([new Uint8Array(MAX_FILE_BYTES + 1)], 'duzy.pdf', {
      type: 'application/pdf',
    });
    expect(await errorCodeOf([big])).toBe('FILE_TOO_LARGE');
  });

  it('accepts exactly 10 MB', async () => {
    const content = new Uint8Array(MAX_FILE_BYTES);
    content.set(new TextEncoder().encode(PDF_HEAD));
    const file = new File([content], 'max.pdf', { type: 'application/pdf' });
    expect(await validateFile([file])).toEqual({ file });
  });

  it('rejects a wrong extension and type', async () => {
    expect(await errorCodeOf([pdfFile('notatki.txt', 'text/plain')])).toBe('FILE_NOT_PDF');
  });

  it('accepts .pdf with an empty type (some systems send none)', async () => {
    const file = pdfFile('skan.PDF', '');
    expect(await validateFile([file])).toEqual({ file });
  });

  it('rejects a renamed text file without the %PDF- signature (T7)', async () => {
    const fake = pdfFile('fake.pdf', 'application/pdf', 'To nie jest plik PDF.');
    expect(await errorCodeOf([fake])).toBe('FILE_NOT_PDF');
  });
});
