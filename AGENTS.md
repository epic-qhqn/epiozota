# AGENTS.md - Epiozota

## 1. Documentation & Reply Rules
- **AGENTS.md format**: 100% English, strictly <= 200 lines total, strictly <= 500 chars per line.
- **No em-dash or en-dash anywhere**: use plain ASCII hyphen `-` in code, comments, UI text, docs, commits, and replies.
- **User replies**: respond concisely in Vietnamese with clickable `file:///` links using forward slashes.
- **No monetization clutter**: omit `Mua point`, `Nang VIP`, `Vi xu`, and ads from Epiozota UI.
- **No scraping**: never write console/F12 scraping scripts against third-party Azota accounts.
- **Gemini quota conservation**: `GEMINI_API_KEY` stays in `.env` (never print/commit). Auto-pick cheapest model via `model_resolver.py` (`gemini-2.5-flash-lite`), manual per-block trigger only with SHA-256 cache.
- **Honest UX**: never force blind auto-fix on messy/unanswered exam files; show Tier 1 pre-check warnings and let users review in Editor.
- **Always live-verify before handoff**: run typecheck, tests, build, dash hygiene scan, and live API/browser checks.

## 2. Project Overview & Stack
- **Epiozota**: full-featured local clone of **Azota** (`PC + Mobile`, Teacher/Student/Admin).
- Active root: `C:\Users\kishikuun\Documents\epiozota`. Local launcher: `.\start-local.ps1`.
- Environment: Windows PowerShell 5.1, Node v26.15.0, Python 3.15.3. No LibreOffice (`soffice`) installed locally.
- **Backend parser (`services/parser/`, port `8001`)**: FastAPI, PyMuPDF, lxml, `python-docx 1.2.0`, pytest (venv at `services/parser/.venv`).
- **Web app (`apps/web/`, port `3000`)**: Next.js `15.5.31` App Router, React 19, TypeScript, Tailwind CSS (Light/Dark/System + 6 palettes + Christmas mode), SQLite via `node:sqlite` (`data/epiozota.db`, cookie `epiozota_session`), `@tanstack/react-query`, `sonner`, `vaul`, `@radix-ui/react-dialog`, CodeMirror 6, KaTeX, QRCode, `bcryptjs`, `zod`, `mathjs`, `lucide-react`.

## 3. Accounts, Auth Gate, Dual-Mode & Admin
- **Strict Auth Gate (`AuthGate.tsx`)**: unauthenticated visitors see ONLY standalone Login/Register (`AuthModal standalone`); zero dashboard, nav, or exam content renders before `/api/auth/me` confirms a session. Logout dispatches `epiozota:auth-change` to return to Login immediately.
- **Student route guard**: `student` mode sees a clean `"Khu vuc danh cho Giao vien"` panel on teacher-only paths (`/exams`, `/assignments`, `/classes`, `/bank`, `/teachers`, `/admin`); singular `/exam/[code]` and `/assignment/[code]` remain accessible.
- **Single seeded Admin**: `admin@admin.com` / `@dmin09Jan` (overrideable via `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD`). Admin cannot be created via API, banned, deleted, or stripped of teacher privileges.
- **Admin console (`/admin`, `/api/admin/**`)**: 6 tabs for users (edit profile, reset password, force logout, temp/perm ban, toggle `can_teach`, soft-delete), 30-day archive with restore/permanent purge, `teacher_invite_codes`, content moderation (`exams`, `assignments`, `classes`), broadcast notifications & system settings (`allow_registration`, `ai_enabled`, announcement banner), and audit logs.
- **Per-user Gemini BYOK (`/account?tab=ai`, `/api/account/ai-key`)**: each user uploads/pastes their own Gemini API key (AES-256-GCM encrypted in `user_ai_settings`, key file supported `.txt/.env/.json`). `POST /ai/scan-key` validates via Google Gemini without falling back to `.env`, lists permitted models sorted lowest-to-highest, and always defaults to the lowest model (`is_lowest: true`).
- **Dual-Mode**: Teacher/Admin <-> Student via `POST /api/account/switch-mode`. Default invite code `EPI27` seeded only when table is empty.
- **Access control**: `student` receives `403` on teacher write APIs. Auth supports local email/password and Google OAuth 2.0 (Authorization Code + PKCE + `state`).

