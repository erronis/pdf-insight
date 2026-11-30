// Extracts the text layer of a PDF in the browser with pdf.js (SPEC §8.4).
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { AppError } from './errors';

export interface ExtractedText {
  text: string;
  pages: number;
  /** Letters/digits/punctuation count, used to detect scans without a text layer. */
  nonWhitespaceChars: number;
}

export interface ExtractOptions {
  onProgress: (page: number, pages: number) => void;
  signal: AbortSignal;
}

/**
 * Tidies the raw text: removes NUL characters, collapses runs of spaces and blank lines, and
 * rejoins words split by a hyphen at the end of a line ("umo-\nwa" → "umowa").
 */
export function cleanExtractedText(raw: string): string {
  return raw
    .replaceAll('\u0000', '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/(\p{L})-\n(\p{L})/gu, '$1$2')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** A PDF counts as having text when it averages at least 10 visible characters per page. */
export function hasTextLayer(result: ExtractedText): boolean {
  return result.nonWhitespaceChars >= 10 * result.pages;
}

function throwIfCancelled(signal: AbortSignal): void {
  if (signal.aborted) throw new AppError('CANCELLED');
}

export async function extractPdfText(file: File, options: ExtractOptions): Promise<ExtractedText> {
  // pdf.js is large: load it only when the first file is picked.
  const pdfjs = await import('pdfjs-dist');
  // The worker is a separate file. Vite's `?url` import gives its final URL, including the
  // /pdf-insight/ base path on GitHub Pages (the "pdf.js worker path" trap from the brief).
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    // WebAssembly only speeds up image decoding, which text extraction never uses. Turning it off
    // lets the Content-Security-Policy stay strict (no 'wasm-unsafe-eval').
    useWasm: false,
  });
  try {
    let pdf;
    try {
      pdf = await loadingTask.promise;
    } catch (error) {
      if (error instanceof pdfjs.PasswordException) throw new AppError('PDF_ENCRYPTED');
      throw new AppError('PDF_CORRUPT', { detail: error instanceof Error ? error.name : '' });
    }

    const parts: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      throwIfCancelled(options.signal);
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      // Page markers let Step 6 split long documents at page boundaries.
      parts.push(`\n\n--- Page ${pageNumber} ---\n`);
      for (const item of content.items) {
        if ('str' in item) parts.push(item.str, item.hasEOL ? '\n' : ' ');
      }
      options.onProgress(pageNumber, pdf.numPages);
    }

    const text = cleanExtractedText(parts.join(''));
    const visibleText = text.replace(/--- Page \d+ ---/g, '');
    return {
      text,
      pages: pdf.numPages,
      nonWhitespaceChars: visibleText.replace(/\s/g, '').length,
    };
  } finally {
    // Frees the worker and the document's memory, also after errors and cancellation.
    await loadingTask.destroy();
  }
}
