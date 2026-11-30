// Builds the final result from the AI output plus what the browser knows (SPEC §8.6, D-05):
// fileName and pages come from the browser, never from the model.
import type { AiExtraction, Insight, Meta } from './schema';

export interface ComposeInput {
  ai: AiExtraction;
  fileName: string;
  pages: number;
  meta: Omit<Meta, 'schemaVersion' | 'analyzedAt'>;
  /** Injected in tests; the current time otherwise. */
  now?: Date;
}

/** Keys in the brief's order, so the exported JSON reads like the brief's example. */
export function composeInsight({
  ai,
  fileName,
  pages,
  meta,
  now = new Date(),
}: ComposeInput): Insight {
  return {
    document: { fileName, pages, ...ai.document },
    summary: ai.summary,
    keyPoints: ai.keyPoints,
    entities: ai.entities,
    amounts: ai.amounts,
    dates: ai.dates,
    keywords: ai.keywords,
    meta: { schemaVersion: '1.0', analyzedAt: now.toISOString(), ...meta },
  };
}
