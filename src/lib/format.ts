// Display formatting in Polish (SPEC §8.7). Pure functions, no React.
import type { Insight } from './schema';

type DocumentType = Insight['document']['type'];

const TYPE_LABELS: Record<DocumentType, string> = {
  faktura: 'Faktura',
  umowa: 'Umowa',
  oferta: 'Oferta',
  raport: 'Raport',
  inne: 'Inne',
};

export function documentTypeLabel(type: DocumentType): string {
  return TYPE_LABELS[type];
}

const plNumber = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 });

/** 12500 + "PLN" → "12 500,00 zł"; unknown codes and null currency stay readable. */
export function formatAmount(value: number, currency: string | null): string {
  if (currency === null) return `${plNumber.format(value)} (waluta nieokreślona)`;
  try {
    return new Intl.NumberFormat('pl-PL', { style: 'currency', currency }).format(value);
  } catch {
    // Intl throws on codes it doesn't know; show the number and the code as they are.
    return `${plNumber.format(value)} ${currency}`;
  }
}

const plLongDate = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeZone: 'UTC' });

/** "2026-10-01" → "1 października 2026"; partial dates ("2026-10", "2026") are shown as they are. */
export function formatDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (match === null) return isoDate;
  const [, year, month, day] = match;
  return plLongDate.format(new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))));
}

const languageNames = new Intl.DisplayNames(['pl'], { type: 'language' });

/** "pl" → "polski", "en" → "angielski"; the code itself if the browser doesn't know it. */
export function languageName(code: string): string {
  try {
    return languageNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const plDateTime = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium', timeStyle: 'short' });

/** "2026-12-01T10:00:00.000Z" → "1 gru 2026, 11:00" in the user's own time zone. */
export function formatDateTime(isoDateTime: string): string {
  return plDateTime.format(new Date(isoDateTime));
}

/** 8400 → "8,4" (seconds, one decimal, Polish comma). */
export function formatSeconds(ms: number): string {
  return (ms / 1000).toLocaleString('pl-PL', { maximumFractionDigits: 1 });
}
