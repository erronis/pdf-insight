// Combines the fragment analyses of a long document (SPEC §8.9). Deterministic, no AI: lists are
// joined and de-duplicated. Summary, key points and keywords come from the /api/finalize call.
import type { AiExtraction } from './schema';

export interface MergedLists {
  entities: AiExtraction['entities'];
  amounts: AiExtraction['amounts'];
  dates: AiExtraction['dates'];
}

/** Keeps the first item for each key, in the original order. */
function uniqueBy<T>(items: T[], keyOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Case-insensitive de-duplication; the first spelling wins. */
export function uniqueStrings(items: string[]): string[] {
  return uniqueBy(items, (item) => item.toLowerCase());
}

export function mergeExtractions(parts: AiExtraction[]): MergedLists {
  const amounts = uniqueBy(
    parts.flatMap((part) => part.amounts),
    (a) => `${a.value}|${String(a.currency)}|${a.context.toLowerCase()}`,
  );
  const dates = uniqueBy(
    parts.flatMap((part) => part.dates),
    (d) => `${d.date}|${d.context.toLowerCase()}`,
  );
  // ISO dates sort correctly as text ("2026" < "2026-03" < "2026-03-01" < "2026-04").
  const sortedDates = [...dates].sort((a, b) => a.date.localeCompare(b.date));

  return {
    entities: {
      organizations: uniqueStrings(parts.flatMap((part) => part.entities.organizations)),
      people: uniqueStrings(parts.flatMap((part) => part.entities.people)),
    },
    amounts,
    dates: sortedDates,
  };
}

/** Fragment summaries sent to /api/finalize (the Worker's FinalizeRequest shape). */
export function toFinalizeFragments(parts: AiExtraction[]) {
  return parts.map((part, index) => ({
    index: index + 1,
    document: part.document,
    summary: part.summary,
    keyPoints: part.keyPoints,
    keywords: part.keywords,
  }));
}
