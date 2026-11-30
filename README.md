# PDF Insight

> **Status: planning.** This README is a placeholder. Step 10 of the plan replaces it with the
> real project README (demo link, screenshot, architecture, local setup, limitations).

A web app that reads a PDF, writes a short summary and turns the content into structured JSON.
React + TypeScript on GitHub Pages, Cloudflare Worker as the AI proxy, Google Gemini (free tier)
by default.

## Start here

| File | For | What |
|---|---|---|
| [`docs/PLAN.md`](docs/PLAN.md) | you | Steps with *what / done when / test it yourself*, plus the status table |
| [`CLAUDE.md`](CLAUDE.md) | Claude Code | How to work in this repo, hard rules, conventions (loaded automatically) |
| [`docs/SPEC.md`](docs/SPEC.md) | Claude Code (and you, for details) | Decisions, schema, API contract, prompts, algorithms, checklists |
| [`AI_LOG.md`](AI_LOG.md) | reviewers | AI usage log (required deliverable), started during planning |

## First session on the new PC

1. Do PLAN **Step 0** yourself (accounts, keys, model IDs, test PDFs).
2. Open this folder in Claude Code and say: *"Read CLAUDE.md and docs/PLAN.md, then start Step 1."*
