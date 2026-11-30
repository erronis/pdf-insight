// The result JSON schema (brief §04 + `meta`), shared by the frontend and the Worker.
// Must stay free of DOM and Worker APIs. No transforms here: cleaning lives in normalize.ts,
// so z.toJSONSchema() works and input and output types stay the same (SPEC §5.2).
import { z } from 'zod';

// Zod normally probes `new Function` to build faster validators. Our Content-Security-Policy (and
// the Worker runtime) forbid eval, so the probe would only log a CSP violation. Skip it.
z.config({ jitless: true });

export const DOCUMENT_TYPES = ['faktura', 'umowa', 'oferta', 'raport', 'inne'] as const;
export const PROVIDERS = ['gemini', 'anthropic'] as const;

const ISO_DATE_PATTERN = /^\d{4}(-\d{2}(-\d{2})?)?$/;

/**
 * True for "YYYY", "YYYY-MM" or "YYYY-MM-DD" that exist in the calendar
 * (month 01–12, day within that month, 29 Feb only in leap years).
 */
export function isRealCalendarDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const [yearPart, monthPart, dayPart] = value.split('-');
  const year = Number(yearPart);
  if (monthPart === undefined) return true;

  const month = Number(monthPart);
  if (month < 1 || month > 12) return false;
  if (dayPart === undefined) return true;

  const day = Number(dayPart);
  // Day 0 of the next month is the last day of this month.
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day >= 1 && day <= daysInMonth;
}

const isoDate = z
  .string()
  .regex(ISO_DATE_PATTERN, 'ISO 8601: YYYY, YYYY-MM or YYYY-MM-DD')
  .refine(isRealCalendarDate, 'Not a real calendar date');
const languageCode = z.string().regex(/^[a-z]{2}$/, 'ISO 639-1 code');
const currencyCode = z.string().regex(/^[A-Z]{3}$/, 'ISO 4217 code');
const text = z.string().min(1);

/** The `document` fields the model fills in. fileName and pages come from the browser. */
export const AiDocumentSchema = z.object({
  language: languageCode.describe('Main language of the document, ISO 639-1, e.g. "pl", "en".'),
  type: z.enum(DOCUMENT_TYPES).describe('Document type. Use "inne" when none of the others fits.'),
  title: text
    .nullable()
    .describe("The document's own title as written in it, or null. Never invent one."),
  date: isoDate
    .nullable()
    .describe('Issue or signing date of the document (YYYY, YYYY-MM or YYYY-MM-DD), or null.'),
});

/** What the model returns for one analysis (no fileName/pages/meta). */
export const AiExtractionSchema = z.object({
  document: AiDocumentSchema,
  summary: text
    .max(1500)
    .describe('3–5 sentences in the language of the document. Only facts from the document.'),
  keyPoints: z
    .array(text)
    .min(3)
    .max(7)
    .describe('3–7 short key points in the language of the document.'),
  entities: z.object({
    organizations: z
      .array(text)
      .describe('Companies and institutions named in the document. [] if none.'),
    people: z.array(text).describe('People named in the document. [] if none.'),
  }),
  amounts: z
    .array(
      z.object({
        value: z.number().describe('The amount as a number, e.g. 12500.5.'),
        currency: currencyCode
          .nullable()
          .describe('ISO 4217 code, e.g. "PLN", "EUR", or null if not stated.'),
        context: text.describe('What the amount is, in the language of the document.'),
      }),
    )
    .describe('Money amounts stated in the document. [] if none.'),
  dates: z
    .array(
      z.object({
        date: isoDate.describe('YYYY, YYYY-MM or YYYY-MM-DD.'),
        context: text.describe('What the date is, in the language of the document.'),
      }),
    )
    .describe('Dates stated in the document. [] if none.'),
  keywords: z.array(text).max(15).describe('3–10 keywords in the language of the document.'),
});

/** The final "summarize the whole document" call for long documents (Step 6). */
export const FinalizeResultSchema = AiExtractionSchema.pick({
  document: true,
  summary: true,
  keyPoints: true,
  keywords: true,
});

/** Added field (the brief allows additions): how the result was produced. Filled by the client. */
export const MetaSchema = z.object({
  schemaVersion: z.literal('1.0'),
  provider: z.enum(PROVIDERS),
  model: text,
  analyzedAt: z.iso.datetime(),
  durationMs: z.number().int().nonnegative(),
  extraction: z.enum(['text', 'pdf']),
  chunks: z.number().int().min(1),
  truncated: z.boolean(),
  textChars: z.number().int().nonnegative(),
});

/**
 * The full result shown to the user and exported as .json.
 * Parsed output follows the schema's key order, so fileName and pages come first, as in the brief.
 */
export const InsightSchema = AiExtractionSchema.extend({
  document: z.object({
    fileName: text,
    pages: z.number().int().min(1),
    ...AiDocumentSchema.shape,
  }),
  meta: MetaSchema,
});

export type AiExtraction = z.infer<typeof AiExtractionSchema>;
export type FinalizeResult = z.infer<typeof FinalizeResultSchema>;
export type Meta = z.infer<typeof MetaSchema>;
export type Insight = z.infer<typeof InsightSchema>;
