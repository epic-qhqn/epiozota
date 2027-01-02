# Ke Hoach Tong The Hoan Thien Epiozota (7 Phase - 27 Sub-phase)

> **Muc tieu**: Nang cap Epiozota thanh san pham hoan thien, chuan UX/UI (khong AI slop, dep ca Light Mode lan Dark Mode), day du he thong Phan tich & Thong ke Giao vien vuot troi Azota goc, Phong thi da che do (Co dien / IELTS Split-screen / Focus) co Highlight + Ghi chu + Audio Listening gioi han luot nghe, va tro ly AI BYOK cham tu luan theo Ma tran / Ba-rem.

---

## 1. Tong Hop Ket Qua Khao Sat Thuc Te

### 1.1 Ket qua REA doi chieu truc tiep `azota.vn`
- **Bang mau Azota that**: Co **8 bang mau** (`Muc xanh`, `Bien dem`, `Rung thong`, `Ho thu`, `Ruou vang`, `Man chin`, `Ca phe`, `Than chi`) - Epiozota truoc Phase 1 moi co 6.
- **Thung rac giao vien** (`/vi/admin/trash/0`): Khoi phuc De thi / Bai tap / Lop hoc lo xoa trong 30 ngay.
- **Trang Danh sach da thi** (`/exam-results-list`): Co thanh ben trai gap mo chua tom tat de, Copy link/QR, menu con (`Cai dat`, `Thong ke`, `Nhat ky hoat dong`, `Bang xep hang`, `Xoa`), muc `Giao cho` sua nhanh, bo loc theo lop/trang thai, va nut xuat file.
- **Trang Thong ke de thi** (`/statistic/0/<id>`): Gom **6 vung chuyen sau** + nut `Xuat Excel`:
  1. `Chi so thong ke co ban` (Dang ky thi, Tong luot lam, Chua thi/Dang thi, `< 1` diem, `>= 5` diem).
  2. `Pho diem` (10 moc `<1` .. `<=10`, Diem TB, Moc diem pho bien nhat).
  3. `Bang tan so` chia theo **tung Lop + Thi sinh tu do + dong Tong**, moi moc co `SL` va `%`, cong them `Dang ky`, `Du thi`, `Tren TB (>= 5)`.
  4. `Bang thong ke ty le dung sai` (tab loc theo tung Lop + nut `Xem cau hoi`).
  5. `Danh sach cau hoi hay tra loi sai` (xep hang tu sai nhieu nhat).
  6. `Bang diem` (tab loc theo tung Lop + Tu do, sap xep theo Ho ten / Diem).
- **Nguyen tac**: Bo sach `Mua point`, `Nang VIP`, `Vi xu`, va quang cao Shopee.

### 1.2 Ket qua kiem toan Codebase Epiozota
- **Lich su Git**: Khong co file phan tich nao bi xoa nham trong 13 commit truoc; van de la phan Thong ke giao vien con mong (thieu bang tan so theo lop, thieu thoi gian lam bai du DB da luu `started_at`/`submitted_at`, thieu D-index, phan bo A/B/C/D, Bang diem lop trong `/classes`, xuat `.xlsx`).
- **Loi Light Mode & Bieu do**:
  - 9 loi `bg-azota-rail` lot vao be mat sang (`attempts/page.tsx`, `edit/page.tsx`, `PdfReferencePane.tsx`).
  - ~190 vi tri dung class mau chu toi uu rieng cho Dark Mode (`text-slate-200/300`, `text-purple-300`, `text-emerald-300`, `text-amber-300`, `text-rose-300`).
- **Chat luong UI (`unslop-anything`) & Nut bam**:
  - 319 canh bao tren 137 file (`78 placeholder-label`, `66 clickable-div`, `34 sparkle-icon`, `30 tracked-caps-label`, `29 icon-tile`, `17 status-dot`, `15 focus-removed`, `12 slop-gradient`...).
  - ~110 nut tuong tac nho `28px` (`w-7 h-7` / `h-7`).
