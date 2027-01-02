# AGENTS.md - Epiozota

## 1. Documentation & Reply Rules
- **AGENTS.md format**: 100% English, strictly <= 200 lines total, strictly <= 500 chars per line.
- **No em-dash or en-dash anywhere**: use plain ASCII hyphen `-` in code, comments, UI text, docs, and replies.
- **User replies**: respond concisely in Vietnamese with clickable `file:///` links using forward slashes.
- **No monetization clutter**: omit `Mua point`, `Nang VIP`, `Vi xu`, and ads from Epiozota UI.
- **No scraping**: never write console/F12 scraping scripts against third-party Azota accounts.
- **Gemini quota conservation**: `GEMINI_API_KEY` stays in `.env` (never print/commit). Auto-pick cheapest model via `model_resolver.py` (`gemini-2.5-flash-lite`), manual per-block trigger only with SHA-256 cache.
- **Honest UX**: never force blind auto-fix on messy/unanswered exam files; show Tier 1 pre-check warnings and let users review in Editor.
- **Always live-verify before handoff**: run typecheck, tests, build, dash hygiene scan, and live API/SSR checks.

## 2. Project Overview & Stack
- **Epiozota**: full-featured local clone of **Azota** (`https://docs.azota.vn/docs/huong-dan-su-dung/de-thi/`).
- Active root: `C:\Users\kishikuun\Documents\epiozota`. Local launcher: `.\start-local.ps1`.
- Environment: Windows PowerShell 5.1, Node v26.15.0, Python 3.15.3. No LibreOffice (`soffice`) installed locally.
- **Backend parser (`services/parser/`, port `8001`)**: FastAPI, PyMuPDF, lxml, `python-docx 1.2.0`, pytest (venv at `services/parser/.venv`).
- **Web app (`apps/web/`, port `3000`)**: Next.js `15.5.31` App Router, React 19, TypeScript, Tailwind CSS (Light/Dark/System + 6 palettes + Christmas mode), SQLite via `node:sqlite` (`data/epiozota.db`, cookie `epiozota_session`), `@tanstack/react-query`, `sonner`, `vaul`, `@radix-ui/react-dialog`, `clsx`, `tailwind-merge`, CodeMirror 6, KaTeX, QRCode, `bcryptjs`, `zod`, `mathjs`, `lucide-react`.

## 3. Accounts, Dual-Mode & Admin System
- **Single seeded Admin**: `admin@admin.com` / `@dmin09Jan` (overrideable via `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD`). No API can create another admin. Admin cannot be banned, deleted, or stripped of teacher privileges.
- **Admin console (`/admin`, `/api/admin/**`)**: create/toggle/delete `teacher_invite_codes` with usage limits (`max_uses=0` unlimited) and optional expiry; inspect which teachers used each code; ban temporarily (`duration_hours`), ban permanently, unban (revoking sessions), toggle `can_teach`, delete non-admin accounts.
- **Dual-Mode (one account)**: Teacher/Admin <-> Student switching via `POST /api/account/switch-mode` (`Vào màn học sinh` / `Vào màn giáo viên`, `Bỏ quyền giáo viên`). Default invite code `EPI27` is seeded into `teacher_invite_codes` only when the table is empty.
- **Access control**: `student` mode receives `403` on teacher write APIs (`exams`, `assignments`, `classes`, `banks`, `courses`, `teacher-groups`). Auth supports local email/password and Google OAuth 2.0 (Authorization Code + PKCE + `state`).

