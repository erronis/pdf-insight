import { describe, expect, it } from 'vitest';
import { composeInsight } from './compose';
import { InsightSchema } from './schema';
import { validAiExtraction } from './testFixtures';

const META = {
  provider: 'anthropic' as const,
  model: 'claude-haiku-5-5',
  durationMs: 8400,
  extraction: 'text' as const,
  chunks: 1,
  truncated: false,
  textChars: 1500,
};

function compose() {
  return composeInsight({
    ai: validAiExtraction(),
    fileName: 'umowa.pdf',
    pages: 4,
    meta: META,
    now: new Date('2026-12-01T10:00:00.000Z'),
  });
}

describe('composeInsight', () => {
  it('produces a result that passes InsightSchema', () => {
    expect(InsightSchema.safeParse(compose()).success).toBe(true);
  });

  it('takes fileName and pages from the browser, not the model', () => {
    expect(compose().document).toMatchObject({ fileName: 'umowa.pdf', pages: 4 });
  });

  it('keeps the brief key order: document first, meta last', () => {
    expect(Object.keys(compose())).toEqual([
      'document',
      'summary',
      'keyPoints',
      'entities',
      'amounts',
      'dates',
      'keywords',
      'meta',
    ]);
    expect(Object.keys(compose().document).slice(0, 2)).toEqual(['fileName', 'pages']);
  });

  it('fills meta with the schema version and the analysis time', () => {
    expect(compose().meta).toEqual({
      schemaVersion: '1.0',
      analyzedAt: '2026-12-01T10:00:00.000Z',
      ...META,
    });
  });
});
