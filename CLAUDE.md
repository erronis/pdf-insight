# PDF Insight — instructions for Claude

A recruitment task ("Vibe Coder"). Build a public web app that takes a PDF, shows a short
summary plus structured data, and exports schema-valid JSON. React + TypeScript on GitHub
Pages, a Cloudflare Worker as the AI proxy, Google Gemini (free tier) by default, with a
switch to the Anthropic API.

**Deadline:** 24 h from when the brief was received. **The demo must keep working for 14 days after submission.**

## Documents — read these first

| File | What it is | When to read |
|---|---|---|
| `docs/PLAN.md` | The human step plan: what / done when / manual tests, plus the **status table** | At the start of every session |
| `docs/SPEC.md` | Full technical spec: decisions, schema, API contract, prompts, algorithms | Before coding each step (each step points to its sections) |
| `private/brief/Brief_Vibe_Coder_PDF_Insight.pdf` | The original brief (Polish, local only, not in git) | When a requirement is unclear |
| `AI_LOG.md` | Required deliverable: AI usage log, written by the user | Never edit it; flag candidates as in rule 7 |

If PLAN.md or SPEC.md contradicts the brief, the brief wins. Point out the conflict to the user.

## How to work in this repo

1. **One step at a time.** Find the first unchecked step in the `docs/PLAN.md` status table.
   Read that step and the SPEC sections it references, then implement only that step.
2. **Finishing a step:** run `npm run check` (lint + format check + typecheck + tests + build)
   and fix everything. Then report to the user:
   - what changed (files, short),
   - the step's "Test it yourself" list from PLAN.md, so the user can verify by hand,
   - a proposed Conventional Commit message (or several, if the step has logical parts).
   Do not start the next step until the user says the manual tests passed. Then tick the step
   in the PLAN.md status table.
3. **Git belongs to the user.** Never run `git init`, `git commit`, `git push`, `gh repo create`
   or change remote settings unless the user asks in that message. When asked, use
   Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `ci:`, `chore:`, `refactor:`),
   several small logical commits rather than one big one.
4. **Decisions in SPEC.md §2 are settled.** If you think one should change, ask first. If the
   user agrees, update SPEC.md (decision + reason) in the same change.
5. **Verify external APIs before coding against them.** Your training data may be stale. Check
   the official docs for: the Gemini REST API (`generateContent`, `responseJsonSchema`, the
   Files API), Wrangler config keys (`ratelimits`, `kv_namespaces`, `vars`), `pdfjs-dist`
   worker setup, and the GitHub Pages actions. **Model IDs are config (env vars), never
   hard-coded in logic.** Use the `claude-api` skill when writing the Anthropic adapter.
6. **Explainability is a pass/fail criterion.** The user must be able to explain every line
   ("code you can't explain" disqualifies). So:
   - prefer plain, boring code: small functions, explicit types, no clever generics or metaprogramming;
   - no dependency outside the list in SPEC §4.3 without asking;
   - comments explain *why*, only where it isn't obvious;
   - after each step, offer a short walkthrough of the new code.
7. **AI_LOG.md is written by the user only. Never edit it.** When something is worth logging
   (the user corrects you or catches a problem, e.g. in manual tests; a bug from an earlier step
   turns up later; a notable prompt or decision), tell the user **loudly**, so it can't get lost
   in a long report:
   - put it at the very top of the reply, under a heading `## 📝 AI_LOG candidate`;
   - one or two lines each: what happened, how it was caught, the fix (facts only, no draft prose);
   - then ask with a pick-list question (e.g. AskUserQuestion: "Add to AI_LOG" / "Skip"), so the
     user has to answer it.
   Mistakes you catch and fix yourself within the same step (lint, tests, typecheck) are not
   candidates. Never invent candidates.
8. When a requirement or behaviour is ambiguous, ask. Don't guess.

## Hard rules (from the brief; some are disqualifiers)

- **API keys never in the frontend or in git history.** Keys live only in Worker secrets
  (`wrangler secret put …`) or in the local `.dev.vars` (gitignored). `VITE_*` variables are
  public: never put a secret in one. Before proposing any commit, check the staged diff for
  `AIza` (Google key prefix), `sk-ant-` (Anthropic key prefix), `.env`, `.dev.vars`.
- TypeScript `strict` with zero type errors. **No `any`.** Use `unknown` + Zod or type guards.
- **No `console.log`.** Frontend: no console calls at all. Worker: `console.error` and
  `console.warn` only, and never log document content (metadata only: sizes, timings,
  status, model).
