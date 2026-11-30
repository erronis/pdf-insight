// Checks a picked or dropped file before reading it (SPEC §8.3). Cheap checks first.
import { AppError } from './errors';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Every real PDF starts (within the first bytes) with this signature. */
const PDF_SIGNATURE = '%PDF-';
const SIGNATURE_SEARCH_BYTES = 1024;

async function hasPdfSignature(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, SIGNATURE_SEARCH_BYTES).arrayBuffer());
  // The signature is plain ASCII, so mapping each byte to a character is enough.
  const head = String.fromCharCode(...bytes);
  return head.includes(PDF_SIGNATURE);
}

/**
 * Returns the single valid PDF file, or an error. `null` when nothing was picked
 * (e.g. the file dialog was cancelled), which the UI simply ignores.
 */
export async function validateFile(
  files: FileList | File[],
): Promise<{ file: File } | { error: AppError } | null> {
  if (files.length === 0) return null;
  if (files.length > 1) return { error: new AppError('FILE_MULTIPLE') };

  const file = files[0];
  if (file === undefined) return null;
  if (file.size === 0) return { error: new AppError('FILE_EMPTY') };
  if (file.size > MAX_FILE_BYTES) return { error: new AppError('FILE_TOO_LARGE') };

  const looksLikePdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
  if (!looksLikePdf) return { error: new AppError('FILE_NOT_PDF') };

  // Catches renamed files, e.g. a .txt saved as .pdf (test file T7).
  if (!(await hasPdfSignature(file))) return { error: new AppError('FILE_NOT_PDF') };

  return { file };
}