## 4. Architecture & Key Routes
- `services/parser/app/`: `main.py`, `schemas.py`, `extractors/` (`ooxml_extractor.py`, `omml_to_latex.py`, `pdf_extractor.py`, `xlsx_extractor.py`), `parser/` (`rule_parser.py`, `table_classifier.py`, `dsl_serializer.py`), `ai/` (`model_resolver.py`, `gemini_repair.py`). Tests: `tests/test_fixtures.py`.
- `apps/web/src/lib/`: `db/sqlite.ts`, `auth/` (`session.ts`, `oauth.ts`, `inviteCodes.ts`), `exam/` (`dsl.ts`, `exams.ts`, `grading.ts`, `shuffle.ts`), `tools/` (`casioCalc.ts`, `chemBalancer.ts`, `equationSolver.ts`, `formulasData.ts`), `api/client.ts`, `utils/cn.ts`, `types/index.ts`.
- `apps/web/src/components/`: `providers/AppProviders.tsx`, `layout/` (`AppShell.tsx`, `BrandLogo.tsx`, `QuickSearchModal.tsx`), `auth/AuthModal.tsx`, `assignments/AssignmentForm.tsx`, `student/StudentHomeDashboard.tsx`, `editor/` (`DslCodeEditor.tsx`, `MathFormulaModal.tsx`, `PersonalBankModal.tsx`), `exam/` (`RichContent.tsx`, `OmrSheetPreview.tsx`), `tools/` (`CasioCalculator.tsx`, `CasioFrame.tsx`, `FloatingCasioWidget.tsx`, `casioThemes.ts`, `casio.css`).
- **Key pages**: `/` (Teacher/Student home), `/admin`, `/exams{,/new,/[id]/{edit,actions,settings,published,attempts,print,shuffle}}`, `/exam/[code]{,/take,/result/[attemptId]}`, `/assignments{,/new,/[id]/{edit,submissions}}`, `/assignment/[code]`, `/classes`, `/bank{,/[id]}`, `/courses{,/[id]}`, `/teachers`, `/student/{assigned,feed}`, `/formulas`, `/account`, `/history`.
- **Key API groups**: `/api/auth/**`, `/api/account{,/password,/switch-mode}`, `/api/admin/{invite-codes,users}`, `/api/exams/**`, `/api/attempts/[attemptId]`, `/api/assignments/**`, `/api/classes{,/[id]/students,/join}`, `/api/banks{,/[id],/[id]/questions,/[id]/generate}`, `/api/courses{,/[id],/[id]/sections,/[id]/lessons,/[id]/progress}`, `/api/teacher-groups{,/join,/[id]/items}`, `/api/student/{dashboard,archives,hidden-teachers}`, `/api/calc-emu/models`.

## 5. Casio Online Calculator Suite
- Active real-ROM models on single-thread `CalcWorld/Web-Calc-Emulator` (`apps/web/public/calc-emu/`): `580VNX` (`CY298A`, 256 KB) and `570VN` (`CY860A`, 128 KB).
- `799VN` was removed completely (`RealFaceplateCalculator.tsx` and `public/calc-faces/` deleted).
- `880 PLUS` is locked (disabled pill with lock icon); `public/calc-emu/data/EY880PLUS/` is kept dormant for future ROM drop-in.
- Floating widget in `/exam/[code]/take` keeps iframe mounted via CSS `hidden` when minimized.

