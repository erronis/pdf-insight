// Reads and checks the Worker's variables and bindings once per request.
import { ApiError } from './errors';

/** Bindings and variables from wrangler.jsonc, secrets and .dev.vars. All optional: we check. */
export interface WorkerEnv {
  LLM_PROVIDER?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODELS?: string;
  GEMINI_THINKING_LEVEL?: string;
  ALLOWED_ORIGINS?: string;
  DAILY_REQUEST_CAP?: string;
  MAX_TEXT_CHARS?: string;
  IP_LIMITER?: RateLimit;
  USAGE?: KVNamespace;
}

export interface Config {
  provider: 'gemini' | 'anthropic';
  anthropicApiKey: string;
  anthropicModel: string;
  geminiApiKey: string;
  geminiModels: string[];
  geminiThinkingLevel: string;
  allowedOrigins: string[];
  dailyRequestCap: number;
  maxTextChars: number;
}

/** "a, b,,c" → ["a", "b", "c"] */
export function splitList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** A misconfigured Worker is our fault, not the user's: INTERNAL, with details only in the log. */
export function configError(detail: string): ApiError {
  console.error(`Config error: ${detail}`);
  return new ApiError('INTERNAL', 'Server misconfigured');
}

export function readConfig(env: WorkerEnv): Config {
  const provider = env.LLM_PROVIDER ?? 'gemini';
  if (provider !== 'gemini' && provider !== 'anthropic') {
    throw configError('LLM_PROVIDER must be "gemini" or "anthropic"');
  }
  return {
    provider,
    anthropicApiKey: env.ANTHROPIC_API_KEY ?? '',
    anthropicModel: env.ANTHROPIC_MODEL ?? '',
    geminiApiKey: env.GEMINI_API_KEY ?? '',
    geminiModels: splitList(env.GEMINI_MODELS),
    geminiThinkingLevel: env.GEMINI_THINKING_LEVEL ?? '',
    allowedOrigins: splitList(env.ALLOWED_ORIGINS),
    dailyRequestCap: positiveInt(env.DAILY_REQUEST_CAP, 300),
    maxTextChars: positiveInt(env.MAX_TEXT_CHARS, 160_000),
  };
}
