// Claude adapter (SPEC §7.3), using the official SDK and structured JSON output.
import Anthropic from '@anthropic-ai/sdk';
import { ProviderError, type LlmProvider, type LlmRequest, type LlmResult } from './types';

const REQUEST_TIMEOUT_MS = 25_000;

/** Maps SDK errors to our error kinds. Most specific class first (subclasses before APIError). */
function toProviderError(error: unknown): ProviderError {
  if (error instanceof Anthropic.RateLimitError) {
    return new ProviderError('quota', 'Anthropic rate limit', 429);
  }
  if (error instanceof Anthropic.InternalServerError) {
    return new ProviderError('unavailable', 'Anthropic server error');
  }
  // Also covers APIConnectionTimeoutError, which extends APIConnectionError.
  if (error instanceof Anthropic.APIConnectionError) {
    return new ProviderError('unavailable', 'Anthropic connection error or timeout');
  }
  if (error instanceof Anthropic.APIUserAbortError) {
    return new ProviderError('unavailable', 'Request aborted');
  }
  if (error instanceof Anthropic.APIError) {
    // 400/401/403/404: bad key, bad model ID or a schema the API rejects. Log status + message only.
    console.error(`Anthropic API error ${String(error.status)}: ${error.message}`);
    return new ProviderError('bad_request', 'Anthropic rejected the request');
  }
  return new ProviderError('unavailable', 'Unknown Anthropic error');
}

export function createAnthropicProvider(apiKey: string, model: string): LlmProvider {
  // maxRetries: 1 lets the SDK retry a 429/5xx/network error once. Invalid output is retried
  // separately in analyze.ts (the brief's "1 retry" rule).
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: REQUEST_TIMEOUT_MS });

  async function generateJson(request: LlmRequest, signal: AbortSignal): Promise<LlmResult> {
    let response: Anthropic.Message;
    try {
      response = await client.messages.create(
        {
          model,
          max_tokens: 16_000,
          system: request.system,
          messages: [{ role: 'user', content: request.user }],
          // Structured output: the answer must follow the JSON schema. Low effort keeps it fast;
          // extraction from a given text needs little reasoning.
          output_config: {
            format: { type: 'json_schema', schema: request.jsonSchema },
            effort: 'low',
          },
        },
        { signal },
      );
    } catch (error) {
      throw toProviderError(error);
    }

    if (response.stop_reason === 'refusal') {
      throw new ProviderError('blocked', 'Claude declined the request');
    }
    if (response.stop_reason === 'max_tokens') {
      throw new ProviderError('truncated', 'Output hit max_tokens');
    }
    const textBlock = response.content.find((block) => block.type === 'text');
    if (textBlock === undefined) {
      throw new ProviderError('unavailable', 'No text in the response');
    }
    return { text: textBlock.text, model: response.model };
  }

  return { name: 'anthropic', defaultModel: model, supportsPdf: false, generateJson };
}
