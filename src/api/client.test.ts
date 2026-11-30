import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppError } from '../lib/errors';
import { postJson } from './client';

const API = 'https://api.example.test';
const DataSchema = z.object({ ok: z.literal(true) });

function stubFetch(implementation: () => Promise<Response>) {
  const fetchMock = vi.fn(implementation);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function errorOf(promise: Promise<unknown>): Promise<AppError> {
  const error: unknown = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppError);
  return error as AppError;
}

const signal = () => new AbortController().signal;

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', API);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('postJson', () => {
  it('POSTs JSON to VITE_API_URL + path and returns the validated body', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(Response.json({ ok: true })));
    expect(await postJson('/api/analyze', { a: 1 }, DataSchema, signal())).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${API}/api/analyze`);
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
  });

  it('maps the Worker error body to its code and wait time', async () => {
    stubFetch(() =>
      Promise.resolve(
        Response.json(
          { error: { code: 'RATE_LIMITED', message: 'x', retryAfterSeconds: 60 } },
          { status: 429 },
        ),
      ),
    );
    const error = await errorOf(postJson('/api/analyze', {}, DataSchema, signal()));
    expect(error.code).toBe('RATE_LIMITED');
    expect(error.retryAfterSeconds).toBe(60);
  });

  it('maps an unknown error body to INTERNAL', async () => {
    stubFetch(() => Promise.resolve(new Response('Bad gateway', { status: 502 })));
    expect((await errorOf(postJson('/x', {}, DataSchema, signal()))).code).toBe('INTERNAL');
  });

  it('maps a network failure to NETWORK', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    expect((await errorOf(postJson('/x', {}, DataSchema, signal()))).code).toBe('NETWORK');
  });

  it('maps a user abort to CANCELLED', async () => {
    stubFetch(() => Promise.reject(new DOMException('aborted', 'AbortError')));
    const controller = new AbortController();
    controller.abort();
    expect((await errorOf(postJson('/x', {}, DataSchema, controller.signal))).code).toBe(
      'CANCELLED',
    );
  });

  it('validates the AI data again: an invalid 2xx body is VALIDATION_FAILED', async () => {
    stubFetch(() => Promise.resolve(Response.json({ ok: 'yes' })));
    expect((await errorOf(postJson('/x', {}, DataSchema, signal()))).code).toBe(
      'VALIDATION_FAILED',
    );
  });

  it('reports CONFIG when VITE_API_URL is missing', async () => {
    vi.stubEnv('VITE_API_URL', '');
    stubFetch(() => Promise.resolve(Response.json({ ok: true })));
    expect((await errorOf(postJson('/x', {}, DataSchema, signal()))).code).toBe('CONFIG');
  });
});
