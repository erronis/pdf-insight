// The AI output pipeline (SPEC §7.5, brief §04):
// call → JSON.parse → normalize → Zod validate → on failure exactly 1 retry → error.
import type { z } from 'zod';
import { normalizeAiOutput } from '../../src/lib/normalize';
import { toProviderJsonSchema } from '../../src/lib/providerSchema';
import { ApiError } from './errors';
import { buildRetryNote } from './prompt';
import { ProviderError, type LlmProvider } from './providers/types';

const MAX_ATTEMPTS = 2;

export interface StructuredResult<T> {
  data: T;
  model: string;
  attempts: number;
}

/** Provider failures that a retry can't fix become API errors right away. */
function toApiError(error: ProviderError): ApiError {
  switch (error.kind) {
    case 'quota':
      return new ApiError('AI_QUOTA', 'AI provider quota exhausted');
    case 'unavailable':
      return new ApiError('AI_UNAVAILABLE', 'AI provider unavailable');
    case 'blocked':
      return new ApiError('AI_BLOCKED', 'AI provider blocked the request');
    default:
      return new ApiError('INTERNAL', 'AI provider rejected the request');
  }
}

/** "keyPoints: Too small…" — short, readable issues for the retry note. */
function formatIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 5).map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '(root)';
    return `${path}: ${issue.message}`;
  });
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

export async function runStructured<T>(
  provider: LlmProvider,
  prompt: { system: string; user: string },
  schema: z.ZodType<T>,
  signal: AbortSignal,
): Promise<StructuredResult<T>> {
  const jsonSchema = toProviderJsonSchema(schema);
  let issues: string[] = [];

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const user = attempt === 1 ? prompt.user : prompt.user + buildRetryNote(issues);

    let text: string;
    let model: string;
    try {
      ({ text, model } = await provider.generateJson(
        { system: prompt.system, user, jsonSchema },
        signal,
      ));
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      if (error.kind !== 'truncated') throw toApiError(error);
      issues = ['the output was cut off (too long); write shorter values'];
      console.warn(`Attempt ${attempt}: output truncated`);
      continue;
    }

    const parsed = parseJson(text);
    if (!parsed.ok) {
      issues = ['the answer was not valid JSON'];
      console.warn(`Attempt ${attempt}: invalid JSON`);
      continue;
    }

    const check = schema.safeParse(normalizeAiOutput(parsed.value));
    if (check.success) return { data: check.data, model, attempts: attempt };

    issues = formatIssues(check.error);
    console.warn(`Attempt ${attempt}: ${check.error.issues.length} validation issue(s)`);
  }

  throw new ApiError('AI_INVALID_RESPONSE', `AI output invalid after ${MAX_ATTEMPTS} attempts`);
}
