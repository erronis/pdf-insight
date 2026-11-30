// Request limits (SPEC §6.5). All checks run before the body is read, so rejected requests are
// cheap and never reach the AI.
import { ApiError } from './errors';

export const MAX_JSON_BODY_BYTES = 1_000_000;

/** Rejects early when the client announces a body that is too big. */
export function checkContentLength(request: Request, maxBytes: number): void {
  const header = request.headers.get('Content-Length');
  if (header !== null && Number(header) > maxBytes) {
    throw new ApiError('TOO_LARGE', `Body over ${maxBytes} bytes`);
  }
}

/** Per-IP limit through the rate-limit binding. Skipped if the binding isn't configured. */
export async function checkIpRateLimit(
  limiter: RateLimit | undefined,
  request: Request,
): Promise<void> {
  if (limiter === undefined) return;
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const { success } = await limiter.limit({ key: ip });
  if (!success) {
    throw new ApiError('RATE_LIMITED', 'Too many requests from this IP', 60);
  }
}

export function secondsUntilUtcMidnight(now: Date): number {
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.ceil((nextMidnight - now.getTime()) / 1000);
}

function dailyKey(now: Date): string {
  return `requests:${now.toISOString().slice(0, 10)}`;
}

async function readDailyCount(usage: KVNamespace, now: Date): Promise<number> {
  const stored = await usage.get(dailyKey(now));
  const count = Number(stored);
  return Number.isInteger(count) && count > 0 ? count : 0;
}

/** Global daily cap (read only). Skipped if the USAGE KV namespace isn't bound. */
export async function checkDailyCap(
  usage: KVNamespace | undefined,
  cap: number,
  now: Date,
): Promise<void> {
  if (usage === undefined) return;
  if ((await readDailyCount(usage, now)) >= cap) {
    throw new ApiError('DAILY_LIMIT', 'Daily request cap reached', secondsUntilUtcMidnight(now));
  }
}

/**
 * Counts one request that reaches the AI. Approximate: KV is eventually consistent and this is
 * read-then-write, which is fine for a safety cap on a demo.
 */
export async function incrementDailyCount(
  usage: KVNamespace | undefined,
  now: Date,
): Promise<void> {
  if (usage === undefined) return;
  const count = await readDailyCount(usage, now);
  await usage.put(dailyKey(now), String(count + 1), { expirationTtl: 2 * 24 * 60 * 60 });
}
