# AI_LOG

How AI tools were used to build PDF Insight. Required by the brief (section 05).
Started during planning; Claude Code appends draft entries during implementation (see
`CLAUDE.md`), and I review and edit every entry. Final clean-up happens in Step 10.

## Tools

| Tool                                             | Used for                                                                         |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| Claude Code (desktop app, model Claude Opus 5.5) | Reading the brief, planning, writing `CLAUDE.md`, `docs/PLAN.md`, `docs/SPEC.md` |
| Claude Code web search                           | Checking current free-tier limits of LLM APIs and Cloudflare rate-limiting docs  |
| _(add during implementation)_                    |                                                                                  |

## How I worked

1. Planning session: the brief went to Claude Code, which produced a plan. I corrected it and
   picked the options (LLM provider, docs language), then had it write the plan as files.
2. Implementation: one step from `docs/PLAN.md` at a time. Claude implements, `npm run check`
   must pass, then I run the step's manual tests before committing.

## Key prompts

> Keep 3–5 in the final version, each with what it produced.

1. **Planning** (brief PDF attached):
   `i got this task, can you prepare plan for this?`
   → a 24 h plan: architecture (React on Pages + Worker proxy + LLM), timeline, security list.

2. **Turning the plan into documentation:**
   `dont start any phase, we are just planning, create proper documentation in ...\pdf-insight — claude instructions how to code (something like claude.md); human readable
   (short and precise) instruction of steps — each step should have "what", "when done",
   "tests" where tests are things I can do by myself; optionally detailed instructions for
   claude ... make everything in pdf-insight folder as full plan; in case of anything not clear ask`
   → `CLAUDE.md`, `docs/PLAN.md` (steps with manual tests), `docs/SPEC.md` (decisions, schema,
   API contract, prompts). Claude asked 3 clarifying questions first (LLM provider, docs
   language, whether to copy the brief).

3. **First tests with Anthropic models:** After Claude ask which model to use: `(...)about "Should the deployed Worker use Haiku 5.5 too, or keep Opus 5.5?" go with haiku - lets test it on cheaper model - this could create some problems to deal with now: like injection or parsing errors as this should be worse model` - using weaker model is good decision, especially when specs says to use free LLMs.

## Where the AI was wrong

| #   | What happened                                                                                                       | How I caught it                                                        | Fix                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | The first plan used the paid Claude API as the backend LLM, although the brief says free API limits must be enough. | Re-read the brief's "Warunki" section; told Claude "Need a free tier". | Use Gemini free tier as default. Claude stays as a optional provider for development without quota limits. |
| 2   | _(add during implementation)_                                                                                       |                                                                        |                                                                                                            |

## Notes on things the AI could not know

- Web search returned **conflicting** free-tier numbers and model names for the Gemini API.
  Decision: model IDs are config (`GEMINI_MODELS`), not code, and I check the real limits in
  Google AI Studio before Step 3.

  

## What I verified myself

- _(fill in per step: manual test results, timings, injection test, secret scans)_
- Every new feature that was implemented tested manually - described in PLAN.md in **Done when** under every step.
- Guardrails: I ran `npm run check` (strict types, ESLint, tests) before every commit and caught several mistakes before they reached the repo (e.g. invisible no-break spaces in a regex).
- When testing found out that Gemini model `Gemini 3.5 Flash Lite` sometimes makes mistakein in reading PDF data. Further investigation showed it is only occasional misread of date format `DD.MM.YYYY` with `MM.DD.YYYY`, added fix to prompt to minimalise this event.
