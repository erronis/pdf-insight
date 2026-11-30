import { describe, expect, it } from 'vitest';
import { API_ERROR_CODES } from './apiContract';
import { AppError, errorMessage, isRetryable, toAppError } from './errors';

describe('error messages (Polish, one per code)', () => {
  it.each(API_ERROR_CODES)('has a message for the Worker code %s', (code) => {
    expect(errorMessage(new AppError(code))).not.toBe('');
  });

  it('includes the wait time for RATE_LIMITED when the Worker sent it', () => {
    const error = new AppError('RATE_LIMITED', { retryAfterSeconds: 60 });
    expect(errorMessage(error)).toBe('Zbyt wiele żądań. Odczekaj 60 s i spróbuj ponownie.');
  });

  it('uses the messages from the plan for file errors', () => {
    expect(errorMessage(new AppError('FILE_TOO_LARGE'))).toMatch(/^Plik jest za duży/);
    expect(errorMessage(new AppError('FILE_NOT_PDF'))).toMatch(/^To nie jest plik PDF/);
    expect(errorMessage(new AppError('PDF_NO_TEXT'))).toContain('warstwy tekstowej');
  });
});

describe('isRetryable', () => {
  it.each(['FILE_TOO_LARGE', 'FILE_NOT_PDF', 'PDF_ENCRYPTED', 'PDF_NO_TEXT'] as const)(
    '%s: no (the same file would fail again)',
    (code) => {
      expect(isRetryable(code)).toBe(false);
    },
  );

  it.each(['NETWORK', 'TIMEOUT', 'AI_QUOTA', 'AI_INVALID_RESPONSE'] as const)('%s: yes', (code) => {
    expect(isRetryable(code)).toBe(true);
  });
});

describe('toAppError', () => {
  it('keeps an AppError as it is', () => {
    const error = new AppError('NETWORK');
    expect(toAppError(error)).toBe(error);
  });

  it('turns anything else into INTERNAL', () => {
    expect(toAppError(new TypeError('boom')).code).toBe('INTERNAL');
    expect(toAppError('text').code).toBe('INTERNAL');
  });
});
