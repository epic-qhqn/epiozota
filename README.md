# Epiozota

Ban clone local day du chuc nang cua **Azota** cho ca **PC & Mobile** (Light / Dark / System, 6 bang mau chu dao, che do Giang sinh), ho tro **Auth Gate** bat buoc dang nhap, **Dual-Mode** (Giao vien <-> Hoc sinh), **Admin Console**, va bo boc tach/xuat de thi `.docx` / `.pdf` / `.xlsx`.

## Tinh nang chinh
- **Auth Gate & Phan quyen**: Chua dang nhap chi hien man hinh Dang nhap / Dang ky (khong lo giao dien hay du lieu he thong). Ho tro Email/Mat khau va Google OAuth 2.0 (PKCE).
- **Dual-Mode & Admin**: 1 tai khoan chuyen doi linh hoat Giao vien <-> Hoc sinh. Admin duy nhat (`/admin`) quan ly ma moi giao vien (gioi han luot, han dung, lich su su dung), khoa tai khoan tam thoi/vinh vien, xoa tai khoan thuong.
- **De thi & Thi truc tuyen**: Import Word/PDF/Excel (co so sanh PDF goc song song), trinh soan DSL CodeMirror 6 + KaTeX, tron de & xuat `.docx` (`python-docx`), cau hinh phong thi (mat khau, `lab_mode`, `max_attempts`, `hide_leaderboard`, ban phim `math_fx`/`rich_text`), cham tu luan, log vi pham, thong bao thoi gian thuc.
- **Bai tap, Lop hoc, Ngan hang & LMS**: Giao bai nop file (`/assignments`, `/assignment/[code]`), lop hoc co ma tham gia (`/classes`), ngan hang cau hoi & sinh de theo ma tran (`/bank`), khoa hoc co tien do `%` (`/courses`), nhom giao vien (`/teachers`).
- **May tinh Casio ROM that**: Tich hop `Web-Calc-Emulator` voi 2 ROM that **fx-580VN X (`CY298A`)** va **fx-570VN PLUS (`CY860A`)** trong `/formulas`, `/exam/[code]/take`, va `/assignment/[code]` (nen trong suot ca Dark/Light, am phim, reset may, co gian responsive mobile).

## Cau truc thu muc
- `services/parser/`: FastAPI, PyMuPDF, lxml, `python-docx 1.2.0`, pytest (`services/parser/.venv`)
  - `app/extractors/`: `ooxml_extractor.py`, `omml_to_latex.py`, `pdf_extractor.py`, `xlsx_extractor.py`
  - `app/exporters/`: `docx_exporter.py`
  - `app/parser/`: `rule_parser.py`, `table_classifier.py`, `dsl_serializer.py`
  - `app/ai/`: `model_resolver.py`, `gemini_repair.py`
  - `tests/`: `test_fixtures.py`, `test_hard_edge_cases.py`, `test_full_coverage.py`, `test_docx_exporter.py`
- `apps/web/`: Next.js 15.5 App Router, React 19, TypeScript, Tailwind CSS, SQLite (`node:sqlite` tai `data/epiozota.db`), React Query, `sonner`, `vaul`, CodeMirror 6, KaTeX, `mathjs`
  - `src/components/auth/`: `AuthGate.tsx`, `AuthModal.tsx`
  - `src/components/tools/`: `CasioFrame.tsx`, `FloatingCasioWidget.tsx`, `CasioCalculator.tsx`, `casioThemes.ts`
  - `public/calc-emu/`: emulator WASM + ROM `CY298A`, `CY860A` (`EY880PLUS` tam khoa)
  - `tests/`: unit tests + API integration test tren SQLite tam
- `fixtures/`: du lieu kiem thu duoc phan loai ro rang:
  - `fixtures/de_chuan_azota/{pdf,docx,excel,phieu_to}/`: 17 tai lieu mau chuan cua Azota (PDF, DOCX, Excel, phieu to OMR)
  - `fixtures/de_cua_toi/`: 6 file de thi ca nhan (`.docx`)

## Chay local
1. Sao chep `.env.example` thanh `.env` va dien bien tuy chon (`GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TEACHER_INVITE_CODE`).
2. Khoi dong ca 2 service:
   ```powershell
   .\start-local.ps1
   ```
   - Web: `http://localhost:3000`
   - Parser API: `http://127.0.0.1:8001/health`

## Kiem thu
```powershell
# Parser (40/40 pytest)
cd services\parser
.\.venv\Scripts\python.exe -m pytest -v

# Web app (typecheck, 27/27 unit tests, API integration test, production build)
cd apps\web
npm run typecheck
npm test
npm run test:integration
npm run build
```
