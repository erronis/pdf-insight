import { describe, expect, it } from 'vitest';
import { documentTypeLabel, formatAmount, formatDate, formatSeconds, languageName } from './format';

// Intl uses a no-break space in Polish numbers; normalize it so the expectations are readable.
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formatAmount', () => {
  it('formats PLN and EUR in Polish style', () => {
    expect(plain(formatAmount(12500, 'PLN'))).toBe('12 500,00 zł');
    expect(plain(formatAmount(4500, 'EUR'))).toBe('4500,00 €');
  });

  it('marks an amount without a currency', () => {
    expect(plain(formatAmount(180, null))).toBe('180 (waluta nieokreślona)');
  });

  it('falls back to number + code for a code Intl rejects', () => {
    expect(plain(formatAmount(10, 'XYZ1'))).toBe('10 XYZ1');
  });
});

describe('formatDate', () => {
  it('formats a full date in Polish', () => {
    expect(formatDate('2026-10-01')).toBe('1 października 2026');
  });

  it('leaves partial dates as they are', () => {
    expect(formatDate('2026-10')).toBe('2026-10');
    expect(formatDate('2026')).toBe('2026');
  });
});

describe('labels', () => {
  it('names languages in Polish', () => {
    expect(languageName('pl')).toBe('polski');
    expect(languageName('en')).toBe('angielski');
  });

  it('capitalizes document types', () => {
    expect(documentTypeLabel('faktura')).toBe('Faktura');
  });

  it('formats seconds with a Polish decimal comma', () => {
    expect(formatSeconds(8400)).toBe('8,4');
  });
});
