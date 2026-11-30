// Gemini adapter (SPEC §7.2): plain fetch to the REST API, trying each configured free model in
// order when one is out of quota or unavailable.
import { z } from 'zod';
import { ProviderError, type LlmProvider, type LlmRequest, type LlmResult } from './types';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 25_000;

// finishReason values that mean "the provider refused to answer". (Any promptFeedback.blockReason
// also counts as blocked.)
const BLOCKED_REASONS = new Set([
  'SAFETY',
  'PROHIBITED_CONTENT',
  'BLOCKLIST',
  'RECITATION',
  'SPII',
]);

/** Only the parts of the response we read. Everything else is ignored. */
const GeminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional(), thought: z.boolean().optional() }))
              .optional(),
          })
          .optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
});

const GeminiErrorSchema = z.object({ error: z.object({ message: z.string() }) });

export interface GeminiOptions {
  apiKey: string;
  models: string[];
  /** e.g. "low"; empty = don't send thinkingConfig (models before Gemini 3 reject thinkingLevel). */
  thinkingLevel: string;
  /** Injected in tests; the real fetch otherwise. */
  fetchFn?: typeof fetch;
}

function buildBody(request: LlmRequest, thinkingLevel: string): Record<string, unknown> {
  return {
    systemInstruction: { parts: [{ text: request.system }] },
    contents: [{ role: 'user', parts: [{ text: request.user }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: request.jsonSchema,
      temperature: 0.2,
      maxOutputTokens: 8192,
      ...(thinkingLevel !== '' && { thinkingConfig: { thinkingLevel } }),
    },
  };
}

/** Reads the answer text, or throws blocked / truncated / unavailable. */
function readText(json: unknown): string {
  const parsed = GeminiResponseSchema.safeParse(json);
  if (!parsed.success) throw new ProviderError('unavailable', 'Unexpected Gemini response shape');

  const blockReason = parsed.data.promptFeedback?.blockReason;
  if (blockReason !== undefined)
    throw new ProviderError('blocked', `Prompt blocked: ${blockReason}`);

  const candidate = parsed.data.candidates?.[0];
  if (candidate === undefined) throw new ProviderError('unavailable', 'No candidates');

  const finishReason = candidate.finishReason ?? 'STOP';
  if (BLOCKED_REASONS.has(finishReason)) {
    throw new ProviderError('blocked', `Finished with ${finishReason}`);
  }
  if (finishReason === 'MAX_TOKENS') throw new ProviderError('truncated', 'Output hit MAX_TOKENS');

  // Thinking parts (thought: true) are the model's notes, not the answer.
  const text = (candidate.content?.parts ?? [])
    .filter((part) => part.thought !== true)
    .map((part) => part.text ?? '')
    .join('');
  if (text === '') throw new ProviderError('unavailable', 'Empty answer');
  return text;
}

async function callModel(
  options: GeminiOptions,
  model: string,
  request: LlmRequest,
  signal: AbortSignal,
): Promise<LlmResult> {
  const fetchFn = options.fetchFn ?? fetch;
  let response: Response;
  try {
    response = await fetchFn(`${API_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      // The key goes in a header, never in the URL (URLs end up in logs).
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': options.apiKey },
      body: JSON.stringify(buildBody(request, options.thinkingLevel)),
      signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    });
  } catch {
    throw new ProviderError('unavailable', `Network error or timeout (${model})`);
  }

  if (response.status === 429) throw new ProviderError('quota', `Quota (${model})`, 429);
  if (response.status >= 500) {
    throw new ProviderError('unavailable', `Server error (${model})`, response.status);
  }
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const apiError = GeminiErrorSchema.safeParse(json);
    const detail = apiError.success ? apiError.data.error.message : 'no details';
    console.error(`Gemini API error ${response.status} (${model}): ${detail}`);
    throw new ProviderError('bad_request', 'Gemini rejected the request', response.status);
  }
  return { text: readText(json), model };
}

export function createGeminiProvider(options: GeminiOptions): LlmProvider {
  async function generateJson(request: LlmRequest, signal: AbortSignal): Promise<LlmResult> {
    let sawQuota = false;
    for (const model of options.models) {
      try {
        return await callModel(options, model, request, signal);
      } catch (error) {
        // Quota and outages: try the next model. Anything else (blocked, bad request) is final.
        if (!(error instanceof ProviderError)) throw error;
        if (error.kind === 'quota') sawQuota = true;
        else if (error.kind !== 'unavailable') throw error;
        console.warn(`Gemini model ${model} failed (${error.kind}), trying the next one`);
      }
    }
    throw sawQuota
      ? new ProviderError('quota', 'All Gemini models are out of quota', 429)
      : new ProviderError('unavailable', 'All Gemini models are unavailable');
  }

  return {
    name: 'gemini',
    defaultModel: options.models[0] ?? '',
    supportsPdf: false, // true once Step 8 adds the Files API upload
    generateJson,
  };
}
