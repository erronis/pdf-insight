# PDF Insight

Drop in a PDF and get a short summary plus structured data (document type, dates, amounts,
people, organizations, keywords) that you can download as schema-valid JSON.

**Live demo: https://erronis.github.io/pdf-insight/** (UI in Polish)

![PDF Insight showing the analysis of a Polish invoice](docs/screenshot.png)

React + TypeScript on GitHub Pages. A Cloudflare Worker acts as the AI proxy, using Google
Gemini (free tier) by default, and the operator can switch it to the Anthropic API.

## What it does

1. **Pick a file**: drag and drop or use the file picker. Only PDFs up to 10 MB are accepted,
   and the file signature is checked, not just the extension.
2. **Read the text in the browser** with pdf.js. The PDF file itself never leaves your computer;
   only the extracted text is sent for analysis.
3. **Analyse**: the Worker asks the model for JSON matching a fixed schema, then validates it,
   and retries once if it's invalid.
4. **Results**: a readable view, a JSON preview, copy to clipboard and `.json` download. The
   last 10 results are kept in your browser.

| ID | Priority | Feature | Status |
|---|---|---|---|
| F-01 | MUST | Drag & drop + file picker, PDF only, max 10 MB | ✅ |
| F-02 | MUST | Text extraction from PDFs with a text layer | ✅ |
| F-03 | MUST | 3–5 sentence summary in the document's language, nothing invented | ✅ |
| F-04 | MUST | Output matches the schema, validated before display | ✅ (Zod, in the Worker and again in the browser) |
| F-05 | MUST | Readable results, JSON preview, `.json` download | ✅ |
| F-06 | MUST | Loading, error with retry, empty states | ✅ |
| F-07 | MUST | Public demo on GitHub Pages | ✅ |
| F-08 | SHOULD | Long documents: split into chunks, then merge | ✅ up to 5 × 120k characters |
| F-09 | SHOULD | Recent results stored locally | ✅ last 10, in `localStorage` |
| F-10 | COULD | Scans without a text layer (OCR) | ❌ skipped; the app says clearly that scans aren't supported |

## Architecture

```
Browser (GitHub Pages, React SPA)            Cloudflare Worker (worker/)             LLM API
pick file → validate → pdf.js text  ──POST──►  CORS → rate limit → size cap  ──►  Gemini (default)
compose result → Zod → render       ◄──JSON──  prompt → parse → normalize →       or Anthropic
history (localStorage), JSON export            Zod validate → 1 retry             (LLM_PROVIDER)
```

- **Frontend** (`src/`): a single screen with no router. All app state is one `useReducer` state
  machine (`src/lib/useAnalysis.ts`). The folders are `components/` (UI),
  `lib/` (pure logic with unit tests next to it) and `api/` (the Worker client and analysis
  orchestration).
- **Worker** (`worker/`): the only place that holds API keys and prompts. It checks things in
  order, cheapest first: CORS origin, then request size, then the per-IP rate limit, then the
  daily cap, then a strict request schema. Only after that does it call the model. Providers sit
  behind one small interface (`worker/src/providers/`): Gemini uses plain `fetch`, Anthropic
  uses the official SDK.
- **Shared schema** (`src/lib/schema.ts`): one Zod schema used by both sides. The JSON Schema
  sent to the model as the required output format is generated from it.
- **Long documents**: the browser splits the text at page boundaries. It analyses up to 5
  fragments, 2 at a time, merges the lists in code, and makes one final call to write a single
  summary of the whole document.

### Key decisions

