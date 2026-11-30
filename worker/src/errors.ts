// API errors and JSON responses (SPEC §6.2, §9).
import type { ApiErrorCode } from '../../src/lib/apiContract';

const HTTP_STATUS: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  ORIGIN_NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  TOO_LARGE: 413,
  RATE_LIMITED: 429,
  DAILY_LIMIT: 429,
  AI_QUOTA: 503,
  AI_UNAVAILABLE: 503,
  AI_BLOCKED: 502,
  AI_INVALID_RESPONSE: 502,
  NOT_SUPPORTED: 501,
  INTERNAL: 500,
};

/** An error that becomes a JSON error response with a known code. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly retryAfterSeconds: number | undefined;

  constructor(code: ApiErrorCode, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = HTTP_STATUS[code];
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Headers on every response: JSON, never cached, no MIME sniffing. */
const BASE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...extraHeaders },
  });
}

export function errorResponse(
  error: ApiError,
  extraHeaders: Record<string, string> = {},
): Response {
  const headers = { ...extraHeaders };
  if (error.retryAfterSeconds !== undefined) {
    headers['Retry-After'] = String(error.retryAfterSeconds);
  }
  const body = {
    error: {
      code: error.code,
      message: error.message,
      ...(error.retryAfterSeconds !== undefined && { retryAfterSeconds: error.retryAfterSeconds }),
    },
  };
  return jsonResponse(body, error.status, headers);
}

/** Turns anything thrown into an ApiError. Unknown errors are logged (no content) and hidden. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const name = error instanceof Error ? error.name : typeof error;
  console.error(`Unhandled error: ${name}`);
  return new ApiError('INTERNAL', 'Internal error');
}
