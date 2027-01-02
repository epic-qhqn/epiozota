# AGENTS.md - Epiozota

Project context and rules for agent sessions working in `C:\Users\kishikuun\Documents\epiozota`.

## 1. Overview
- **Epiozota** (renamed from `epizota`): full-featured web clone of **Azota** (`https://docs.azota.vn/docs/huong-dan-su-dung/de-thi/`).
- Core focus: real-world exam file parser (`.docx` / `.pdf` / `.xlsx`) + Azota-style creation, split-view DSL & visual card editor, math/chem formula tooling, configuration, publishing, shuffling, printable OMR sheets, taking, grading, classrooms, analytics, full Student UI, and realistic 4-model Casio/Flexio online calculator suite (`580VNX`, `799VN`, `880 PLUS`, `570VN`).
- Active directory: `C:\Users\kishikuun\Documents\epiozota`.

## 2. Hard Rules & User Preferences
- **NO em-dash or en-dash anywhere**: strictly use `-` in every response, UI text, doc, comment, and code you write.
- **Language**: respond concisely in Vietnamese with clickable `file:///` links using forward slashes.
- **Theme system**: Light, Dark, and System modes are all supported (`rgb(var(--az-...) / <alpha-value>)`), plus 6 accent palettes (recoloring both `--az-rail` and `--az-purple` / `--az-purple-hover`), border/scale/contrast/width controls, and Christmas holiday mode (pine trees, snowbank, sparkles, falling snow). Minimalist geometric `E` logo & favicon at `apps/web/src/app/icon.svg`.
- **Role-based accounts**: two roles - `teacher` (full features, requires invite code `TEACHER_INVITE_CODE` defaulting to `EPI27` on registration) and `student` (Azota Student UI clone, blocked with `403` from `POST /api/exams`). Supports local email/password and Google OAuth 2.0 (Authorization Code + PKCE + `state` CSRF).
- **No monetization clutter**: no `Mua point`, `Nang VIP`, `Vi xu`, or ads.
- **Gemini quota conservation**: `GEMINI_API_KEY` is in `.env` (gitignored - never print or commit it). Dynamically discover models via `model_resolver.py` and pick the lowest/cheapest usable model (`gemini-2.5-flash-lite`). Never auto-call Gemini during Tier 1 parsing; only trigger manually per question block with SHA-256 caching.
- **No scraping**: do not write console/F12 scraping scripts against third-party Azota accounts.
- **Honest UX**: do not force 100% blind auto-fix on messy/unanswered files; run Tier 1 parsing, show pre-check warnings/guidance, and let users verify/fix in the Editor before publishing.
- **Always live-verify before handoff**: test parser, typecheck, unit tests, production build, and live endpoints before reporting done.

## 3. Architecture & Directory Structure
- `services/parser/` - Python FastAPI parser (`127.0.0.1:8001/health`) with venv at `services/parser/.venv`:
  - `app/__init__.py`, `app/main.py`, `app/schemas.py`
  - `app/extractors/` - `omml_to_latex.py`, `ooxml_extractor.py`, `pdf_extractor.py`, `xlsx_extractor.py`
  - `app/parser/` - `table_classifier.py`, `dsl_serializer.py`, `rule_parser.py`
  - `app/ai/` - `model_resolver.py`, `gemini_repair.py`
  - `tests/test_fixtures.py`
- `apps/web/` - Next.js 15 App Router, TS, Tailwind (Light/Dark/System + custom palettes), CodeMirror 6, KaTeX, QRCode, `bcryptjs`, `zod`, `lucide-react` (`localhost:3000`):
  - `src/app/` - pages and API routes (`/`, `/exams`, `/exams/new`, `/exams/[id]/{edit,actions,settings,published,attempts,print,shuffle}`, `/exam/[code]{,/take,/result/[attemptId]}`, `/student/{assigned,feed}`, `/formulas`, `/classes`, `/account`, `/history`, `/assignments`, `/bank`, `/courses`, `/teachers`, `/icon.svg`, `/api/**`)
  - `src/components/layout/` - `AppShell.tsx`, `BrandLogo.tsx`, `QuickSearchModal.tsx`
  - `src/components/auth/` - `AuthModal.tsx`
  - `src/components/student/` - `StudentHomeDashboard.tsx`
  - `src/components/tools/` - `CasioCalculator.tsx`, `CasioFrame.tsx`, `RealFaceplateCalculator.tsx`, `FloatingCasioWidget.tsx`, `casioThemes.ts`, `casio.css`
  - `src/components/editor/` - `DslCodeEditor.tsx`, `MathFormulaModal.tsx`, `PersonalBankModal.tsx`
  - `src/components/exam/` - `RichContent.tsx`, `OmrSheetPreview.tsx`
  - `src/lib/db/` - `sqlite.ts` (SQLite via Node built-in `node:sqlite` at `data/epiozota.db`, cookie `epiozota_session`)
  - `src/lib/auth/` - `session.ts`, `oauth.ts`
  - `src/lib/exam/` - `dsl.ts`, `exams.ts`, `grading.ts`, `shuffle.ts`
  - `src/lib/tools/` - `chemBalancer.ts`, `casioCalc.ts`, `equationSolver.ts`, `formulasData.ts`
  - `src/lib/types/` - `index.ts`
  - `tests/` - `oauth.test.ts`, `chemBalancer.test.ts`, `casioCalc.test.ts`