- **Rang buoc ky thuat**:
  - `/api/media/[token]/[filename]/route.ts` can nang cap ho tro MIME audio va HTTP `206 Partial Content` (`Accept-Ranges: bytes`).
  - Cache AI chuyen tu RAM Python sang SQLite (`ai_response_cache`) de tiet kiem toi da quota BYOK.

---

## 2. Thu Vien Bo Sung & Thay Doi Database (SQLite)

### 2.1 Thu vien moi (`apps/web/package.json`)
- `recharts`: Bieu do cot, duong, vung, tron, phan tan chuan Light/Dark + tooltip muot.
- `exceljs`: Xuat file `.xlsx` nhieu sheet phia server.

### 2.2 Migration SQLite (`apps/web/src/lib/db/sqlite.ts`)
1. `users`: them cot `ui_preferences_json TEXT`.
2. `exams`, `assignments`, `classrooms`: them cot `deleted_at TEXT`.
3. `exam_audio_plays`: dem luot nghe theo `(exam_id, user_id/guest_token, attempt_seed, audio_id)`.
4. `question_rubrics`: ma tran / ba-rem cham diem tu luan & bai tap.
5. `ai_grading_drafts`: nhap goi y cham AI cho giao vien duyet.
6. `ai_response_cache`: cache SHA-256 ben vung.
7. `exam_activity_logs`: nhat ky hoat dong de thi.

---

## 3. Lo Trinh 7 Phase - 27 Sub-phase

### PHASE 1: He Thong Mau Light/Dark Chuan, 8 Bang Mau Azota & Tuy Bien Giao Dien Ca Nhan
- **1.1**: Design Tokens ngu nghia Light/Dark, `darkMode` selector trong Tailwind, 8 bang mau Azota chuan WCAG AA, `preferences.ts`, CSS cho Rail phai / Mat do / Co chu / `prefers-reduced-motion`.
- **1.2**: Sua sach 9 loi `bg-azota-rail` va ~190 mau chu dark-only tren toan bo trang va modal.
- **1.3**: Luu `users.ui_preferences_json` trong SQLite, API `GET/PATCH /api/account/preferences`, tra kem `/api/auth/me`, inline boot script chong FOUC trong `layout.tsx`.
- **1.4**: Nang cap `AppShell.tsx` ho tro 4 che do thanh dieu huong Desktop (`left-rail`, `right-rail`, `left-sidebar`, `top-bar`), tach `AppearanceControls.tsx`, them tab `Giao dien` trong `/account?tab=appearance`.

### PHASE 2: He Thong Thong Ke & Phan Tich So Lieu Giao Vien Toan Dien *(Trong tam so 1)*
- **2.1**: Cai `recharts` + `exceljs`, xay `EpioCharts.tsx`, `examAnalytics.ts` (Median, SD, P25/P75, xep loai VN, thoi gian lam bai, bang tan so theo lop), nang cap `itemAnalysis.ts` (phan bo A/B/C/D, D-index, NB/TH/VD/VDC).
- **2.2**: Dai tu `/exams/[id]/attempts` voi sidebar trai gap mo chuan Azota + 6 vung thong ke + modal `Xem cau hoi` + tab `Nhat ky hoat dong`.
- **2.3**: Xuat bao cao Excel `.xlsx` 4 sheet (`TongQuan`, `BangDiem`, `BangTanSo`, `PhanTichCauHoi`).
- **2.4**: Bang diem tong hop theo Lop trong `/classes` (ma tran Hoc sinh x De thi/Bai tap + xuat `.xlsx`).
- **2.5**: Dashboard thong ke tong hop Giao vien `/analytics` + nang cap bieu do `/history` sang Recharts.

### PHASE 3: Phong Thi Nang Cap - IELTS Split-Screen, Focus Mode, Highlight Da Mau & Cong Thai Hoc
- **3.1**: Cau hinh `default_exam_layout`, `allow_student_layout_switch`, `enable_highlighter`, `enable_strikethrough` trong `settings`.
- **3.2**: Highlight 4 mau + Ghi chu (sticky note) luu nhap `localStorage` an toan voi KaTeX.
- **3.3**: 3 bo cuc phong thi (`Co dien`, `IELTS Split-screen` co thanh keo + dai so cau duoi day, `Focus`).
- **3.4**: Tach `QuestionCard.tsx`, phong to nut Gach dap an / Danh dau (`>= 36-40px`), gach loai tru cho ca MCQ va Dung/Sai.