## 6. Discovered Bugs, Caveats & Fixes
- **Azota Shopee interstitial ad overlay during REA**: `azota.vn` injects a Shopee modal (`https://s.shopee.vn/...` with close `X`) on almost every navigation, intercepting pointer events and causing REA `click` timeouts. Fix: prefer direct `goto` (`wait_until: "load"`) + `capture: { at_end: ["accessibility"] }` or passive `inspect_web_page`; dismiss ad modal before any click.
- **REA CDP `connect` screenshot bug**: putting `"screenshot"` inside `capture.after_each_step`/`at_end` on CDP `connect` fails. Fix: omit it from `capture` and call `capture_web_screenshot` immediately after.
- **PowerShell 5.1 shell gotchas**: no `&&`/`||` chaining (use `;` and check `$LASTEXITCODE`). Inline `node -e "..."` loses double quotes; pipe via `@' ... '@ | node -`. Use `python.exe -m pip` in parser venv if `pip.exe` exits 1 silently.
- **Stale `next start` server**: after `npm run build`, kill old `next start` process and restart so new routes do not return `404`.
- **Next.js 15 `useSearchParams()` build error**: client pages calling `useSearchParams()` must wrap the inner component in `<Suspense>` (applied in `/exam/[code]/result/[attemptId]` and `/bank/[id]`).
- **OOXML parser fixes (`services/parser`)**: fixed inline option abbreviation guard (`A.\tB.` split in `ÔN TẬP TIN` Q1/Q43) and segment slicing boundary for trailing images; deduplicated adjacent identical VML `image_id` runs (Q5).
- **PDF parser gaps (pending Phase 2)**: `de_mau_azota Toan THPT.pdf` parses 50 questions with 47/50 answers and fragmented math blocks; `Đề mẫu Tiếng Anh THPT Quốc Gia.pdf` parses 50 questions with 0/50 answers. Add PDF fixtures to `pytest` in Phase 2.
- **DSL cognitive level header caveat**: `parseDslToGroups` requires exact `Câu`/`Bài`/`Question` + space before `[NB|TH|VD|VDC]`; verify inline `[TH]` extraction when importing bulk DSL in `/bank` during Phase 2.
- **Theme contrast caveat**: older teacher pages still contain hardcoded `text-white` (mitigated by CSS overrides in `globals.css`); newer pages use semantic tokens (`text-azota-text`, `bg-azota-card`, `border-azota-border`). Replace remaining `text-white` during UI polish.

## 7. Current Verified Status (2027-01-02)
- **Completed**: Phase 1.0 (REA audit), 1.1 (Dual-Mode), 1.2 (Essay grading & attempt delete/violation log), 1.3 (Assignments module + file uploads), 1.4 (Classrooms `join_code`, `user_id` linking, `exam_classrooms`, persistent archives & hidden teachers), 1.5 (Question Bank & Matrix Exam Generator), 1.6 (Courses LMS with progress `%` + Teacher Groups), and Admin system (`/admin`, invite code limits, temp/perm ban).
- **Modern foundation**: `next@15.5.31`, `@tanstack/react-query`, `sonner`, `vaul`, `@radix-ui/react-dialog`, `clsx`, `tailwind-merge`, `AppProviders.tsx`, `python-docx 1.2.0`.
- **Checks**: parser `pytest` 11/11 passed; web `typecheck` 0 errors; web `npm test` 17/17 passed; `em`/`en`-dash scan 0 hits.

## 8. Roadmap & Next Steps
1. **Phase 1.7**: Side-by-side PDF viewer in `/exams/[id]/edit` + `.docx` export for shuffled papers (`python-docx`).
2. **Phase 1.8**: Enforce 100% `ExamOnlineConfig` flags (`lab_mode`, `max_attempts` for guests, `math_fx`/`rich_text` keyboards, `hide_leaderboard`) + real notification bell.
3. **Phase 2 (Hard Test Cases)**: fix PDF extractor on `de_mau_azota/*.pdf`, DSL round-trip tests, `grading.ts` edge cases (TF != 4 items, decimal commas, shuffled seeds), security boundaries (`close_at`, `max_attempts`, `hide_answer_for_wrong`).
4. **Phase 3 (High Coverage)**: full `pytest` coverage of all `fixtures/`, web API integration tests on temp SQLite, Desktop (`1440x900`) + Mobile (`390x844`) E2E matrix.
5. **Phase 4 (UI/UX 1:1 Azota PC + Mobile)**: responsive mobile header/bottom nav/drawer (`vaul`), bottom-sheet theme picker, mobile editor/exam-taking/table views, remove remaining hardcoded `text-white`.
6. **Phase 5-6 (Final QA & Release)**: regression pass, security audit, rotate `GEMINI_API_KEY`, configure Google OAuth `.env`, clean uploads/docs.