- `data/uploads/` - local uploaded media assets (gitignored).
- `fixtures/` - real `.docx`, `.pdf`, `.xlsx` sample exams (including `Phiếu tô Azota/` and `de_mau_azota/`).
- Root startup script: `.\start-local.ps1`
- Environment: Windows PowerShell 5.1 (no `&&`/`||`), Node v26.15.0, Python 3.15.3. Note: no LibreOffice (`soffice`) installed locally.

## 4. Current Verified Status (2027-01-02)
- **Repository reorganized** into scalable domain subpackages (`services/parser/app/{extractors,parser,ai}` and `apps/web/src/{components,lib}/<domain>`).
- **Parser pytest suite**: **11/11 passed** (`services/parser/tests/test_fixtures.py`).
- **Web app verification**:
  - `npm run typecheck` (`tsc --noEmit`): **0 errors**
  - `npm test` (`node --test --experimental-strip-types`): **16/16 passed** (`oauth.test.ts`, `chemBalancer.test.ts`, `casioCalc.test.ts`)
  - `npm run build`: **0 errors**, **33/33 static pages**
- **Live E2E verification** (`:8001` and `:3000`):
  - `GET /health` -> `200 OK`
  - All core Teacher + Student + Tools routes (`/`, `/formulas`, `/student/assigned`, `/student/feed`, `/courses`, `/account`, `/exams`, `/classes`, `/api/student/dashboard`) -> `200 OK`
  - Student role checks: `POST /api/auth/register` (`student`) -> `200`, `GET /api/student/dashboard` -> `200`, `GET /api/account` (`role=student`) -> `200`, `POST /api/exams` -> `403`
