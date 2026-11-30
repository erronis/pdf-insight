// The HTTP contract between the frontend and the Worker (SPEC §6), shared by both sides.
// Must stay free of DOM and Worker APIs.
import { z } from 'zod';
import { AiExtractionSchema, FinalizeResultSchema, PROVIDERS } from './schema';

/** Error codes the Worker returns. The frontend maps them to Polish messages (SPEC §8.8). */
export const API_ERROR_CODES = [
  'BAD_REQUEST',
  'ORIGIN_NOT_ALLOWED',
  'NOT_FOUND',
  'METHOD_NOT_ALLOWED',
  'TOO_LARGE',
  'RATE_LIMITED',
  'DAILY_LIMIT',
  'AI_QUOTA',
  'AI_UNAVAILABLE',
  'AI_BLOCKED',
  'AI_INVALID_RESPONSE',
  'NOT_SUPPORTED',
  'INTERNAL',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** Body of every error response. `message` is English, for developers only. */
export const ApiErrorBodySchema = z.object({
  error: z.object({
    code: z.enum(API_ERROR_CODES),
    message: z.string(),
    retryAfterSeconds: z.number().int().nonnegative().optional(),
  }),
});

const envelope = {
  provider: z.enum(PROVIDERS),
  model: z.string().min(1),
  attempts: z.number().int().min(1).max(2),
  durationMs: z.number().int().nonnegative(),
};

/** 200 response of POST /api/analyze. */
export const AnalyzeResponseSchema = z.object({ data: AiExtractionSchema, ...envelope });

/** 200 response of POST /api/finalize. */
export const FinalizeResponseSchema = z.object({ data: FinalizeResultSchema, ...envelope });

/** 200 response of GET /api/health. */
export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  provider: z.enum(PROVIDERS),
  model: z.string().min(1),
  capabilities: z.object({ pdf: z.boolean() }),
});

export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;
export type FinalizeResponse = z.infer<typeof FinalizeResponseSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
