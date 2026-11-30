// The whole analysis of one file (SPEC §8.6, §8.9): read the text, send it to the Worker (in
// fragments if it's long), compose and validate the result.
import { AnalyzeResponseSchema, FinalizeResponseSchema } from '../lib/apiContract';
import { splitIntoChunks } from '../lib/chunk';
import { composeInsight } from '../lib/compose';
import { CONCURRENCY, MAX_FILE_NAME_CHARS } from '../lib/config';
import { AppError } from '../lib/errors';
import { mergeExtractions, toFinalizeFragments } from '../lib/merge';
import { extractPdfText, hasTextLayer } from '../lib/pdfText';
import { mapWithConcurrency } from '../lib/promisePool';
import { InsightSchema, type AiExtraction, type Insight } from '../lib/schema';
import { postJson } from './client';

export type Phase = 'reading' | 'analyzing' | 'merging';

export interface Progress {
  phase: Phase;
  current: number;
  total: number;
}

export interface AnalyzeOptions {
  onProgress: (progress: Progress) => void;
  signal: AbortSignal;
}

interface DocumentInfo {
  fileName: string;
  pages: number;
}

/** What the AI produced, plus which provider and model answered. */
interface AiResult {
  ai: AiExtraction;
  provider: 'gemini' | 'anthropic';
  model: string;
}

/** Short documents: one request with the whole text. */
async function analyzeWhole(text: string, info: DocumentInfo, options: AnalyzeOptions) {
  options.onProgress({ phase: 'analyzing', current: 0, total: 1 });
  const response = await postJson(
    '/api/analyze',
    { mode: 'full', ...info, text },
    AnalyzeResponseSchema,
    options.signal,
  );
  return { ai: response.data, provider: response.provider, model: response.model };
}

/**
 * Long documents: analyze fragments (CONCURRENCY at a time), merge the lists in code, then one
 * /api/finalize call writes the summary, key points and keywords for the whole document.
 */
async function analyzeInChunks(
  chunks: string[],
  info: DocumentInfo,
  options: AnalyzeOptions,
): Promise<AiResult> {
  const { onProgress, signal } = options;
  // If one fragment fails, stop the others: the whole analysis fails anyway (simple and honest),
  // and this saves the free API quota.
  const stopOthers = new AbortController();
  const chunkSignal = AbortSignal.any([signal, stopOthers.signal]);

  let finished = 0;
  onProgress({ phase: 'analyzing', current: 0, total: chunks.length });
  let responses;
  try {
    responses = await mapWithConcurrency(chunks, CONCURRENCY, async (text, index) => {
      const response = await postJson(
        '/api/analyze',
        { mode: 'chunk', ...info, text, chunk: { index: index + 1, count: chunks.length } },
        AnalyzeResponseSchema,
        chunkSignal,
      );
      finished += 1;
      onProgress({ phase: 'analyzing', current: finished, total: chunks.length });
      return response;
    });
  } catch (error) {
    stopOthers.abort();
    throw error;
  }

  onProgress({ phase: 'merging', current: 0, total: 1 });
  const parts = responses.map((response) => response.data);
  const final = await postJson(
    '/api/finalize',
    { ...info, fragments: toFinalizeFragments(parts) },
    FinalizeResponseSchema,
    signal,
  );
  const merged = mergeExtractions(parts);

  return {
    ai: {
      document: final.data.document,
      summary: final.data.summary,
      keyPoints: final.data.keyPoints,
      entities: merged.entities,
      amounts: merged.amounts,
      dates: merged.dates,
      keywords: final.data.keywords,
    },
    provider: final.provider,
    model: final.model,
  };
}

export async function analyzeDocument(file: File, options: AnalyzeOptions): Promise<Insight> {
  const startedAt = Date.now();

  const extracted = await extractPdfText(file, {
    signal: options.signal,
    onProgress: (current, total) => options.onProgress({ phase: 'reading', current, total }),
  });
  if (!hasTextLayer(extracted)) throw new AppError('PDF_NO_TEXT');

  const { chunks, truncated } = splitIntoChunks(extracted.text);
  const info = { fileName: file.name.slice(0, MAX_FILE_NAME_CHARS), pages: extracted.pages };
  const result =
    chunks.length === 1 && chunks[0] !== undefined
      ? await analyzeWhole(chunks[0], info, options)
      : await analyzeInChunks(chunks, info, options);

  const insight = composeInsight({
    ai: result.ai,
    fileName: file.name,
    pages: extracted.pages,
    meta: {
      provider: result.provider,
      model: result.model,
      durationMs: Date.now() - startedAt,
      extraction: 'text',
      chunks: chunks.length,
      truncated,
      textChars: chunks.reduce((sum, chunk) => sum + chunk.length, 0),
    },
  });

  // Final check of exactly what will be shown and exported.
  const checked = InsightSchema.safeParse(insight);
  if (!checked.success) {
    throw new AppError('VALIDATION_FAILED', { detail: checked.error.issues[0]?.message });
  }
  return checked.data;
}
