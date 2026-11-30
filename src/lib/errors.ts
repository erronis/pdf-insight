// Error codes and their Polish messages (SPEC §8.8). The Worker returns codes; this file is the
// only place with user-facing error text.
import type { ApiErrorCode } from './apiContract';

/** Errors that happen in the browser, before or around the API call. */
type ClientErrorCode =
  | 'FILE_MULTIPLE'
  | 'FILE_EMPTY'
  | 'FILE_TOO_LARGE'
  | 'FILE_NOT_PDF'
  | 'PDF_ENCRYPTED'
  | 'PDF_CORRUPT'
  | 'PDF_NO_TEXT'
  | 'NETWORK'
  | 'TIMEOUT'
  | 'VALIDATION_FAILED'
  | 'CONFIG'
  | 'CANCELLED';

export type ErrorCode = ClientErrorCode | ApiErrorCode;

export class AppError extends Error {
  readonly code: ErrorCode;
  /** Seconds to wait, from the Worker's RATE_LIMITED / DAILY_LIMIT responses. */
  readonly retryAfterSeconds: number | undefined;

  constructor(code: ErrorCode, options: { detail?: string; retryAfterSeconds?: number } = {}) {
    // `message` (the detail) is for developers; users see errorMessage(error).
    super(options.detail ?? code);
    this.name = 'AppError';
    this.code = code;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

const GENERIC = 'Wystąpił nieoczekiwany błąd. Spróbuj ponownie.';

const MESSAGES: Record<ErrorCode, string> = {
  FILE_MULTIPLE: 'Wgraj jeden plik naraz.',
  FILE_EMPTY: 'Plik jest pusty.',
  FILE_TOO_LARGE: 'Plik jest za duży. Maksymalny rozmiar to 10 MB.',
  FILE_NOT_PDF: 'To nie jest plik PDF. Wybierz plik z rozszerzeniem .pdf.',
  PDF_ENCRYPTED: 'Plik jest zabezpieczony hasłem. Usuń zabezpieczenie i spróbuj ponownie.',
  PDF_CORRUPT: 'Nie udało się odczytać pliku PDF. Plik może być uszkodzony.',
  PDF_NO_TEXT:
    'Ten PDF nie zawiera warstwy tekstowej (prawdopodobnie to skan), więc nie można odczytać jego treści.',
  NETWORK: 'Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.',
  TIMEOUT: 'Analiza trwa zbyt długo. Spróbuj ponownie za chwilę.',
  RATE_LIMITED: 'Zbyt wiele żądań. Odczekaj chwilę i spróbuj ponownie.',
  DAILY_LIMIT: 'Dzienny limit wersji demo został wyczerpany. Spróbuj ponownie jutro.',
  AI_QUOTA: 'Limit darmowego API AI jest chwilowo wyczerpany. Spróbuj za kilka minut.',
  AI_UNAVAILABLE: 'Usługa AI jest chwilowo niedostępna. Spróbuj ponownie.',
  AI_BLOCKED: 'Usługa AI odmówiła analizy tego dokumentu.',
  AI_INVALID_RESPONSE:
    'AI zwróciło niepoprawne dane (także przy ponownej próbie). Spróbuj ponownie.',
  VALIDATION_FAILED: 'Otrzymane dane nie są zgodne ze schematem. Spróbuj ponownie.',
  TOO_LARGE: 'Tekst dokumentu jest zbyt długi do analizy.',
  NOT_SUPPORTED: 'Ta funkcja nie jest dostępna w obecnej konfiguracji.',
  ORIGIN_NOT_ALLOWED: GENERIC,
  BAD_REQUEST: GENERIC,
  NOT_FOUND: GENERIC,
  METHOD_NOT_ALLOWED: GENERIC,
  CONFIG: GENERIC,
  INTERNAL: GENERIC,
  CANCELLED: 'Analiza została anulowana.',
};

/** The Polish message for an error, with the wait time filled in when the Worker sent one. */
export function errorMessage(error: AppError): string {
  if (error.code === 'RATE_LIMITED' && error.retryAfterSeconds !== undefined) {
    return `Zbyt wiele żądań. Odczekaj ${error.retryAfterSeconds} s i spróbuj ponownie.`;
  }
  return MESSAGES[error.code];
}

// Problems with the file itself: retrying the same file can't help.
const NOT_RETRYABLE = new Set<ErrorCode>([
  'FILE_MULTIPLE',
  'FILE_EMPTY',
  'FILE_TOO_LARGE',
  'FILE_NOT_PDF',
  'PDF_ENCRYPTED',
  'PDF_CORRUPT',
  'PDF_NO_TEXT',
  'TOO_LARGE',
  'NOT_SUPPORTED',
]);

export function isRetryable(code: ErrorCode): boolean {
  return !NOT_RETRYABLE.has(code);
}

/** Anything thrown → AppError. Unknown errors become INTERNAL. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return new AppError('INTERNAL', { detail });
}
