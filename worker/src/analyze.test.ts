import { describe, expect, it } from 'vitest';
import { AiExtractionSchema } from '../../src/lib/schema';
import { runStructured } from './analyze';
import { ApiError } from './errors';
import { ProviderError, type LlmProvider, type LlmRequest } from './providers/types';

const VALID_ANSWER = {
  document: { language: 'pl', type: 'umowa', title: 'Umowa serwisowa', date: '2026-09-01' },
  summary: 'Umowa serwisowa między stronami.',
  keyPoints: ['Okres 12 mies.', 'Wynagrodzenie 12 500 PLN', 'SLA 24 h'],
  entities: { organizations: ['Przykład sp. z o.o.'], people: [] },
  amounts: [{ value: 12500, currency: 'PLN', context: 'wynagrodzenie' }],
  dates: [{ date: '2026-10-01', context: 'termin płatności' }],
  keywords: ['serwis'],
};

/** Each step is either the raw text the fake model returns, or an error it throws. */
type Step = string | ProviderError;

function fakeProvider(steps: Step[]): LlmProvider & { requests: LlmRequest[] } {
  const requests: LlmRequest[] = [];
  return {
    name: 'anthropic',
    defaultModel: 'fake-model',
    supportsPdf: false,
    requests,
    generateJson(request) {
      requests.push(request);
      const step = steps[requests.length - 1];
      if (step === undefined) throw new Error('fake provider called too often');
      if (step instanceof ProviderError) return Promise.reject(step);
      return Promise.resolve({ text: step, model: 'fake-model' });
    },
  };
}

const PROMPT = { system: 'system prompt', user: 'user message' };
const signal = new AbortController().signal;

function run(provider: LlmProvider) {
  return runStructured(provider, PROMPT, AiExtractionSchema, signal);
}

async function expectApiError(promise: Promise<unknown>, code: string) {
  const error: unknown = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).code).toBe(code);
}

describe('runStructured: parse → normalize → validate → 1 retry → error', () => {
  it('returns valid output on the first attempt (attempts: 1)', async () => {
    const provider = fakeProvider([JSON.stringify(VALID_ANSWER)]);
    const result = await run(provider);
    expect(result.attempts).toBe(1);
    expect(result.data.document.type).toBe('umowa');
    expect(provider.requests[0]?.user).toBe('user message');
  });

  it('sends the JSON schema and the fixed system prompt to the provider', async () => {
    const provider = fakeProvider([JSON.stringify(VALID_ANSWER)]);
    await run(provider);
    expect(provider.requests[0]?.system).toBe('system prompt');
    expect(provider.requests[0]?.jsonSchema).toMatchObject({ type: 'object' });
  });

  it('normalizes before validating (no retry for fixable trivia)', async () => {
    const messy = {
      ...VALID_ANSWER,
      amounts: [{ value: '12 500,00', currency: 'zł', context: 'x' }],
    };
    const result = await run(fakeProvider([JSON.stringify(messy)]));
    expect(result.attempts).toBe(1);
    expect(result.data.amounts).toEqual([{ value: 12500, currency: 'PLN', context: 'x' }]);
  });

  it('retries once on invalid output, telling the model what was wrong (attempts: 2)', async () => {
    const invalid = { ...VALID_ANSWER, keyPoints: ['only one'] };
    const provider = fakeProvider([JSON.stringify(invalid), JSON.stringify(VALID_ANSWER)]);
    const result = await run(provider);
    expect(result.attempts).toBe(2);
    expect(provider.requests[1]?.user).toContain('rejected by validation');
    expect(provider.requests[1]?.user).toContain('keyPoints');
  });

  it('does not echo the previous answer back in the retry', async () => {
    const invalid = { ...VALID_ANSWER, summary: '', keyPoints: ['SECRET-MARKER'] };
    const provider = fakeProvider([JSON.stringify(invalid), JSON.stringify(VALID_ANSWER)]);
    await run(provider);
    expect(provider.requests[1]?.user).not.toContain('SECRET-MARKER');
  });

  it('throws AI_INVALID_RESPONSE when the output is still invalid after the retry', async () => {
    const invalid = JSON.stringify({ ...VALID_ANSWER, document: { type: 'invoice' } });
    const provider = fakeProvider([invalid, invalid]);
    await expectApiError(run(provider), 'AI_INVALID_RESPONSE');
    expect(provider.requests).toHaveLength(2);
  });

  it('retries when the first answer is not JSON', async () => {
    const provider = fakeProvider(['Sure! Here is the JSON: {', JSON.stringify(VALID_ANSWER)]);
    const result = await run(provider);
    expect(result.attempts).toBe(2);
    expect(provider.requests[1]?.user).toContain('not valid JSON');
  });

  it('retries when the output was truncated', async () => {
    const provider = fakeProvider([
      new ProviderError('truncated', 'max tokens'),
      JSON.stringify(VALID_ANSWER),
    ]);
    expect((await run(provider)).attempts).toBe(2);
  });

  it.each([
    ['quota', 'AI_QUOTA'],
    ['unavailable', 'AI_UNAVAILABLE'],
    ['blocked', 'AI_BLOCKED'],
    ['bad_request', 'INTERNAL'],
  ] as const)('maps provider error "%s" to %s without retrying', async (kind, code) => {
    const provider = fakeProvider([new ProviderError(kind, 'x'), JSON.stringify(VALID_ANSWER)]);
    await expectApiError(run(provider), code);
    expect(provider.requests).toHaveLength(1);
  });
});
