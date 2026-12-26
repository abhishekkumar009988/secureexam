# SecureExam

A proctored online examination platform built with Next.js 16, React 19, Vite/vinext, Cloudflare Workers, and Drizzle ORM over D1.

## Features

- **Exam authoring**: upload/import question papers (PDF/images via pdfjs), validate up to 1,000 unique questions with four distinct options, answer keys and explanations; configure duration, marks, negative marking, pass percentage, question/option shuffling, schedule (`opensAt` / `closesAt`) and result release policy.
- **Candidate registration**: configurable registration fields (text, email, number) with required and unique constraints, plus candidate roster management.
- **Anti-cheat / proctoring checks**: fullscreen, tab visibility, window focus, viewport fit, camera + BlazeFace face presence (single face, frame freshness), screen-share (entire monitor), display count, optional microphone and escape-key capture; configurable event limits and penalties (`Warn only`, `Pause for review`, `Block exam`).
- **Server-side grading & audit**: answer keys never sent to candidates (`publicQuestions` strips them), deterministic grading with negative marking and event penalties, audit trail of security incidents and admin actions.
- **Admin workbench**: exam configuration, question review, live candidate sessions, attempts and tickets.

## Stack

| Layer | Technology |
| --- | --- |
| UI | Next.js 16 / React 19 / Tailwind CSS 4 / shadcn-style components |
| Runtime | Vite 8 + vinext + Cloudflare Workers (`wrangler`) |
| Data | Cloudflare D1 with Drizzle ORM migrations (`drizzle/`) |
| Face detection | `@tensorflow/tfjs` + `@tensorflow-models/blazeface` (local assets in `public/vendor/face/`) |
| Container | Node.js 22, pnpm 11, Dockerfile with persistent `/data` |

## Quick start (Docker)

```bash
docker build -t secureexam .
docker run -p 8080:8080 -v secureexam-data:/data secureexam
```

The entrypoint (`scripts/blitz-entry.mjs`) applies local D1 migrations to `SECUREEXAM_DATA_DIR` (default `/data`), starts the local Worker on `SECUREEXAM_UPSTREAM_PORT` (default `8787`), and exposes it on `PORT` (default `8080`) through `scripts/blitz-proxy.mjs`.

## Local development

Requires Node.js >= 22.13 and pnpm 11.25.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Other scripts: `pnpm build`, `pnpm start`, `pnpm lint`, `pnpm test`, `pnpm db:generate`.

## Project layout

- `app/`, `components/`, `hooks/`, `lib/` — Next.js UI and shared helpers
- `public/` — static client scripts for exam security, face presence, PDF import, admin workbench
- `server/` — exam core (validation, grading, proctoring rules), API routing, D1 lifecycle
- `db/`, `drizzle/` — schema and versioned D1 migrations
- `scripts/` — build/start/proxy/container entrypoints

## Security notes

- Never commit `.dev.vars`, `.env*`, or local Worker state (`.wrangler/`, `/data`). They are ignored in `.gitignore`.
- Answer keys and explanations are stripped from candidate responses server-side.
- Proctoring events and exam configuration are validated on the server (`server/exam-core.ts`).