### PHASE 4: He Thong Audio / Listening Exam Chuyen Nghiep
- **4.1**: Nang cap `/api/media/[token]/[filename]` ho tro MIME audio va HTTP `206 Partial Content`.
- **4.2**: Upload Audio toi da 30MB (`aud_u_<hex>`), mo rong DSL `[audio:$id$|max=2]` va `[!transcript:$...$]`.
- **4.3**: Cau hinh quy che bai nghe (`audio_max_plays`, `audio_lock_seek`, `audio_lock_pause`, `audio_allow_speed`, `audio_show_transcript_after_submit`).
- **4.4**: Dem luot nghe chong F5 tren Server (`exam_audio_plays`) + `ListeningAudioPlayer.tsx`.

### PHASE 5: AI Ho Tro Cham Bai Tu Luan Theo Ma Tran / Ba-Rem (BYOK Gemini + Vision)
- **5.1**: `geminiClient.ts` doc key tu `userGeminiKey.ts` (khong fallback `.env`), Vision Model Guard, cache SHA-256 trong SQLite.
- **5.2**: Trinh tao Ba-rem 3 duong (thu cong / dan text AI tach / tao nhanh tai man cham).
- **5.3**: AI cham goi y Tu luan De thi (`AiRubricPanel.tsx` + cham goi y hang loat luon cho GV duyet).
- **5.4**: AI cham goi y Bai tap ve nha (bao gom doc anh chup viet tay qua Gemini Vision).

### PHASE 6: Thung Rac 30 Ngay & Tong Ve Sinh Chong AI Slop Toan Bo 30 Trang
- **6.1**: Thung rac Giao vien `/trash` soft-delete 30 ngay cho De thi, Bai tap, Lop hoc.
- **6.2**: Tao `.unslop-anything/chart.md`, don sach 319 canh bao `unslop-anything`.
- **6.3**: Chuan hoa nut bam `>= 36-44px` va responsive 4 moc `375/768/1280/1440`.

### PHASE 7: Toi Uu Server/Luu Luong, Kiem Thu Tu Dong, Live QA & Ban Giao
- **7.0 - Toi uu hieu nang, luu luong (Bandwidth) & chiu tai Server gia re / Cloudflare + Vercel (khong mat tinh nang goc)**:
  - SQLite WAL + concurrency tuning (`PRAGMA journal_mode=WAL`, `busy_timeout=5000`, `synchronous=NORMAL`, `cache_size=-32000`, `temp_store=MEMORY`) + composite indexes cho `exam_attempts`, `assignment_submissions`, `classroom_students`, `notifications`.
  - HTTP Caching (`Cache-Control`, `ETag`, `stale-while-revalidate`), nen response gzip/brotli, Cloudflare-friendly cache headers cho static/media assets.
  - Giam payload API & phan trang (loai bo `dsl_text`/`detail_json` nang khoi list endpoints, phan trang danh sach bai lam/bai nop, React Query cache/dedupe tranh goi lap `/api/auth/me` khi chuyen trang).
  - Dynamic import (`next/dynamic`) cho module nang (`Recharts`, `CodeMirror`, `CasioFrame`), rate-limit cho endpoint ton tai nguyen (`/api/ai/**`, `/api/exams/parse`, `/api/auth/login`, `/api/exams/[id]/export-xlsx`).
  - Tai lieu `docs/DEPLOY_OPTIMIZATION.md` huong dan Cloudflare + VPS gia re (SQLite WAL) va lo trinh adapter Turso/libSQL + Cloudflare R2 neu chay serverless tren Vercel.
- **7.1**: Viet 4 bo test moi (`analytics-and-excel`, `audio-and-range`, `ai-rubric-grading`, `preferences-and-trash`).
- **7.2**: Chay full typecheck/test/integration/build/pytest, Live QA Playwright Light+Dark+Mobile+Desktop, detector + dash hygiene scan, cap nhat `AGENTS.md`.
