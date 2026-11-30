// Worker entry point: routing and the request processing order from SPEC §6.3.
// Cheap checks (origin, size, rate limit, daily cap) run before the body is read.
import type { z } from 'zod';
import { AiExtractionSchema, FinalizeResultSchema } from '../../src/lib/schema';
import { runStructured } from './analyze';
import { readConfig, type Config, type WorkerEnv } from './config';
import { corsHeaders, isOriginAllowed } from './cors';
import { ApiError, errorResponse, jsonResponse, toApiError } from './errors';
import {
  MAX_JSON_BODY_BYTES,
  checkContentLength,
  checkDailyCap,
  checkIpRateLimit,
  incrementDailyCount,
} from './limits';
import {
  CHUNK_SYSTEM_PROMPT,
  FINALIZE_SYSTEM_PROMPT,
  FULL_SYSTEM_PROMPT,
  buildAnalyzeUserMessage,
  buildFinalizeUserMessage,
} from './prompt';
import { createProvider } from './providers';
import { AnalyzeRequestSchema, FinalizeRequestSchema } from './requestSchemas';

// Total time for one request, including the retry. The frontend waits up to 60 s.
const REQUEST_BUDGET_MS = 55_000;

const ROUTES: Record<string, 'GET' | 'POST'> = {
  '/api/health': 'GET',
  '/api/analyze': 'POST',
  '/api/finalize': 'POST',
};

/** Reads the body (size-checked), then validates it with the route's request schema. */
async function readJsonBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    throw new ApiError('BAD_REQUEST', 'Content-Type must be application/json');
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_JSON_BODY_BYTES) {
    throw new ApiError('TOO_LARGE', `Body over ${MAX_JSON_BODY_BYTES} bytes`);
  }
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ApiError('BAD_REQUEST', 'Body is not valid JSON');
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const first = result.error.issues[0];
    const where = first !== undefined && first.path.length > 0 ? `${first.path.join('.')}: ` : '';
    throw new ApiError('BAD_REQUEST', `Invalid request: ${where}${first?.message ?? 'unknown'}`);
  }
  return result.data;
}

function handleHealth(config: Config): Response {
  const provider = createProvider(config);
  return jsonResponse(
    {
      ok: true,
      provider: provider.name,
      model: provider.defaultModel,
      capabilities: { pdf: provider.supportsPdf },
    },
    200,
  );
}

async function handleAnalyze(request: Request, env: WorkerEnv, config: Config): Promise<Response> {
  const body = await readJsonBody(request, AnalyzeRequestSchema);
  if (body.text.length > config.maxTextChars) {
    throw new ApiError('TOO_LARGE', `Text over ${config.maxTextChars} characters`);
  }
  const provider = createProvider(config);
  await incrementDailyCount(env.USAGE, new Date());

  const started = Date.now();
  const result = await runStructured(
    provider,
    {
      system: body.mode === 'chunk' ? CHUNK_SYSTEM_PROMPT : FULL_SYSTEM_PROMPT,
      user: buildAnalyzeUserMessage(body),
    },
    AiExtractionSchema,
    AbortSignal.timeout(REQUEST_BUDGET_MS),
  );
  return jsonResponse(
    {
      data: result.data,
      provider: provider.name,
      model: result.model,
      attempts: result.attempts,
      durationMs: Date.now() - started,
    },
    200,
  );
}

async function handleFinalize(request: Request, env: WorkerEnv, config: Config): Promise<Response> {
  const body = await readJsonBody(request, FinalizeRequestSchema);
  const provider = createProvider(config);
  await incrementDailyCount(env.USAGE, new Date());

  const started = Date.now();
  const result = await runStructured(
    provider,
    { system: FINALIZE_SYSTEM_PROMPT, user: buildFinalizeUserMessage(body) },
    FinalizeResultSchema,
    AbortSignal.timeout(REQUEST_BUDGET_MS),
  );
  return jsonResponse(
    {
      data: result.data,
      provider: provider.name,
      model: result.model,
      attempts: result.attempts,
      durationMs: Date.now() - started,
    },
    200,
  );
}

async function route(request: Request, env: WorkerEnv, config: Config): Promise<Response> {
  const origin = request.headers.get('Origin');
  const { pathname } = new URL(request.url);

  // 1. CORS preflight.
  if (request.method === 'OPTIONS') {
    if (!isOriginAllowed(origin, config.allowedOrigins)) {
      throw new ApiError('ORIGIN_NOT_ALLOWED', 'Origin not allowed');
    }
    return new Response(null, { status: 204 });
  }

  // 2. Route and method.
  const expectedMethod = ROUTES[pathname];
  if (expectedMethod === undefined) throw new ApiError('NOT_FOUND', 'Unknown route');
  if (request.method !== expectedMethod) {
    throw new ApiError('METHOD_NOT_ALLOWED', `Use ${expectedMethod}`);
  }
  if (pathname === '/api/health') return handleHealth(config);

  // 3–6. POST only: origin, size, per-IP limit, daily cap. All before reading the body.
  if (!isOriginAllowed(origin, config.allowedOrigins)) {
    throw new ApiError('ORIGIN_NOT_ALLOWED', 'Origin not allowed');
  }
  checkContentLength(request, MAX_JSON_BODY_BYTES);
  await checkIpRateLimit(env.IP_LIMITER, request);
  await checkDailyCap(env.USAGE, config.dailyRequestCap, new Date());

  // 7–9. Body, AI call, response.
  return pathname === '/api/analyze'
    ? handleAnalyze(request, env, config)
    : handleFinalize(request, env, config);
}

export default {
  async fetch(request, env): Promise<Response> {
    const origin = request.headers.get('Origin');
    let cors: Record<string, string> = {};
    try {
      const config = readConfig(env);
      // CORS headers go on every response, errors included; otherwise the browser hides the
      // error body and the UI can only show a generic network error.
      cors = corsHeaders(origin, config.allowedOrigins);
      const response = await route(request, env, config);
      for (const [name, value] of Object.entries(cors)) response.headers.set(name, value);
      return response;
    } catch (error) {
      return errorResponse(toApiError(error), cors);
    }
  },
} satisfies ExportedHandler<WorkerEnv>;
