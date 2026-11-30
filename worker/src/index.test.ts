// Router tests without any AI call: CORS, routing, limits and request validation.
import { describe, expect, it } from 'vitest';
import type { WorkerEnv } from './config';
import worker from './index';
import { secondsUntilUtcMidnight } from './limits';

const ALLOWED = 'https://erronis.github.io';
const API = 'https://api.example.test';

function env(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    LLM_PROVIDER: 'anthropic',
    ANTHROPIC_API_KEY: 'test-key',
    ANTHROPIC_MODEL: 'test-model',
    ALLOWED_ORIGINS: ALLOWED,
    ...overrides,
  };
}

/** A rate limiter that allows the first `allowed` calls. */
function fakeLimiter(allowed: number): RateLimit {
  let calls = 0;
  return {
    limit: () => {
      calls += 1;
      return Promise.resolve({ success: calls <= allowed });
    },
  };
}

function post(path: string, body: string, headers: Record<string, string> = {}): Request {
  return new Request(`${API}${path}`, {
    method: 'POST',
    headers: { Origin: ALLOWED, 'Content-Type': 'application/json', ...headers },
    body,
  });
}

async function call(request: Request, workerEnv: WorkerEnv = env()) {
  // Real incoming requests carry Cloudflare's `cf` metadata; the router doesn't read it.
  const incoming = request as Parameters<typeof worker.fetch>[0];
  const response = await worker.fetch(incoming, workerEnv);
  const text = await response.text();
  const body: unknown = text === '' ? null : JSON.parse(text);
  return { response, body };
}

function errorCode(body: unknown): unknown {
  return (body as { error?: { code?: unknown } } | null)?.error?.code;
}

describe('GET /api/health', () => {
  it('reports the provider and model, with no secrets', async () => {
    const { response, body } = await call(new Request(`${API}/api/health`));
    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      provider: 'anthropic',
      model: 'test-model',
      capabilities: { pdf: false },
    });
    expect(JSON.stringify(body)).not.toContain('test-key');
  });

  it('sets the JSON and security headers', async () => {
    const { response } = await call(new Request(`${API}/api/health`));
    expect(response.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('returns INTERNAL (not the reason) when the API key is missing', async () => {
    const { response, body } = await call(
      new Request(`${API}/api/health`),
      env({ ANTHROPIC_API_KEY: '' }),
    );
    expect(response.status).toBe(500);
    expect(errorCode(body)).toBe('INTERNAL');
  });
});

describe('CORS', () => {
  it('answers a preflight from the allowed origin with 204 and CORS headers', async () => {
    const { response } = await call(
      new Request(`${API}/api/analyze`, { method: 'OPTIONS', headers: { Origin: ALLOWED } }),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED);
    expect(response.headers.get('Vary')).toBe('Origin');
  });

  it('rejects a preflight from another origin with 403', async () => {
    const { response } = await call(
      new Request(`${API}/api/analyze`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' },
      }),
    );
    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it.each([
    ['another origin', { Origin: 'https://evil.example' }],
    ['no origin', { Origin: '' }],
  ])('rejects POST from %s with ORIGIN_NOT_ALLOWED', async (_label, headers) => {
    const request = new Request(`${API}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: '{}',
    });
    const { response, body } = await call(request);
    expect(response.status).toBe(403);
    expect(errorCode(body)).toBe('ORIGIN_NOT_ALLOWED');
  });

  it('puts CORS headers on error responses for the allowed origin too', async () => {
    const { response } = await call(post('/api/analyze', 'not json'));
    expect(response.status).toBe(400);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED);
  });
});

describe('routing', () => {
  it('returns NOT_FOUND for an unknown path', async () => {
    const { response, body } = await call(new Request(`${API}/api/unknown`));
    expect(response.status).toBe(404);
    expect(errorCode(body)).toBe('NOT_FOUND');
  });

  it('returns METHOD_NOT_ALLOWED for GET /api/analyze', async () => {
    const { response, body } = await call(new Request(`${API}/api/analyze`));
    expect(response.status).toBe(405);
    expect(errorCode(body)).toBe('METHOD_NOT_ALLOWED');
  });
});

describe('request checks (before any AI call)', () => {
  it('rejects a non-JSON body with BAD_REQUEST', async () => {
    const { body } = await call(post('/api/analyze', 'not json'));
    expect(errorCode(body)).toBe('BAD_REQUEST');
  });

  it('rejects the wrong Content-Type with BAD_REQUEST', async () => {
    const { body } = await call(post('/api/analyze', '{}', { 'Content-Type': 'text/plain' }));
    expect(errorCode(body)).toBe('BAD_REQUEST');
  });

  it('rejects a body that fails the request schema with BAD_REQUEST', async () => {
    const { body } = await call(post('/api/analyze', '{}'));
    expect(errorCode(body)).toBe('BAD_REQUEST');
  });

  it('rejects an announced body over 1 MB with TOO_LARGE before reading it', async () => {
    const { response, body } = await call(
      post('/api/analyze', '{}', { 'Content-Length': '2000000' }),
    );
    expect(response.status).toBe(413);
    expect(errorCode(body)).toBe('TOO_LARGE');
  });

  it('rejects text over MAX_TEXT_CHARS with TOO_LARGE', async () => {
    const request = post(
      '/api/analyze',
      JSON.stringify({ mode: 'full', fileName: 'a.pdf', pages: 1, text: 'x'.repeat(101) }),
    );
    const { body } = await call(request, env({ MAX_TEXT_CHARS: '100' }));
    expect(errorCode(body)).toBe('TOO_LARGE');
  });
});

describe('per-IP rate limit', () => {
  it('returns RATE_LIMITED with Retry-After once the limiter says no', async () => {
    const limitedEnv = env({ IP_LIMITER: fakeLimiter(1) });
    const first = await call(post('/api/analyze', '{}'), limitedEnv);
    expect(errorCode(first.body)).toBe('BAD_REQUEST'); // got past the limiter

    const second = await call(post('/api/analyze', '{}'), limitedEnv);
    expect(second.response.status).toBe(429);
    expect(errorCode(second.body)).toBe('RATE_LIMITED');
    expect(second.response.headers.get('Retry-After')).toBe('60');
  });
});

describe('secondsUntilUtcMidnight', () => {
  it('counts down to the next UTC midnight', () => {
    expect(secondsUntilUtcMidnight(new Date('2026-12-01T23:59:00Z'))).toBe(60);
    expect(secondsUntilUtcMidnight(new Date('2026-12-01T00:00:00Z'))).toBe(86_400);
  });
});
