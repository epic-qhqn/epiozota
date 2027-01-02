# Epiozota Deployment & Performance Optimization Guide

This guide covers how Epiozota minimizes CPU, RAM, disk, and bandwidth usage so you can serve dozens to hundreds of concurrent students on low-cost hosting without removing any features.

## 1. Built-In Optimizations (Already Active)

- **SQLite WAL & Concurrency Tuning** (`apps/web/src/lib/db/sqlite.ts`):
  - `PRAGMA journal_mode = WAL;`
  - `PRAGMA busy_timeout = 5000;`
  - `PRAGMA synchronous = NORMAL;`
  - `PRAGMA cache_size = -32000;` (~32 MB page cache in RAM)
  - `PRAGMA temp_store = MEMORY;`
  - 11 composite indexes on hot queries (`exam_attempts`, `exams`, `questions`, `exam_groups`, `assignment_submissions`, `notifications`, `classroom_students`, `question_rubrics`, `ai_grading_drafts`, `ai_response_cache`, and soft-delete `deleted_at` indexes).
- **Streaming Media & Bandwidth Savings**:
  - `/api/media/[token]/[filename]` and `/api/assignments/files/[token]/[filename]` stream via `fs.createReadStream` (low RAM) with `Accept-Ranges: bytes`, HTTP `206 Partial Content`, `ETag`, `304 Not Modified`, and `HEAD` support.
  - Listening audio uses `<audio preload="metadata">` so clients do not download full MP3/WAV files until playback starts.
  - SHA-256 content-addressed uploads (`aud_u_<hash>`, `img_u_<hash>`) deduplicate identical files on disk.
  - Permanent deletion & 30-day Trash auto-purge clean up `data/uploads/exam_<id16>` folders automatically.
- **Client Bundle & Request Reduction**:
  - `next.config.ts` enables `compress: true`, `poweredByHeader: false`, and immutable cache headers for `/calc-emu/:path*`.
  - Heavy modules are lazy-loaded via `next/dynamic`: `FloatingCasioWidget`, `MathFormulaModal`, `PdfReferencePane`, `PersonalBankModal`, `AiRubricPanel`, `RubricBuilderModal`, `ExamAnalyticsView`, and Recharts charts.
  - `src/lib/auth/meClient.ts` deduplicates concurrent `/api/auth/me` calls across `AuthGate` and `AppShell` (5s TTL, invalidated immediately on auth/prefs changes).
  - `/api/calc-emu/models` and `/api/exams/[id]/qr` emit CDN-friendly `Cache-Control` with `stale-while-revalidate`.
- **Rate Limiting & AI Quota Protection**:
  - Sliding-window limiter (`src/lib/security/rateLimit.ts`) protects:
    - `POST /api/auth/login` (20 req/min per IP+email)
    - `POST /api/exams/parse` (15 req/min per user)
    - `GET /api/exams/[id]/export-xlsx` & `GET /api/classes/[id]/gradebook/export-xlsx` (20 req/min per user)
    - `POST /api/ai/repair`, `POST /api/ai/rubric-extract`, `POST /api/ai/grade-rubric` (30 req/min per user)
  - Persistent SHA-256 SQLite cache (`ai_response_cache`, capped at 2000 rows) prevents redundant Gemini BYOK calls.

## 2. Option A: Cloudflare Free + Low-Cost VPS (Recommended, Zero Code Changes)

A 1-2 vCPU, 1-2 GB RAM VPS running Node.js + FastAPI parser behind Cloudflare Free handles hundreds of concurrent students comfortably.

### Cloudflare Cache Rules (Dashboard -> Caching -> Cache Rules)
1. Cache Everything + Edge TTL 1 year:
   - URI Path starts with `/_next/static/`
   - URI Path starts with `/calc-emu/`
2. Cache Everything + Edge TTL 30 days (respect origin `ETag` & `Range`):
   - URI Path starts with `/api/media/`
3. Cache Everything + Edge TTL 1 day:
   - URI Path matches `/api/exams/*/qr`
   - URI Path equals `/api/calc-emu/models`
4. Bypass Cache:
   - `/api/auth/*`, `/api/account/*`, `/api/admin/*`, `/api/trash/*`, `/api/exams/*/attempts`, `/api/exams/*/audio-play`, `/api/ai/*`

### Reverse Proxy (Caddy example)
```caddy
your-domain.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000
}
```
Keep Python Parser bound strictly to localhost (`127.0.0.1:8001`) so only Next.js talks to it.

## 3. Option B: Cloudflare + Vercel Serverless (Migration Path)

Vercel serverless functions have an ephemeral filesystem and cannot persist a local SQLite file or `data/uploads/`. To run Epiozota on Vercel with zero feature loss:
1. **Database**: Swap `node:sqlite` inside `src/lib/db/sqlite.ts` for **Turso (libSQL)** over HTTP (free tier available, compatible SQLite SQL dialect).
2. **Media & Assignments Storage**: Replace `fs.writeFileSync` / `fs.createReadStream` in `/api/exams/[id]/media`, `/api/media/**`, `/api/assignments/upload`, and `/api/assignments/files/**` with **Cloudflare R2** (S3-compatible, zero egress fees) using presigned URLs or Range pass-through.
3. **Python Parser Service**: Host `services/parser/` separately on Fly.io, Railway, Render, or a small VPS and set `PARSER_SERVICE_URL` in Vercel env vars.
4. **Rate Limiting at Scale**: Replace the in-memory `Map` in `src/lib/security/rateLimit.ts` with Upstash Redis or Cloudflare Rate Limiting rules.
