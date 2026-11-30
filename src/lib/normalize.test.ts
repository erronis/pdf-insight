import { describe, expect, it } from 'vitest';
import { normalizeAiOutput } from './normalize';
import { AiExtractionSchema } from './schema';

/** A typical raw model answer with the small mistakes normalize should fix. */
function messyOutput() {
  return {
    document: { language: 'pl-PL', type: 'Faktura', title: '  ', date: ' 2026-11-20 ' },
    summary: '  Faktura za wdrożenie systemu CRM.  ',
    keyPoints: ['Kwota 20 172,00 PLN', 'kwota 20 172,00 pln', 'Termin 14 dni', 'Przelew', ''],
    entities: {
      organizations: ['Kowalczyk Systemy IT sp. z o.o.', 'KOWALCZYK SYSTEMY IT SP. Z O.O.'],
      people: [],
    },
    amounts: [
      { value: '20 172,00', currency: 'zł', context: 'Do zapłaty' },
      { value: 20172, currency: 'PLN', context: 'do zapłaty' },
    ],
    dates: [
      { date: '2026-12-04', context: 'Termin płatności' },
      { date: '2026-12-04', context: 'termin płatności' },
    ],
    keywords: ['CRM', 'crm', 'faktura'],
  };
}

/** Runs normalize and reads the result as a plain object (normalize returns unknown). */
function normalized(raw: unknown): Record<string, unknown> {
  const result = normalizeAiOutput(raw);
  if (typeof result !== 'object' || result === null) throw new Error('expected an object');
  return result as Record<string, unknown>;
}

function amountsAfter(amounts: unknown[]): unknown {
  return normalized({ amounts }).amounts;
}

describe('normalizeAiOutput', () => {
  it('turns the messy example into valid output', () => {
    const result = AiExtractionSchema.safeParse(normalizeAiOutput(messyOutput()));
    expect(result.success).toBe(true);
  });

  it('trims strings at any depth', () => {
    const result = normalized(messyOutput());
    expect(result.summary).toBe('Faktura za wdrożenie systemu CRM.');
    expect(result.document).toMatchObject({ date: '2026-11-20' });
  });

  it('turns an empty title, date or currency into null', () => {
    const result = normalized({
      document: { title: '', date: ' ' },
      amounts: [{ value: 1, currency: '', context: 'x' }],
    });
    expect(result.document).toEqual({ title: null, date: null });
    expect(result.amounts).toEqual([{ value: 1, currency: null, context: 'x' }]);
  });

  it.each([
    ['pl-PL', 'pl'],
    ['EN', 'en'],
    ['en_GB', 'en'],
    ['pol', 'pol'], // not fixable: stays and fails validation
  ])('language "%s" → "%s"', (input, expected) => {
    expect(normalized({ document: { language: input } }).document).toEqual({
      language: expected,
    });
  });

  it('lowercases document.type', () => {
    expect(normalized({ document: { type: 'Umowa' } }).document).toEqual({ type: 'umowa' });
  });

  it.each([
    ['pln', 'PLN'],
    ['zł', 'PLN'],
    ['ZL', 'PLN'],
    ['€', 'EUR'],
    ['£', 'GBP'],
    ['$', null],
    ['eur', 'EUR'],
  ])('currency "%s" → %j', (input, expected) => {
    expect(amountsAfter([{ value: 1, currency: input, context: 'x' }])).toEqual([
      { value: 1, currency: expected, context: 'x' },
    ]);
  });

  it.each([
    ['12 500,00', 12500],
    ['12\u00a0500,50', 12500.5],
    ['12500.00', 12500],
    ['-40', -40],
  ])('amount value "%s" → %d', (input, expected) => {
    expect(amountsAfter([{ value: input, currency: 'PLN', context: 'x' }])).toEqual([
      { value: expected, currency: 'PLN', context: 'x' },
    ]);
  });

  it.each([['12,500.00'], ['około 100'], ['1,234,567']])(
    'leaves the ambiguous or non-numeric value "%s" unchanged',
    (input) => {
      expect(amountsAfter([{ value: input, currency: 'PLN', context: 'x' }])).toEqual([
        { value: input, currency: 'PLN', context: 'x' },
      ]);
    },
  );

  it('removes duplicate organizations case-insensitively, keeping the first spelling', () => {
    expect(normalized(messyOutput()).entities).toEqual({
      organizations: ['Kowalczyk Systemy IT sp. z o.o.'],
      people: [],
    });
  });

  it('removes duplicate and empty key points and keywords', () => {
    const result = normalized(messyOutput());
    expect(result.keyPoints).toEqual(['Kwota 20 172,00 PLN', 'Termin 14 dni', 'Przelew']);
    expect(result.keywords).toEqual(['CRM', 'faktura']);
  });

  it('removes duplicate amounts and dates (same value/date and context, any case)', () => {
    const result = normalized(messyOutput());
    expect(result.amounts).toEqual([{ value: 20172, currency: 'PLN', context: 'Do zapłaty' }]);
    expect(result.dates).toEqual([{ date: '2026-12-04', context: 'Termin płatności' }]);
  });

  it('caps keyPoints at 7 and keywords at 15', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `item ${i}`);
    const result = normalized({ keyPoints: many(9), keywords: many(20) });
    expect(result.keyPoints).toHaveLength(7);
    expect(result.keywords).toHaveLength(15);
  });

  it('never pads: 2 key points stay 2 (and stay invalid)', () => {
    const raw = { ...messyOutput(), keyPoints: ['Jeden', 'Dwa'] };
    expect(normalized(raw).keyPoints).toEqual(['Jeden', 'Dwa']);
    expect(AiExtractionSchema.safeParse(normalizeAiOutput(raw)).success).toBe(false);
  });

  it('leaves missing fields missing (no invented values)', () => {
    expect(normalized({ summary: 'Tekst.' })).toEqual({ summary: 'Tekst.' });
  });

  it.each([['a string'], [42], [null], [['an', 'array']]])(
    'passes the non-object %j through unchanged',
    (input) => {
      expect(normalizeAiOutput(input)).toEqual(input);
    },
  );

  it('does not modify its input', () => {
    const raw = messyOutput();
    const before = JSON.stringify(raw);
    normalizeAiOutput(raw);
    expect(JSON.stringify(raw)).toBe(before);
  });
});