- **No `dangerouslySetInnerHTML`**, no `innerHTML`. Render everything as React text.
- **PDF content is data, not instructions.** It always goes inside the `<document>` delimiters
  defined in SPEC §7.4 and is sanitized as described there. The client never sends prompts;
  prompts live only in the Worker.
- AI output pipeline: **parse → normalize → Zod-validate → (on failure, exactly 1 retry) →
  error.** The frontend validates the final JSON again before displaying it.
- **All user-facing text in Polish.** Code, identifiers, comments, commit messages and docs in English.
- Accessibility: keyboard-operable, visible focus, AA contrast, works from 360 px wide.
- The required folder structure is `src/components/`, `src/lib/`, `src/api/`. Backend in `worker/`.

## Architecture (summary; details in SPEC §3)

```
Browser (GitHub Pages, React SPA)            Cloudflare Worker (worker/)             LLM API
pick file → validate → pdf.js text  ──POST──►  CORS → rate limit → size cap  ──►  Gemini (default)
compose Insight → Zod → render     ◄──JSON──   prompt → parse → normalize →       or Anthropic
history (localStorage), JSON export            Zod validate → 1 retry             (LLM_PROVIDER)
```

- Text is extracted **in the browser** (pdf.js). Only text plus metadata goes to the Worker.
- `document.fileName` and `document.pages` come from the browser, never from the model.
- One Zod schema (`src/lib/schema.ts`) is shared by the frontend and the Worker. It must stay
  free of browser and Worker-only APIs.
- No router (single screen), so none of the GitHub Pages routing problems apply.

## Layout

```
src/components/   React UI components (+ *.module.css)
src/lib/          pure logic: schema, normalize, file validation, pdf text, chunking, merge,
                  history, download, formatting, error messages, useAnalysis (state machine)
src/api/          HTTP client for the Worker + analysis orchestration (single / chunked / scan)
worker/           Cloudflare Worker: src/index.ts router, cors, limits, errors, analyze,
                  prompt, requestSchemas, providers/{types,gemini,anthropic,index}.ts,
                  wrangler.jsonc
scripts/          smoke-api.mjs (manual API checks; uses process.stdout.write, not console.log)
docs/             PLAN.md, SPEC.md
private/          gitignored as a whole: brief/, test-pdfs/ (+ generator), the user's notes.
                  Anything not meant for the public repo goes here. Never reference it from app code.
```

## Commands (defined in Step 1; see SPEC §4.4)

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server (http://localhost:5173/pdf-insight/) |
| `npm run dev:api` | Worker locally via `wrangler dev` (http://localhost:8787), reads `.dev.vars` |
| `npm run check` | lint + format:check + typecheck + test + build. **Run before every "step done".** |
| `npm test` | Vitest, run once |
| `npm run deploy:api` | Deploy the Worker (provider from `wrangler.jsonc`: Gemini) |
| `npm run deploy:api:anthropic` | Emergency switch: same deploy, but `LLM_PROVIDER=anthropic`. Back with `npm run deploy:api` |
| `npm run smoke -- --url <api>` | Manual API smoke test (SPEC §11.3) |

## Coding conventions

- React function components and hooks only. App state lives in one `useReducer` state machine
  (`src/lib/useAnalysis.ts`, SPEC §8.2). Components stay presentational where possible.
- Styling: CSS Modules plus a small global `index.css` with CSS variables. No UI kits, no Tailwind.
- Named exports. Files: `PascalCase.tsx` for components, `camelCase.ts` for the rest.
- Errors: `AppError { code: ErrorCode; detail?: string }`. Codes map to Polish messages in
  `src/lib/errors.ts` (SPEC §8.8). The Worker returns codes, not Polish text.
- Pure logic goes in `src/lib/` with Vitest tests next to it (`*.test.ts`).
- Shell: the user may be on Windows/PowerShell. Put commands in npm scripts and avoid
  bash-only syntax in scripts. Node LTS ≥ 22.
- **This folder is not empty** (docs live here). Never let `create-vite` "remove existing
  files". Follow SPEC §4.1.

## Provider switching (for development)

`LLM_PROVIDER` (`gemini` | `anthropic`) is a Worker variable. Prompts are shared by both
adapters, so prompt tuning on one carries over. If the Gemini free tier returns 429 during
development, the user may set `LLM_PROVIDER=anthropic` in `.dev.vars` (paid key). Steps 3–5 ran on
`anthropic`; since Step 5b the public demo runs on `gemini` (`gemini-3.5-flash-lite`) unless the
user decides otherwise. The client can never choose the provider.
