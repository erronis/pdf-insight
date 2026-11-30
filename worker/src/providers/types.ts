// The provider interface (SPEC §7.1). The rest of the Worker only talks to LlmProvider, so
// switching between Gemini and Claude is one variable (LLM_PROVIDER).

export type ProviderName = 'gemini' | 'anthropic';

export interface LlmRequest {
  /** Fixed system prompt from prompt.ts. */
  system: string;
  /** User message from prompt.ts, with the document text inside <document> delimiters. */
  user: string;
  /** JSON Schema the answer must follow (from toProviderJsonSchema). */
  jsonSchema: Record<string, unknown>;
}

export interface LlmResult {
  /** The raw JSON text the model returned (parsed and validated by analyze.ts). */
  text: string;
  /** The model that actually answered (Gemini may fall back to a second model). */
  model: string;
}

/**
 * quota: rate limit / free tier used up; unavailable: 5xx, network, timeout;
 * blocked: safety block or refusal; truncated: hit the output token limit;
 * bad_request: our request was rejected (bad config or schema).
 */
export type ProviderErrorKind = 'quota' | 'unavailable' | 'blocked' | 'truncated' | 'bad_request';

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly status: number | undefined;

  constructor(kind: ProviderErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'ProviderError';
    this.kind = kind;
    this.status = status;
  }
}

export interface LlmProvider {
  name: ProviderName;
  /** The model reported by /api/health (the first one for Gemini). */
  defaultModel: string;
  /** Whether the provider can read a PDF directly (Step 8, Gemini only). */
  supportsPdf: boolean;
  generateJson(request: LlmRequest, signal: AbortSignal): Promise<LlmResult>;
}
