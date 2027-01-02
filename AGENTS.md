# AGENTS.md - Epiozota

## 1. Documentation & Reply Rules
- **AGENTS.md format**: 100% English, strictly <= 200 lines total, strictly <= 500 chars per line.
- **No em-dash or en-dash anywhere**: use plain ASCII hyphen `-` in code, comments, UI text, docs, commits, and replies.
- **User replies**: respond concisely in Vietnamese with clickable `file:///` links using forward slashes.
- **No monetization clutter**: omit `Mua point`, `Nang VIP`, `Vi xu`, and ads from Epiozota UI.
- **No scraping**: never write console/F12 scraping scripts against third-party Azota accounts.
- **Gemini quota conservation**: strict BYOK only (`user_ai_settings`, encrypted AES-256-GCM, zero `.env` fallback). Admin key migrated from `.env` into `admin@admin.com` (currently `gemini-3.5-flash-lite`, auto-cached via SQLite `ai_response_cache` SHA-256).
- **Honest UX**: never force blind auto-fix on messy/unanswered exam files; show Tier 1 pre-check warnings and let users review in Editor. AI rubric grading always produces pending drafts for teacher approval.
- **Always live-verify before handoff**: run typecheck, tests, build, dash hygiene scan, and live API/browser checks.

## 2. Project Overview & Stack
- **Epiozota**: full-featured local clone of **Azota** (`PC + Mobile`, Teacher/Student/Admin).
- Active root: `C:\Users\kishikuun\Documents\epiozota`. Local launcher: `.\start-local.ps1`.
- Environment: Windows PowerShell 5.1, Node v26.15.0, Python 3.15.3. No LibreOffice (`soffice`) installed locally.
- **Backend parser (`services/parser/`, port `8001`)**: FastAPI, PyMuPDF, lxml, `python-docx 1.2.0`, pytest (venv at `services/parser/.venv`).
- **Web app (`apps/web/`, port `3000`)**: Next.js `15.5.31` App Router, React 19, TypeScript, Tailwind CSS (Light/Dark/System + 8 Azota palettes + 4 nav modes + Christmas mode).
- **Web data & UI libs**: SQLite via `node:sqlite` (`data/epiozota.db`, cookie `epiozota_session`), `@tanstack/react-query`, `recharts`, `exceljs` (server-only), `sonner`, `vaul`, Radix Dialog, CodeMirror 6, KaTeX, QRCode, `bcryptjs`, `zod`, `mathjs`, `lucide-react`.

## 3. Accounts, Auth Gate, Dual-Mode & Admin
- **Strict Auth Gate (`AuthGate.tsx`)**: unauthenticated visitors see ONLY standalone Login/Register (`AuthModal standalone`); zero dashboard/nav/exam content renders before `/api/auth/me` confirms a session. Uses `lib/auth/meClient.ts` for 5s request deduplication.
- **Student route guard**: `student` mode sees a clean `"Khu vuc danh cho Giao vien"` panel on teacher-only paths (`/exams`, `/assignments`, `/classes`, `/bank`, `/teachers`, `/analytics`, `/trash`, `/admin`); singular `/exam/[code]` and `/assignment/[code]` remain accessible.
- **Single seeded Admin**: `admin@admin.com` / `@dmin09Jan` (overrideable via `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD`). Admin cannot be created via API, banned, deleted, or stripped of teacher privileges.
- **Admin console (`/admin`, `/api/admin/**`)**: 6 tabs for users, 30-day user archive, `teacher_invite_codes`, content moderation, broadcast notifications & system settings, and audit logs.
- **Per-user Gemini BYOK (`/account?tab=ai`, `/api/account/ai-key`)**: each user uploads/pastes their own Gemini API key (AES-256-GCM encrypted in `user_ai_settings`). `POST /ai/scan-key` validates via Google Gemini without falling back to `.env`.
- **Dual-Mode**: Teacher/Admin <-> Student via `POST /api/account/switch-mode` (`{ mode: "student" | "teacher" }`). Default invite code `EPI27` seeded only when table is empty.
- **Access control**: `student` receives `403` on teacher write APIs. Auth supports local email/password and Google OAuth 2.0 (Authorization Code + PKCE + `state`).

