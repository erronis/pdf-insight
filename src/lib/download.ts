// JSON export (F-05, SPEC §8.7).
import type { Insight } from './schema';

/** "Umowa serwisowa (wersja 2).pdf" → "Umowa_serwisowa_wersja_2_.insight.json". Keeps Polish letters. */
export function downloadFileName(pdfFileName: string): string {
  const base = pdfFileName
    .replace(/\.pdf$/i, '')
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .replace(/^[._]+/, '');
  return `${base === '' ? 'dokument' : base}.insight.json`;
}

/** Pretty-printed JSON, exactly what the preview shows and the file contains. */
export function insightToJson(insight: Insight): string {
  return JSON.stringify(insight, null, 2);
}

/** Saves the result as a .json file through a temporary download link. */
export function downloadInsight(insight: Insight): void {
  const blob = new Blob([insightToJson(insight)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = downloadFileName(insight.document.fileName);
  link.click();
  // Free the memory once the browser has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
