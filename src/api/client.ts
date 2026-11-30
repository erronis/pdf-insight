// HTTP client for the Worker (SPEC §8.6). Turns every failure into an AppError with a code.
import type { z } from 'zod';
import { ApiErrorBodySchema, HealthResponseSchema, type HealthResponse } from '../lib/apiContract';
import { REQUEST_TIMEOUT_MS } from '../lib/config';
import { AppError } from '../lib/errors';

function apiBaseUrl(): string {
  const url = import.meta.env.VITE_API_URL ?? '';
  if (url === '') throw new AppError('CONFIG', { detail: 'VITE_API_URL is not set' });
  return url.replace(/\/$/, '');
}

async function request(path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const combined = signal === undefined ? timeout : AbortSignal.any([signal, timeout]);
  try {
    return await fetch(`${apiBaseUrl()}${path}`, { ...init, signal: combined });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (signal?.aborted === true) throw new AppError('CANCELLED');
    if (timeout.aborted) throw new AppError('TIMEOUT');
    // fetch rejects with TypeError when the network is down or CORS blocks the response.
    throw new AppError('NETWORK');
  }
}

/** Reads the Worker's error body ({ error: { code, … } }); anything else is INTERNAL. */
async function toApiError(response: Response): Promise<AppError> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = ApiErrorBodySchema.safeParse(body);
  if (!parsed.success) return new AppError('INTERNAL', { detail: `HTTP ${response.status}` });
  const { code, message, retryAfterSeconds } = parsed.data.error;
  return new AppError(code, {
    detail: message,
    ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
  });
}

/** Validates a 2xx body. The AI data is checked again here, before display (F-04). */
async function parseBody<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new AppError('VALIDATION_FAILED', { detail: parsed.error.issues[0]?.message });
  }
  return parsed.data;
}

export async function postJson<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  signal: AbortSignal,
): Promise<T> {
  const response = await request(
    path,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    signal,
  );
  if (!response.ok) throw await toApiError(response);
  return parseBody(response, schema);
}

/** Which provider and model the Worker uses (shown in the privacy notice). */
export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await request('/api/health', { method: 'GET' }, signal);
  if (!response.ok) throw await toApiError(response);
  return parseBody(response, HealthResponseSchema);
}
