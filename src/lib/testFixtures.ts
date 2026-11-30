// Shared test data (imported only by *.test.ts files).
import type { AiExtraction } from './schema';

export function validAiExtraction(): AiExtraction {
  return {
    document: { language: 'pl', type: 'umowa', title: 'Umowa serwisowa', date: '2026-09-01' },
    summary: 'Umowa określa zasady świadczenia usług serwisowych.',
    keyPoints: ['Okres umowy 12 mies.', 'Wynagrodzenie 2 400 PLN', 'SLA 24 h'],
    entities: { organizations: ['Serwis Komputerowy Bajt sp. z o.o.'], people: ['Anna Nowak'] },
    amounts: [{ value: 2400, currency: 'PLN', context: 'wynagrodzenie miesięczne' }],
    dates: [{ date: '2026-10-10', context: 'pierwsza płatność' }],
    keywords: ['serwis', 'SLA'],
  };
}
