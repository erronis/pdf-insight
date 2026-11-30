// The whole analysis of one file (SPEC §8.6): read the text, send it to the Worker, compose and
// validate the result. Long documents are cut to CHUNK_CHARS until Step 6 adds chunking.
import { AnalyzeResponseSchema } from '../lib/apiContract';
import { composeInsight } from '../lib/compose';
import { CHUNK_CHARS, MAX_FILE_NAME_CHARS } from '../lib/config';
import { AppError } from '../lib/errors';
import { extractPdfText, hasTextLayer } from '../lib/pdfText';
import { InsightSchema, type Insight } from '../lib/schema';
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

export async function analyzeDocument(file: File, options: AnalyzeOptions): Promise<Insight> {
  const startedAt = Date.now();
  const { onProgress, signal } = options;

  const extracted = await extractPdfText(file, {
    signal,
    onProgress: (current, total) => onProgress({ phase: 'reading', current, total }),
  });
  if (!hasTextLayer(extracted)) throw new AppError('PDF_NO_TEXT');

  const truncated = extracted.text.length > CHUNK_CHARS;
  const text = truncated ? extracted.text.slice(0, CHUNK_CHARS) : extracted.text;

  onProgress({ phase: 'analyzing', current: 1, total: 1 });
  const response = await postJson(
    '/api/analyze',
    {
      mode: 'full',
      fileName: file.name.slice(0, MAX_FILE_NAME_CHARS),
      pages: extracted.pages,
      text,
    },
    AnalyzeResponseSchema,
    signal,
  );

  const insight = composeInsight({
    ai: response.data,
    fileName: file.name,
    pages: extracted.pages,
    meta: {
      provider: response.provider,
      model: response.model,
      durationMs: Date.now() - startedAt,
      extraction: 'text',
      chunks: 1,
      truncated,
      textChars: text.length,
    },
  });

  // Final check of exactly what will be shown and exported.
  const checked = InsightSchema.safeParse(insight);
  if (!checked.success) {
    throw new AppError('VALIDATION_FAILED', { detail: checked.error.issues[0]?.message });
  }
  return checked.data;
}
