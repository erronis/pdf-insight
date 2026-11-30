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

  it('stops with PDF_NO_TEXT before calling the API when there is no text layer', async () => {
    extractMock.mockResolvedValue({ text: '', pages: 3, nonWhitespaceChars: 0 });
    const fetchMock = workerAnswers(okResponse());

    const error: unknown = await run().catch((e: unknown) => e);

    expect((error as AppError).code).toBe('PDF_NO_TEXT');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('analyzeDocument: long documents (F-08)', () => {
  /** Three pages of 50 000 characters: more than CHUNK_CHARS, so two fragments. */
  const LONG_TEXT = [1, 2, 3].map((n) => `--- Page ${n} ---\n${'x '.repeat(25_000)}`).join('\n\n');

  /** A fake Worker: /api/analyze answers per fragment, /api/finalize writes the summary. */
  function fakeWorker(options: { failChunk?: number } = {}) {
    const calls: { path: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      const body = JSON.parse(init.body as string) as Record<string, unknown>;
      calls.push({ path, body });
      if (path === '/api/finalize') {
        const ai = validAiExtraction();
        return Promise.resolve(
          Response.json({
            data: {
              document: ai.document,
              summary: 'Podsumowanie całości.',
              keyPoints: ai.keyPoints,
              keywords: ['całość'],
            },
            provider: 'gemini',
            model: 'gemini-3.5-flash-lite',
            attempts: 1,
            durationMs: 1000,
          }),
        );
      }
      const index = (body.chunk as { index: number }).index;
      if (index === options.failChunk) {
        return Promise.resolve(
          Response.json({ error: { code: 'AI_QUOTA', message: 'quota' } }, { status: 503 }),
        );
      }
      const data = validAiExtraction();
      data.entities.organizations = [`Organizacja ${index}`, 'Wspólna sp. z o.o.'];
      return Promise.resolve(
        Response.json({
          data,
          provider: 'gemini',
          model: 'gemini-3.5-flash-lite',
          attempts: 1,
          durationMs: 1000,
        }),
      );
    });
    return calls;
  }

  it('analyzes fragments, then finalizes, and merges the lists', async () => {
    extractMock.mockResolvedValue({ text: LONG_TEXT, pages: 3, nonWhitespaceChars: 75_000 });
    const calls = fakeWorker();

    const insight = await run();

    expect(LONG_TEXT.length).toBeGreaterThan(CHUNK_CHARS);
    const chunkCalls = calls.filter((c) => c.path === '/api/analyze');
    expect(chunkCalls.map((c) => c.body.chunk)).toEqual([
      { index: 1, count: 2 },
      { index: 2, count: 2 },
    ]);
    expect(chunkCalls.every((c) => c.body.mode === 'chunk')).toBe(true);
    expect(calls.at(-1)?.path).toBe('/api/finalize');

    expect(insight.summary).toBe('Podsumowanie całości.');
    expect(insight.keywords).toEqual(['całość']);
    expect(insight.entities.organizations).toEqual([
      'Organizacja 1',
      'Wspólna sp. z o.o.',
      'Organizacja 2',
    ]);
    expect(insight.meta).toMatchObject({ chunks: 2, truncated: false });
  });

  it('reports fragment progress and the merging phase', async () => {
    extractMock.mockResolvedValue({ text: LONG_TEXT, pages: 3, nonWhitespaceChars: 75_000 });
    fakeWorker();
    const progress: string[] = [];

    await run((p) => progress.push(`${p.phase} ${p.current}/${p.total}`));

    expect(progress).toEqual(['analyzing 0/2', 'analyzing 1/2', 'analyzing 2/2', 'merging 0/1']);
  });

  it('fails the whole analysis with the error of a failed fragment', async () => {
    extractMock.mockResolvedValue({ text: LONG_TEXT, pages: 3, nonWhitespaceChars: 75_000 });
    const calls = fakeWorker({ failChunk: 2 });

    const error: unknown = await run().catch((e: unknown) => e);

    expect((error as AppError).code).toBe('AI_QUOTA');
    expect(calls.some((c) => c.path === '/api/finalize')).toBe(false);
  });
});