- **Hygiene scan**: `0` literal em-dash/en-dash hits in `apps/web/src/`, `services/parser/app/`, and `AGENTS.md`.
- **Key implemented features**:
  - Theme customizer (Light/Dark/System, 6 palettes, border/scale/contrast/width, Christmas mode) + minimalist `E` logo/favicon
  - Full Azota **Student UI** cloned via REA:
    - Student Home (`StudentHomeDashboard.tsx`): dynamic greeting, `Hôm nay cần làm`, `Tự học thôi!` (30s modal), `Tiếp tục học`, `IQ Quiz` mini-game (5 riddles), quick exam code join
    - `Được giao` (`/student/assigned`): 5 pill tabs, `Bộ lọc` popover, `Đã lưu trữ`, 4-column table
    - `Khóa học` (`/courses`): 3 pill tabs (`Đang học`, `Đã học xong`, `Tự luyện`), `Đã lưu trữ`
    - `Bảng tin` (`/student/feed`): `Đã ẩn` teacher filter, classroom list, teacher exam feed
    - `Ctrl+K` (`QuickSearchModal.tsx`): 3 underline tabs (`Giáo viên`, `Đề thi`, `Khóa học`), recent searches (`localStorage`), purpose chips, keyboard navigation
    - `Trang cá nhân` (`/account` for students): `Tổng quan` (initials avatar, role badge, copyable ID, 3 stat cards) + `Bảng điểm`
  - **4-Model Casio/Flexio Online Calculator & Formulas Suite** (`/formulas` + floating exam drawer):
    - Models: `580VNX`, `799VN`, `880 PLUS`, `570VN` (removed redundant `880` model; `normalizeModelId` maps `880`/`880btg` -> `880plus`)
    - Hybrid 3-tier engine via `GET /api/calc-emu/models`:
      1. **Real ROM (`CasioFrame.tsx` + `public/calc-emu/`)**: `580VNX` (`CY298A`, 256 KB) and `570VN` (`CY860A`, 128 KB) running on single-thread `CalcWorld/Web-Calc-Emulator` with `?model=<ID>&embed=1`, `postMessage` shell theme bridge, and keyboard shortcuts. `EY880PLUS` slot (`face.svg` + `keylog.json`) is pre-staged for future `EY` ROM drop-in.
      2. **Official Faceplate + `mathjs` 6-Mode LCD (`RealFaceplateCalculator.tsx`)**: `880 PLUS` (with `Bản Bitex ↗` popup since `fx880btgplus.bitexedu.com` sends `X-Frame-Options: DENY` / `frame-ancestors 'none'`) and `799VN` (Flexio Thiên Long faceplate). 6 LCD modes (`Tính toán`, `Phương trình`, `Bảng f(x)`, `Thống kê`, `Hệ cơ số`, `Giải tích` with numerical derivative, Simpson integral, Newton-Raphson `SOLVE`).
      3. **CSS fallback (`CasioCalculator.tsx`)** if local ROM/faceplate assets are absent.
    - Calculator ROMs (`apps/web/public/calc-emu/data/`) and extracted faceplates (`apps/web/public/calc-faces/`) are checked into the repo so other devs can run all 4 models out of the box. Root `/data/` (SQLite DB + uploads), `.env`, and installer archives (`*.msi`, `*.rar`, `*.zip`) remain gitignored.
    - Side-by-side mode (`+ Thêm máy bên cạnh`) and draggable/minimizable `FloatingCasioWidget` in `/exam/[code]/take` (CSS `hidden` on minimize preserves live iframe state).
  - **Full Azota Exam Taking & Review Flow** (`/exam/[code]{,/take,/result/[attemptId]}`):
    - Pre-exam card (`rounded-2xl max-w-[480px]`, QR modal, Light/Dark mode)
    - Take-exam room: `localStorage` auto-draft (`epiozota-draft-<code>`), Sticky Group Banner (`Nhóm I/II/...`, `Xem`/`Thu gọn`, `↑`), Azota MCQ + True/False round orange buttons (`#EA8C16`), per-question `Flag`, 4-state progress sidebar, Azota-style Submit Confirmation Modal (live timer + clickable unanswered question chips)
    - Result Summary (`Bài làm của bạn đã được gửi đi`, score, `Thí sinh`, `Thời gian làm bài`, `Số câu đúng`) + Answer Review (`Tất cả`/`Đúng`/`Sai`/`Chưa làm`, Sticky Group Banner, `Đáp án đúng: X | A B C D` box, True/False per-item comparison, Short Answer/Essay review, explanation box)
  - **UI/UX Consistency & Cleanup**:
    - Shared `BrandLogo.tsx` minimalist geometric `E` mark used across `AppShell.tsx` and `/exams/[id]/edit` (replaced old `A` logo)
    - Removed leftover snow/star dots outside `festiveMode` in `AppShell.tsx` and gated IQ Quiz pine silhouettes behind `festiveMode` in `StudentHomeDashboard.tsx`
    - Theme popover synced for both Light & Dark mode (`w-[310px]`, `Độ rộng nội dung`, `Toàn màn hình`)
    - Replaced hardcoded `bg-[#141b29]` in `/exams/[id]/edit` with `bg-azota-canvasDeep`
  - Teacher features: roles + invite code (`EPI27`), Google OAuth 2.0 PKCE, folders lifecycle, exam editor (`Thẻ | Mã`, `MathFormulaModal`), actions hub, seeded shuffle, printable OMR sheets, attempts analytics + CSV export, classrooms CRUD

## 5. Next Steps
1. **Configure Google Cloud Console OAuth**: set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in `.env` (Authorized JavaScript origin `http://localhost:3000`, callback `http://localhost:3000/api/auth/google/callback`).
2. **Complete `/assignments` CRUD** (create/assign/grade homework tied to `/classes`).
3. **Side-by-side PDF viewer** in the Exam Editor for verifying scanned or complex PDF questions.
4. **Security & maintenance**: upgrade `next` from `15.5.0` when ready, rotate `GEMINI_API_KEY` before any public deployment, and install LibreOffice if server-side `.wmf`/`.emf` -> PNG conversion is needed.

## 6. Reference Artifacts
- `C:\Users\kishikuun\.gemini\antigravity-cli\brain\d204965e-7e53-4ab3-a865-e28b4b9a1624\plan.md`
- `C:\Users\kishikuun\.gemini\antigravity-cli\brain\d204965e-7e53-4ab3-a865-e28b4b9a1624\azota_ux_dsl_upgrade_plan.md`