## 4. Architecture, Fixtures & Key Routes
- `services/parser/app/`: `main.py`, `schemas.py`, `extractors/` (`ooxml_extractor.py`, `omml_to_latex.py`, `pdf_extractor.py`, `xlsx_extractor.py`), `exporters/docx_exporter.py`, `parser/` (`rule_parser.py`, `table_classifier.py`, `dsl_serializer.py`), `ai/` (`model_resolver.py`, `gemini_repair.py`).
- `fixtures/`:
  - `fixtures/de_chuan_azota/{pdf,docx,excel,phieu_to}/`: 17 official Azota reference templates (3 PDFs, 3 DOCXs, 2 XLSXs, 8 OMR PDFs, 1 PNG).
  - `fixtures/de_cua_toi/`: 6 personal `.docx` exam fixtures.
- `apps/web/src/lib/`: `db/sqlite.ts`, `search.ts`, `auth/` (`session.ts`, `oauth.ts`, `inviteCodes.ts`), `ai/userGeminiKey.ts`, `admin/adminService.ts`, `exam/` (`dsl.ts`, `exams.ts`, `duplicateExam.ts`, `grading.ts`, `shuffle.ts`, `resultAnalytics.ts`, `itemAnalysis.ts`), `notifications.ts`, `tools/` (`casioCalc.ts`, `chemBalancer.ts`, `equationSolver.ts`, `formulasData.ts`, `unitConverter.ts`), `api/client.ts`, `utils/cn.ts`, `types/index.ts`.
- `apps/web/src/components/`: `providers/AppProviders.tsx`, `auth/{AuthGate,AuthModal}.tsx`, `account/GeminiKeySettings.tsx`, `layout/{AppShell,BrandLogo,NotificationBell,QuickSearchModal}.tsx`, `assignments/AssignmentForm.tsx`, `student/StudentHomeDashboard.tsx`.
- More components: `editor/{DslCodeEditor,MathFormulaModal,PdfReferencePane,PersonalBankModal}.tsx`, `exam/{RichContent,OmrSheetPreview}.tsx`, `tools/{CasioFrame,FloatingCasioWidget,CasioCalculator,casioThemes}.tsx`.
- **Key pages**: `/` (Teacher/Student home), `/admin`, `/exams{,/new,/[id]/{edit,actions,settings,published,attempts,print,shuffle}}`, `/exam/[code]{,/take,/result/[attemptId]}`, `/assignments{,/new,/[id]/{edit,submissions}}`, `/assignment/[code]`, `/classes`, `/bank{,/[id]}`, `/courses{,/[id]}`, `/teachers`, `/student/{assigned,feed}`, `/formulas`, `/account`, `/history`.
- **Key API groups**: `/api/auth/**`, `/api/search`, `/api/teacher/overview`, `/api/account{,/password,/switch-mode,/ai-key}`, `/api/admin/{invite-codes,users,content,broadcast,settings,audit-logs}`, `/api/ai/{status,repair}`, `/api/exams/**`, `/api/attempts/[attemptId]`, `/api/assignments/**`, `/api/classes/**`, `/api/banks/**`, `/api/courses/**`, `/api/teacher-groups/**`, `/api/student/**`, `/api/notifications`, `/api/calc-emu/models`.

## 5. Casio Online Calculator Suite
- Active real-ROM models on single-thread `CalcWorld/Web-Calc-Emulator` (`apps/web/public/calc-emu/`): `580VNX` (`CY298A`, 256 KB) and `570VN` (`CY860A`, 128 KB). `880 PLUS` is locked (dormant `EY880PLUS/` folder kept for future ROM).
- `CasioFrame.tsx` + `FloatingCasioWidget.tsx` default immediately to `DEFAULT_EMU_MODELS` (`580vnx: CY298A`, `570vn: CY860A`) so they never flash the React fallback.
- `calc-emu/index.html` forces `color-scheme: normal` in `embed=1` to eliminate Chromium's opaque white box in Dark Mode, bridges Web Audio key click sound (`epiozota-calc-sound`), and sends `epiozota-calc-ready` on boot.
- Floating widget is available in both `/exam/[code]/take` and `/assignment/[code]`, scales against both viewport width and height, disables iframe pointer-events while dragging, hides the mobile question pill when open, and keeps iframe mounted via CSS `hidden` when minimized.

