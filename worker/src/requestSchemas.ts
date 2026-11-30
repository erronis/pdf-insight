// Request bodies the Worker accepts (SPEC §6.1). Strict objects: unknown fields are rejected, so
// the client can't slip in a prompt, model or provider.
import { z } from 'zod';
import { AiDocumentSchema } from '../../src/lib/schema';

const fileName = z.string().min(1).max(200);
const pages = z.number().int().min(1).max(5000);

export const MAX_CHUNKS = 10;

export const AnalyzeRequestSchema = z
  .strictObject({
    mode: z.enum(['full', 'chunk']),
    fileName,
    pages,
    // The upper limit (MAX_TEXT_CHARS) is config, so it's checked in index.ts → TOO_LARGE.
    text: z.string().min(1),
    chunk: z
      .strictObject({
        index: z.number().int().min(1),
        count: z.number().int().min(2).max(MAX_CHUNKS),
      })
      .refine((chunk) => chunk.index <= chunk.count, 'chunk.index must be <= chunk.count')
      .optional(),
  })
  .refine(
    (request) => (request.mode === 'chunk') === (request.chunk !== undefined),
    'chunk is required in chunk mode and not allowed in full mode',
  );

export const FinalizeRequestSchema = z.strictObject({
  fileName,
  pages,
  fragments: z
    .array(
      z.strictObject({
        index: z.number().int().min(1),
        document: AiDocumentSchema,
        summary: z.string().min(1).max(1500),
        keyPoints: z.array(z.string().min(1)).max(7),
        keywords: z.array(z.string().min(1)).max(15),
      }),
    )
    .min(2)
    .max(MAX_CHUNKS),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;
export type FinalizeRequest = z.infer<typeof FinalizeRequestSchema>;
