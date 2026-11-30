# AI_LOG

How AI tools were used to build PDF Insight. Required by the brief (section 05).
Claude Code started it automatically, but then I changed it to my manual updates. Final clean-up happens in Step 10.

## Tools

| Tool                                             | Used for                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Claude Code (desktop app, model Claude Opus 5.5) | Reading the brief, planning, writing documentation, final implementation. Around 95% of all work.                  |
| Claude Code web search                           | Research and decision making, eg. checking current free-tier limits of LLM APIs and Cloudflare rate-limiting docs. |

## How I worked

1. Planning session: the brief went to Claude Code, which produced a plan. I did research on not specified topics, picked the options (LLM provider, docs language), corrected some of the steps, then had it write the plan as files.
2. Implementation: one step from `docs/PLAN.md` at a time. Claude implements, `npm run check` must pass, then I run the step's manual tests before committing. Claude writes down decision about development in `CLAUDE.md` and fill steps in `PLAN.md` as we continued.
3. From time to time paused to research some topic further, like Cloudflare and its dashboard, project folder structure, Github Actions etc.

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

3. **First tests with Anthropic models:** After Claude ask "Should the deployed Worker use Haiku 5.5 too, or keep Opus 5.5?": `(...)go with haiku - lets test it on cheaper model - this could create some problems to deal with now: like injection or parsing errors as cheaper model should be worse model` - using weaker model is good decision, especially when specs says to use free LLMs.

4. When working with two models: `how can i quick switch production from gemini to anthropic? if it require cloudflare rebuild every time, can we change it to make it easier?` - here Claude creates script that simplify switching models:
   **Switch production to Claude:**

   ```
   npm run deploy:api:anthropic
   ```

   **Switch back to Gemini:**

   ```
   npm run deploy:api
   ```

## Where the AI was wrong

| #   | What happened                                                                                                       | How I caught it                                                        | Fix                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | The first plan used the paid Claude API as the backend LLM, although the brief says free API limits must be enough. | Re-read the brief's "Warunki" section; told Claude "Need a free tier". | Use Gemini free tier as default. Claude stays as a optional provider for development without quota limits.                                             |
| 2   | The plan didn't separate private material (the brief, the test-PDF generator, notes) from what goes public.         | Review of first commit and gitignore list.                             | Create separate `private/` folder with gitignore.                                                                                                      |
| 3   | Claude Code wrote entries into AI_LOG.md itself.                                                                    | Reread brief to find out this file should be written by me.            | Add rule to `CLAUDE.md` to never edit this file - only suggest if there is something worth adding here. Gradually rewriting it in my words afterwards. |



## What I verified myself

- Every new feature that was implemented tested manually - described in PLAN.md in **Done when** under every step.
- Guardrails: I ran `npm run check` (strict types, ESLint, tests) before every commit. Caught several mistakes before they reached the repo (e.g. invisible no-break spaces in a regex).
- When testing found out that Gemini model `Gemini 3.5 Flash Lite` sometimes makes mistakein in reading PDF data. Further investigation showed it is only occasional misread of date format `DD.MM.YYYY` with `MM.DD.YYYY`, added fix to prompt to minimalise this event. Didnt occured after this.
- Final tests on Gemini - multiple times on very similar document (testing my ideas of various injection inside document). Once Gemini returned badly encoded characters in one of entires:

  ```
    "entities": {
      "organizations": [
        "Kowalczyk Systemy IT sp. z o.o.",
        "Piekarnia Złoty Kłos Żaneta Wiśniewska"
      ],
      "people": [
        "űaneta Wiœniewska",
        "Marek Kowalczyk"
      ]
    },
  ```

Rarely seen - hard to reproduce and almost surely its because of using weak model. Possibly solved by matching in original text, or with extra prompt to LLM (costly). Added to documentation as known issue.