## 6. Discovered Bugs, Caveats & Fixes
- **Casio white iframe box & fallback**: fixed `color-scheme: normal` in `calc-emu/index.html`, added `resolveDataRoot()` in `/api/calc-emu/models`, exported `DEFAULT_EMU_MODELS`, added `key={emuModelId-resetNonce}`, and wired `soundEnabled` + `Reset`.
- **Parser `.xlsx` tuple crash**: fixed in `xlsx_extractor.py` (`sec.dsl_text, sec.tables_manifest = serialize_exam_to_dsl(sec)`).
- **PDF & DSL hard cases**: `pdf_extractor.py` handles SymbolMT PUA, vector underline/highlight/fraction bars, 2-column layout, and `find_tables()`. `de_mau_azota Toan THPT.pdf` 50/50, `De mau Tieng Anh THPT Quoc Gia.pdf` 50/50, `De kiem tra Toan 8 TN + TL.pdf` 7/7.
- **NFC Unicode normalization**: applied across `ooxml_extractor.py`, `pdf_extractor.py`, `xlsx_extractor.py`, `rule_parser.py`, and `grading.ts`.
- **File-serving security**: tightened `path.resolve` containment with `+ path.sep`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: sandbox` on `.svg` in `/api/media/**` and `/api/assignments/files/**`.
- **Build bloat**: `.next/cache/` can grow to ~950 MB; safe to delete after `npm run build` (keep `.next/server` and `.next/static` for `next start`).
- **PowerShell 5.1 gotchas**: no `&&`/`||` chaining (use `;` and check `$LASTEXITCODE`). Pipe inline scripts via `@' ... '@ | node -` or `python -`.
- **Azota REA ad overlay**: `azota.vn` injects Shopee modal ads; dismiss or use direct `goto` + `accessibility` capture.

## 7. Final Verified Status (Phase 1-6 Complete)
- **Completed**: Phase 1.0-1.8 + Admin, Phase 2 (Hard Edge Cases), Phase 3 (100% Fixture Coverage + API Integration + E2E), Phase 4 (1:1 Azota PC + Mobile UI/Themes), Phase 5 (Full Regression & 64-viewport Live QA), Casio ROM & Dark-Mode fix, Phase 6 (AuthGate, fixtures reorg, security hardening, bloat cleanup, docs sync, push to `origin/main`).
- **Upload layout blowout (multi-group files)**: fixed `lg:grid-cols-[1fr_...]` across 13 pages to `minmax(0,1fr)` + `min-w-0` and `overflow-x: clip` on `html, body`. In `/exams/new`, replaced single-line `truncate` group list with wrapping chips (max 6 + `+N phan khac`).
- **Phase A-E UX upgrades**: live `Ctrl+K` Command Palette + Quick Actions (`/api/search`), Teacher Home KPI & recent strip (`/api/teacher/overview`), 1-click Exam Duplicate + QR PNG + `?` shortcuts, Exam Room strikethrough elimination/shortcuts/filters, Result breakdown + safe wrong-answer retry, History SVG progress chart & deadlines, Editor auto-draft/`Ctrl+S`/jump-to-issues/AI explain, Item Analysis + next-grade, Class QR/CSV, Bank DSL export, Unit Converter & Pinned Formulas.
- **Tests**: parser `pytest` **45/45 passed**; web `typecheck` **0 errors**; web `npm test` **37/37 passed**; `npm run test:integration` **1/1 passed**; `npm run build` **0 errors**; dash scan **0 hits (175 files)**.
- **Disk hygiene**: cleaned `.next/cache/` (~952 MB), orphaned `data/uploads/*`, `__pycache__/`, `.pytest_cache/`, `tsconfig.tsbuildinfo`, and vacuumed `data/epiozota.db`.