## 4. Architecture, Key Modules & Routes
- `services/parser/app/`: `main.py`, `schemas.py`, `extractors/` (`ooxml_extractor.py`, `omml_to_latex.py`, `pdf_extractor.py`, `xlsx_extractor.py`), `exporters/docx_exporter.py`, `parser/` (`rule_parser.py`, `table_classifier.py`, `dsl_serializer.py`), `ai/` (`model_resolver.py`, `gemini_repair.py`).
- `apps/web/src/lib/`:
  - `db/sqlite.ts` (WAL + `busy_timeout=5000` + `synchronous=NORMAL` + `cache_size=-32000` + `temp_store=MEMORY` + composite indexes)
  - `ui/preferences.ts` (8 Azota palettes, Light/Dark/System, 4 nav modes, anti-FOUC boot script)
  - `auth/` (`session.ts`, `oauth.ts`, `inviteCodes.ts`, `meClient.ts`), `admin/adminService.ts`, `security/rateLimit.ts`
  - `ai/` (`userGeminiKey.ts`, `geminiClient.ts`, `rubricTypes.ts`, `rubricService.ts`)
  - `exam/` (`dsl.ts`, `exams.ts`, `duplicateExam.ts`, `grading.ts`, `shuffle.ts`, `resultAnalytics.ts`, `itemAnalysis.ts`, `examAnalytics.ts`, `activityLog.ts`, `highlightStore.ts`, `audioPlays.ts`)
  - `classes/gradebook.ts`, `export/excelExport.ts` (server-only `exceljs`), `media/rangeStream.ts`, `trash/trashService.ts`, `search.ts`, `notifications.ts`
  - `tools/` (`casioCalc.ts`, `chemBalancer.ts`, `equationSolver.ts`, `formulasData.ts`, `unitConverter.ts`)
- `apps/web/src/components/`:
  - `providers/AppProviders.tsx`, `auth/{AuthGate,AuthModal}.tsx`, `account/GeminiKeySettings.tsx`, `layout/{AppShell,AppearanceControls,BrandLogo,NotificationBell,QuickSearchModal}.tsx`
  - `charts/EpioCharts.tsx`, `classes/ClassGradebookModal.tsx`, `ai/{RubricBuilderModal,AiRubricPanel}.tsx`
  - `exam/{RichContent,OmrSheetPreview,ExamAnalyticsView,QuestionPreviewModal,QuestionCard,HighlightableContent,HighlightToolbar,IeltsSplitLayout,FocusQuestionLayout,ExamBottomNavigator,AudioRoomContext,ListeningAudioPlayer}.tsx`
  - `editor/{DslCodeEditor,MathFormulaModal,PdfReferencePane,PersonalBankModal}.tsx`, `assignments/AssignmentForm.tsx`, `student/StudentHomeDashboard.tsx`, `tools/{CasioFrame,FloatingCasioWidget,CasioCalculator,casioThemes}.tsx`
- **Key pages**: `/`, `/analytics`, `/trash`, `/admin`, `/exams{,/new,/[id]/{edit,actions,settings,published,attempts,print,shuffle}}`, `/exam/[code]{,/take,/result/[attemptId]}`, `/assignments{,/new,/[id]/{edit,submissions}}`, `/assignment/[code]`, `/classes`, `/bank{,/[id]}`, `/courses{,/[id]}`, `/teachers`, `/student/{assigned,feed}`, `/formulas`, `/account?tab=appearance|ai`, `/history`.
- **Key API groups (auth, admin, AI)**: `/api/auth/**`, `/api/search`, `/api/teacher/{overview,analytics}`, `/api/account{,/password,/switch-mode,/preferences,/ai-key}`, `/api/admin/**`, `/api/trash`, `/api/rubrics`, `/api/ai/{status,repair,rubric-extract,grade-rubric}`.
- **Key API groups (LMS & media)**: `/api/exams/**` (incl. `activity`, `export-xlsx`, `audio-play`, `media`), `/api/attempts/[attemptId]`, `/api/assignments/**`, `/api/classes/**` (incl. `gradebook`, `gradebook/export-xlsx`), `/api/banks/**`, `/api/courses/**`, `/api/teacher-groups/**`, `/api/student/**`, `/api/notifications`, `/api/calc-emu/models`, `/api/media/[token]/[filename]`.
- **Docs**: `docs/MASTER_PLAN.md` (7 Phases - 27 Sub-phases), `docs/DEPLOY_OPTIMIZATION.md` (Cloudflare + VPS / Vercel + Turso + R2 blueprint), `.unslop-anything/chart.md`.

