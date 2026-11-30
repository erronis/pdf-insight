import { describe, expect, it } from 'vitest';
import { createGeminiProvider } from './gemini';
import { ProviderError } from './types';

interface Call {
  url: string;
  headers: Headers;
  body: Record<string, unknown>;
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

/** A fake fetch that returns the given responses in order and records each call. */
function fakeFetch(responses: Response[]) {
  const calls: Call[] = [];
  const fetchFn = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const body = typeof init?.body === 'string' ? init.body : '{}';
    calls.push({
      url: urlOf(input),
      headers: new Headers(init?.headers),
      body: JSON.parse(body) as Record<string, unknown>,
    });
    const response = responses[calls.length - 1];
    return response ? Promise.resolve(response) : Promise.reject(new TypeError('network down'));
  };
  return { fetchFn, calls };
}

function geminiAnswer(parts: object[], finishReason = 'STOP'): Response {
  return Response.json({ candidates: [{ content: { parts }, finishReason }] });
}

function provider(responses: Response[], models = ['model-a', 'model-b']) {
  const fake = fakeFetch(responses);
  const gemini = createGeminiProvider({
    apiKey: 'test-key',
    models,
    thinkingLevel: 'low',
    fetchFn: fake.fetchFn,
  });
  return { gemini, calls: fake.calls };
}

const REQUEST = { system: 'sys', user: 'usr', jsonSchema: { type: 'object' } };
const signal = new AbortController().signal;

async function kindOf(promise: Promise<unknown>): Promise<string> {
  const error: unknown = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ProviderError);
  return (error as ProviderError).kind;
}

describe('Gemini adapter', () => {
  it('sends the key in a header (never in the URL) and the schema in generationConfig', async () => {
    const { gemini, calls } = provider([geminiAnswer([{ text: '{}' }])]);
    await gemini.generateJson(REQUEST, signal);
    const call = calls[0]!;
    expect(call.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/model-a:generateContent',
    );
    expect(call.url).not.toContain('test-key');
    expect(call.headers.get('x-goog-api-key')).toBe('test-key');
    expect(call.body).toMatchObject({
      systemInstruction: { parts: [{ text: 'sys' }] },
      contents: [{ role: 'user', parts: [{ text: 'usr' }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: { type: 'object' },
        thinkingConfig: { thinkingLevel: 'low' },
      },
    });
  });

  it('returns the answer text without the thinking parts', async () => {
    const { gemini } = provider([
      geminiAnswer([{ text: 'thinking…', thought: true }, { text: '{"a":' }, { text: '1}' }]),
    ]);
    expect(await gemini.generateJson(REQUEST, signal)).toEqual({
      text: '{"a":1}',
      model: 'model-a',
    });
  });

  it('falls back to the next model on 429 and reports which model answered', async () => {
    const { gemini, calls } = provider([
      new Response('{}', { status: 429 }),
      geminiAnswer([{ text: '{}' }]),
    ]);
    const result = await gemini.generateJson(REQUEST, signal);
    expect(result.model).toBe('model-b');
    expect(calls).toHaveLength(2);
  });

  it('reports quota when every model returns 429', async () => {
    const { gemini } = provider([
      new Response('{}', { status: 429 }),
      new Response('{}', { status: 429 }),
    ]);
    expect(await kindOf(gemini.generateJson(REQUEST, signal))).toBe('quota');
  });

  it('reports unavailable when every model fails with 5xx or a network error', async () => {
    const { gemini } = provider([new Response('{}', { status: 503 })]); // 2nd call: network error
    expect(await kindOf(gemini.generateJson(REQUEST, signal))).toBe('unavailable');
  });

  it('does not try the next model after a 400 (bad_request)', async () => {
    const { gemini, calls } = provider([
      Response.json({ error: { message: 'bad schema' } }, { status: 400 }),
      geminiAnswer([{ text: '{}' }]),
    ]);
    expect(await kindOf(gemini.generateJson(REQUEST, signal))).toBe('bad_request');
    expect(calls).toHaveLength(1);
  });

  it.each(['SAFETY', 'PROHIBITED_CONTENT', 'RECITATION'])(
    'finishReason %s → blocked',
    async (r) => {
      const { gemini } = provider([geminiAnswer([{ text: '' }], r)]);
      expect(await kindOf(gemini.generateJson(REQUEST, signal))).toBe('blocked');
    },
  );

  it('promptFeedback.blockReason → blocked', async () => {
    const { gemini } = provider([Response.json({ promptFeedback: { blockReason: 'SAFETY' } })]);
    expect(await kindOf(gemini.generateJson(REQUEST, signal))).toBe('blocked');
  });

  it('finishReason MAX_TOKENS → truncated', async () => {
    const { gemini } = provider([geminiAnswer([{ text: '{"a":' }], 'MAX_TOKENS')]);
    expect(await kindOf(gemini.generateJson(REQUEST, signal))).toBe('truncated');
  });

  it('omits thinkingConfig when no thinking level is configured', async () => {
    const fake = fakeFetch([geminiAnswer([{ text: '{}' }])]);
    const gemini = createGeminiProvider({
      apiKey: 'k',
      models: ['m'],
      thinkingLevel: '',
      fetchFn: fake.fetchFn,
    });
    await gemini.generateJson(REQUEST, signal);
    expect(fake.calls[0]?.body.generationConfig).not.toHaveProperty('thinkingConfig');
  });
});