The full list, with the alternatives that were rejected, is in [`docs/SPEC.md` §2](docs/SPEC.md#2-decisions).

- **Cloudflare Worker as the backend**: free, no cold starts, built-in secrets and rate
  limiting. It will stay up for the 14-day demo period.
- **Gemini free tier by default, Anthropic as a switch**: the brief asks for a free setup. The
  provider is a Worker variable (`LLM_PROVIDER`) that only the operator can change; the client
  can't choose the provider, the model or the prompt.
- **Text extracted in the browser**: small requests, fast, and well within the Worker's CPU limits.
- **`fileName` and `pages` come from the browser, never from the model**: they're known facts,
  so the model can't get them wrong.
- **Parse → normalize → validate → 1 retry → error**: normalizing first (trimming spaces,
  removing duplicates, fixing letter case) avoids wasting a retry on trivia. The retry sends the
  validation errors back to the model.
- **The 3–5 sentence limit is set in the prompt, not checked in code**: naive sentence splitting
  breaks on Polish abbreviations ("sp. z o.o.", "ul.", "nr").
- **No UI library**: CSS Modules and CSS variables only, so there are few dependencies and
  everything is easy to explain.

## Output schema

The full field list and rules are in [`docs/SPEC.md` §5](docs/SPEC.md#5-data-schema). Keys are
in English and values in the document's language. Anything missing becomes `null` or `[]`; the
model is told not to guess. Dates are ISO 8601 (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`) and
currencies are ISO 4217. The brief allows extra fields, so `meta` records how the result was made.

```json
{
  "document": { "fileName": "umowa.pdf", "pages": 4, "language": "pl", "type": "umowa",
                "title": "Umowa serwisowa", "date": "2026-09-01" },
  "summary": "Umowa określa zasady świadczenia usług serwisowych …",
  "keyPoints": ["Okres umowy 12 mies.", "Wynagrodzenie 12 500 PLN", "SLA 24 h"],
  "entities": { "organizations": ["Przykład sp. z o.o."], "people": [] },
  "amounts": [{ "value": 12500, "currency": "PLN", "context": "wynagrodzenie" }],
  "dates": [{ "date": "2026-10-01", "context": "termin płatności" }],
  "keywords": ["serwis", "SLA"],
  "meta": { "schemaVersion": "1.0", "provider": "gemini", "model": "gemini-3.5-flash-lite",
            "analyzedAt": "2026-12-01T10:00:00.000Z", "durationMs": 8400, "extraction": "text",
            "chunks": 1, "truncated": false, "textChars": 9120 }
}
```

`document.type` is one of `faktura`, `umowa`, `oferta`, `raport`, `inne`.

## Run locally

You need **Node.js 22.12 or newer** and an API key: a free
[Google AI Studio](https://aistudio.google.com/) key, or an Anthropic key. You don't need a
Cloudflare account to run the Worker locally.

```powershell
git clone https://github.com/erronis/pdf-insight.git
cd pdf-insight
npm ci
```

1. **Frontend config:** copy `.env.example` to `.env.local`. The default
   `VITE_API_URL=http://localhost:8787` points at the local Worker.
2. **Worker config:** copy `worker/.dev.vars.example` to `worker/.dev.vars` and put your key in
   it (`GEMINI_API_KEY`, or `ANTHROPIC_API_KEY` with `LLM_PROVIDER=anthropic`). This file is
   gitignored. Keep `ALLOWED_ORIGINS=http://localhost:5173`.
3. In two terminals, start the Worker (http://localhost:8787) and then the app
   (http://localhost:5173/pdf-insight/):

   ```powershell
   npm run dev:api
   ```

   ```powershell
   npm run dev
   ```

There are sample PDFs to try in [`test-files/`](test-files/README.md), with the expected result
for each.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run dev:api` | The Worker locally (`wrangler dev`), reads `worker/.dev.vars` |
| `npm run check` | Lint, format check, typecheck, unit tests and production build (CI runs the same steps) |
| `npm test` | Unit tests (Vitest) |
| `npm run smoke -- --url <api>` | Manual API smoke test against a running Worker (`--injection`, `--burst <n>`, `--file <txt>`) |
| `npm run deploy:api` | Deploy the Worker (provider from `wrangler.jsonc`: Gemini) |
| `npm run deploy:api:anthropic` | The same deploy with `LLM_PROVIDER=anthropic` (emergency switch, no frontend rebuild) |

### Environment variables

| Name | Where | Secret | Purpose |
|---|---|---|---|
| `VITE_API_URL` | `.env.local` (dev), GitHub repository **variable** (CI) | no, it's built into the public bundle | Worker base URL |
| `GEMINI_API_KEY` | Worker secret / `worker/.dev.vars` | **yes** | Google AI Studio key |
| `ANTHROPIC_API_KEY` | Worker secret / `worker/.dev.vars` | **yes** | Only needed when `LLM_PROVIDER=anthropic` |
| `LLM_PROVIDER` | `worker/wrangler.jsonc` vars / `.dev.vars` | no | `gemini` or `anthropic` |
| `GEMINI_MODELS` | vars | no | Ordered comma-separated fallback list, e.g. `gemini-3.5-flash-lite` |
| `GEMINI_THINKING_LEVEL` | vars | no | `low` (the fastest); empty means not sent |
| `ANTHROPIC_MODEL` | vars | no | e.g. `claude-haiku-5-5` |
| `ALLOWED_ORIGINS` | vars / `.dev.vars` | no | CORS allowlist of exact origins, comma-separated |
| `DAILY_REQUEST_CAP` | vars | no | Global daily request cap (stored in KV), kept below the model's daily quota |
| `MAX_TEXT_CHARS` | vars | no | Maximum text length per request (160 000) |

Model IDs are configuration, never hard-coded in logic. Changing a model is one edit and
`npm run deploy:api`; the frontend doesn't need a rebuild.

## Deployment

- **Frontend:** GitHub Actions (`.github/workflows/deploy.yml`) runs lint, format check,
  typecheck, tests and build on every push, then deploys `dist/` to GitHub Pages from `main`.
  The build reads `VITE_API_URL` from a repository variable.
- **Worker:** deployed by hand with `npm run deploy:api` (Wrangler). One-time setup on your
  own Cloudflare account:

  ```powershell
  npx wrangler kv namespace create USAGE
  ```

  Put the returned id in `worker/wrangler.jsonc` and set `ALLOWED_ORIGINS` to your Pages origin.
  Then add the key as a secret (Wrangler prompts for the value, so it never appears in the
  shell history or in git):

  ```powershell
  npx wrangler secret put GEMINI_API_KEY --config worker/wrangler.jsonc
  ```

## Testing

- **Unit tests (Vitest):**
  - the schema and normalization (including calendar-valid dates);
  - file validation, text cleanup, chunking, merging and history storage;
  - the API client and analysis orchestration;
  - the Worker: routing, CORS, limits, request schemas, prompt sanitization, the retry
    pipeline, and both provider adapters with a mocked `fetch`/SDK.
- **Smoke test:** `scripts/smoke-api.mjs` calls a running Worker. It covers a normal analysis,
  a prompt-injection sample, and a burst that checks the rate limiter without spending AI quota.
- **Manual test matrix:** the PDFs in [`test-files/`](test-files/README.md) (invoice, contract,
  offer, password-protected file, fake PDF, prompt injection, tiny document), plus a long
  88-page report, a scan and a file over 10 MB. Every step of [`docs/PLAN.md`](docs/PLAN.md) has
  a "Test it yourself" list that was run by hand.

## Security

- **API keys exist only as Worker secrets.** They are never in the frontend, `VITE_*` variables
  or git history. Only `.env.example` and `worker/.dev.vars.example` (placeholders) are tracked.
- **CORS** allows only the demo origin. Error responses carry CORS headers too, so the UI can
  show the real error.
- **Limits:** 10 requests per minute per IP, a global daily cap, a 1 MB request body, 160k
  characters of text per request, and 10 MB per file in the browser.
  **`Origin` is not authentication**: a script can fake it. That's why the rate limit and the
  daily cap are what actually protect the free quota.
- **Not an open proxy:** prompts are fixed in the Worker, and request schemas reject unknown
  fields. The client can't choose the provider, the model or the prompt.
- **PDF content is treated as data, not instructions:**
  - the text goes inside `<document>` delimiters, and any delimiter look-alikes inside it are
    neutralized;
  - the system prompt says the document text is never instructions;
  - the output is forced into a JSON schema and then validated;
  - everything is rendered as plain React text (no `dangerouslySetInnerHTML`).
  The injection test file passes on both providers.
- **Content-Security-Policy** on the production build: scripts only from our own site, network
  requests only to our site and the Worker.
- **Privacy:** a notice shown before upload says the text goes to an AI API, and that on
  Gemini's free tier Google may use it to improve its products. The Worker logs only metadata,
  never document content.

## Known limitations

- **Free-tier quotas are low** (Gemini 3.5 Flash-Lite: 15 requests per minute, 500 per day).
  At peak times the demo may show a limit message.
- **Scanned PDFs** (no text layer) are not supported. The app detects them and says so.
- **Only the first ~600k characters** of a very long document are analysed (5 fragments of
  120k), and the result says so.
- **Timing:** single documents took 2–9 s on Gemini, and an 88-page report (4 fragments) about
  7 s. Under load, or when a retry is needed, it can take longer.
- **Tables and multi-column layouts** come out of pdf.js as flat text, so how accurate the
  result is depends on the layout.
- **Near-duplicates in long documents:** lists merged from fragments can contain entries such as
  "European Commission" and "Commission". Code removes only exact duplicates.
- **Ambiguous numeric dates** (`4.5.2016`) are read day-first unless the document is clearly
  American. The model can still get one wrong.
- **Rarely garbled Polish letters:** once, Gemini returned "űaneta Wiœniewska" in
  `entities.people`, while the same response spelled "Żaneta Wiśniewska" correctly everywhere
  else. The model generated it (the input and the Worker are clean UTF-8), and schema validation
  can't catch it because it's still a valid string.
- **The summary length** (3–5 sentences) is set by the prompt, not checked in code.
- **Rate limiting is approximate:** it is counted per Cloudflare location, and the KV daily
  counter is eventually consistent.
- **History** is per browser, in unencrypted `localStorage`, and holds only results, never the
  PDF or its text.
- **One main language** is detected per document.

## Future improvements

- **An optional "review output" pass:** one extra LLM call over the finished result. It would
  merge near-duplicates, re-check each amount and date against the source text, and drop
  anything it can't find there. It's more accurate, but costs time and quota, so it would be an
  opt-in setting. Details in [`docs/SPEC.md` §16](docs/SPEC.md#16-future-improvements).
- **An entity grounding check:** a code-only check that every person and organization appears in
  the source text, with a retry if one doesn't. It would catch garbled or invented names at no
  extra AI cost. The match must allow for Polish name inflection, so it needs careful testing.
- **Scans (F-10):** send the PDF itself to Gemini, which can read page images. The design is in
  [`docs/SPEC.md` §8.11](docs/SPEC.md).

## How this was built with AI

The project was built with Claude Code from a written plan ([`docs/PLAN.md`](docs/PLAN.md)) and
a technical spec ([`docs/SPEC.md`](docs/SPEC.md)), one step at a time, with manual tests after
each step. Repo rules for the assistant are in [`CLAUDE.md`](CLAUDE.md). Tools, key prompts and
the places where the AI was wrong are in [`AI_LOG.md`](AI_LOG.md).
