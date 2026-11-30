import { describe, expect, it } from 'vitest';
import { mergeExtractions, toFinalizeFragments } from './merge';
import type { AiExtraction } from './schema';
import { validAiExtraction } from './testFixtures';

function part(changes: Partial<AiExtraction>): AiExtraction {
  return { ...validAiExtraction(), ...changes };
}

describe('mergeExtractions (long documents)', () => {
  const parts = [
    part({
      entities: { organizations: ['Komisja Europejska', 'Parlament'], people: [] },
      amounts: [{ value: 20_000_000, currency: 'EUR', context: 'kara administracyjna' }],
      dates: [{ date: '2018-05-25', context: 'stosowanie' }],
    }),
    part({
      entities: { organizations: ['KOMISJA EUROPEJSKA', 'Rada'], people: ['Jan Kowalski'] },
      amounts: [
        { value: 20_000_000, currency: 'EUR', context: 'Kara administracyjna' },
        { value: 10_000_000, currency: 'EUR', context: 'kara (niższy próg)' },
      ],
      dates: [
        { date: '2016-04-27', context: 'przyjęcie' },
        { date: '2018-05-25', context: 'Stosowanie' },
      ],
    }),
  ];
  const merged = mergeExtractions(parts);

  it('joins organizations and people without duplicates (first spelling wins)', () => {
    expect(merged.entities).toEqual({
      organizations: ['Komisja Europejska', 'Parlament', 'Rada'],
      people: ['Jan Kowalski'],
    });
  });

  it('removes duplicate amounts (same value, currency and context, any case)', () => {
    expect(merged.amounts.map((a) => a.value)).toEqual([20_000_000, 10_000_000]);
  });

  it('removes duplicate dates and sorts them from oldest to newest', () => {
    expect(merged.dates.map((d) => d.date)).toEqual(['2016-04-27', '2018-05-25']);
  });

  it('builds numbered finalize fragments with only the fields /api/finalize accepts', () => {
    const fragments = toFinalizeFragments(parts);
    expect(fragments.map((f) => f.index)).toEqual([1, 2]);
    expect(Object.keys(fragments[0] ?? {})).toEqual([
      'index',
      'document',
      'summary',
      'keyPoints',
      'keywords',
    ]);
  });
});
