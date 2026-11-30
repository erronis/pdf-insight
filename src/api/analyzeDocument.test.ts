// The analysis flow with fake text extraction and a fake Worker.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHUNK_CHARS } from '../lib/config';
import { AppError } from '../lib/errors';
import { extractPdfText } from '../lib/pdfText';
import { validAiExtraction } from '../lib/testFixtures';
import { analyzeDocument, type Progress } from './analyzeDocument';

// Replace only extractPdfText (pdf.js needs a browser); keep the real hasTextLayer.
vi.mock('../lib/pdfText', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/pdfText')>()),
  extractPdfText: vi.fn(),
}));

const extractMock = vi.mocked(extractPdfText);

function workerAnswers(response: Response) {
  const fetchMock = vi.fn(() => Promise.resolve(response));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function okResponse() {
  return Response.json({
    data: validAiExtraction(),
    provider: 'anthropic',
    model: 'claude-haiku-5-5',
    attempts: 1,
    durationMs: 3000,
  });
}

function sentBody(fetchMock: ReturnType<typeof workerAnswers>): Record<string, unknown> {
  const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
  // The client always sends a JSON string body.
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

const file = new File(['%PDF-'], 'umowa.pdf', { type: 'application/pdf' });

function run(onProgress: (p: Progress) => void = () => undefined) {
  return analyzeDocument(file, { onProgress, signal: new AbortController().signal });
}

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', 'https://api.example.test');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  extractMock.mockReset();
});

describe('analyzeDocument', () => {
  it('sends the extracted text and returns a valid Insight', async () => {
    extractMock.mockResolvedValue({ text: 'Treść umowy', pages: 4, nonWhitespaceChars: 500 });
    const fetchMock = workerAnswers(okResponse());

    const insight = await run();

    expect(sentBody(fetchMock)).toEqual({
      mode: 'full',
      fileName: 'umowa.pdf',
      pages: 4,
      text: 'Treść umowy',
    });
    expect(insight.document).toMatchObject({ fileName: 'umowa.pdf', pages: 4, type: 'umowa' });
    expect(insight.meta).toMatchObject({ model: 'claude-haiku-5-5', chunks: 1, truncated: false });
  });

  it('reports the reading and analyzing phases', async () => {
    extractMock.mockImplementation((_file, options) => {
      options.onProgress(1, 1);
      return Promise.resolve({ text: 'Treść', pages: 1, nonWhitespaceChars: 100 });
    });
    workerAnswers(okResponse());
    const phases: string[] = [];
    await run((p) => phases.push(p.phase));
    expect(phases).toEqual(['reading', 'analyzing']);
  });

  it('cuts very long text to CHUNK_CHARS and marks the result as truncated', async () => {
    const long = 'a'.repeat(CHUNK_CHARS + 10);
    extractMock.mockResolvedValue({ text: long, pages: 100, nonWhitespaceChars: long.length });
    const fetchMock = workerAnswers(okResponse());

    const insight = await run();

    expect(String(sentBody(fetchMock).text)).toHaveLength(CHUNK_CHARS);
    expect(insight.meta).toMatchObject({ truncated: true, textChars: CHUNK_CHARS });
  });

  it('stops with PDF_NO_TEXT before calling the API when there is no text layer', async () => {
    extractMock.mockResolvedValue({ text: '', pages: 3, nonWhitespaceChars: 0 });
    const fetchMock = workerAnswers(okResponse());

    const error: unknown = await run().catch((e: unknown) => e);

    expect((error as AppError).code).toBe('PDF_NO_TEXT');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