## 5. Notable Feature Highlights (Phases 1-7)
- **Phase 1 (Theme & Layout)**: 8 official Azota palettes, Light/Dark/System with zero FOUC, 4 desktop nav modes (`left-rail`, `right-rail`, `left-sidebar`, `top-bar`), synced via `/api/account/preferences`.
- **Phase 2 (Teacher Analytics)**: Recharts dashboard `/analytics`, 6-region `/exams/[id]/attempts` matching Azota `/statistic` (basic KPIs, score distribution, VN bands, per-class frequency table + `Tong`, D-index, A/B/C/D, cognitive mastery, activity log), 4-sheet exam `.xlsx` and 2-sheet class gradebook `.xlsx`.
- **Phase 3 (Exam Room)**: 3 layouts (`classic`, `ielts` split-screen with draggable separator, `focus`), 4-color KaTeX-safe highlighter + sticky notes drawer (draft-persisted), `QuestionCard.tsx` with `>= 36-40px` flag/strikethrough buttons for both MCQ and True/False.
- **Phase 4 (Listening Audio)**: HTTP `206 Partial Content` + `ETag`/`304` + `HEAD` streaming in `/api/media/**`, 30MB SHA-256 deduplicated uploads (`aud_u_<hash>`), DSL `[audio:$id$|max=2]` and `[!transcript:$...$]` (hidden during active exams), server-side anti-F5 `exam_audio_plays` counter, `ListeningAudioPlayer.tsx` (`preload="metadata"`).
- **Phase 5 (BYOK AI Rubric & Vision)**: `question_rubrics`, `ai_grading_drafts`, SQLite `ai_response_cache`, `RubricBuilderModal.tsx` (manual / paste-to-extract / templates), `AiRubricPanel.tsx` for exam essays & homework handwritten photos via Vision (always draft for teacher approval), batch ungraded draft runner.
- **Phase 6 (Trash & Unslop)**: 30-day soft-delete Trash (`/trash`) for `exams`, `assignments`, `classrooms` with auto-purge and orphaned upload cleanup. Unslop detector reduced from `343` to `261` (`focus-removed=0`, `glass-everywhere=0`, `transition-all=0`, `glow-shadow=0`, `heavy-weight=0`, `emoji-icon=0`).
- **Phase 7 (Optimization & Cleanup)**: sliding-window rate limits (`login`, `parse`, `export-xlsx`, `ai/*`), CDN `Cache-Control` headers, `next/dynamic` code splitting (`/exams/[id]/attempts` `428->188 kB`, `/history` `328->173 kB`, `/exams/[id]/edit` `126->117 kB` route JS), streaming assignment files, removed dead files (`lib/utils/cn.ts`, `lib/api/client.ts`).

## 6. Discovered Caveats & Env Notes
- **Gemini model retirement**: Google API rejected `gemini-2.5-flash-lite` for new users; admin account is pinned to `gemini-3.5-flash-lite` (verified live `200`, cached repeat `0 token`).
- **Node `--experimental-strip-types` tests**: modules imported by `apps/web/tests/*.ts` must use relative imports inside `src/lib/`, not `@/` aliases.
- **PowerShell 5.1**: no `&&`/`||` chaining (use `;` and check `$LASTEXITCODE`). Use `python.exe -m pytest` inside `services/parser/.venv`.
- **Casio suite**: `580VNX` (`CY298A`) and `570VN` (`CY860A`) active; `880 PLUS` locked. `color-scheme: normal` kept in `calc-emu/index.html` for Dark Mode.

## 7. Final Verified Status (Phases 1-7 Complete)
- **Parser `pytest`**: **45/45 passed** (`30.14s`).
- **Web `typecheck`**: **0 errors**.
- **Web `npm test`**: **60/60 passed** (18 test files incl. `ui-preferences`, `analytics-and-excel`, `exam-highlights`, `audio-and-range`, `ai-rubric-grading`, `trash-and-unslop`).
- **Web `npm run test:integration`**: **1/1 passed** (`3.65s`).
- **Web `npm run build`**: **0 errors**.
- **Live E2E QA**: real Gemini BYOK `rubric-extract` (`200` -> repeat `cached: true, tokens: 0`), DOCX parse (`200`), audio dedup + `206` + `304`, `.xlsx` (`PK`), student dual-mode `403` guard, Trash soft-delete/restore/purge, and REA Chromium headless (`desktop_light` `17/17`, `mobile_dark` `17/17`, `0 console/page errors`).
- **Disk hygiene**: cleaned `.next/cache/` (~842 MB), `tsconfig.tsbuildinfo`, `__pycache__/`, `.pytest_cache/`, orphaned `data/uploads/*`, and vacuumed `data/epiozota.db`.
