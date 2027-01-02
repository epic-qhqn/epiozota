# Epiozota

Clone Azota với đầy đủ giao diện Sáng / Tối / Hệ thống, 6 bảng màu chủ đạo, chế độ lễ hội Giáng sinh, phân quyền Giáo viên / Học sinh (kèm mã mời giáo viên và Google OAuth 2.0 PKCE), và bộ bóc tách đề thi `.docx` / `.pdf` / `.xlsx`.

## Cấu trúc thư mục
- `services/parser/`: Python FastAPI (`lxml`, `PyMuPDF`, `httpx`, `pytest`)
  - `app/main.py`, `app/schemas.py`
  - `app/extractors/`: `omml_to_latex.py`, `ooxml_extractor.py`, `pdf_extractor.py`, `xlsx_extractor.py`
  - `app/parser/`: `table_classifier.py`, `dsl_serializer.py`, `rule_parser.py`
  - `app/ai/`: `model_resolver.py` (tự chọn model thấp/rẻ nhất `gemini-2.5-flash-lite`), `gemini_repair.py` (cache SHA-256, chỉ gọi thủ công)
  - `tests/test_fixtures.py`
- `apps/web/`: Next.js 15 (App Router, TS, Tailwind, CodeMirror 6, KaTeX, QRCode) + SQLite local (`node:sqlite` tại `data/epiozota.db`) + lưu ảnh local (`data/uploads/`)
  - `src/app/`: các trang và API route
  - `src/components/{layout,auth,editor,exam}/`: UI components chia theo domain
  - `src/lib/{db,auth,exam,tools,types}/`: DB, auth/OAuth, DSL/chấm điểm/trộn đề, cân bằng phương trình hóa học BigInt, types
  - `tests/`: unit test TypeScript (`oauth.test.ts`, `chemBalancer.test.ts`)

## Chạy local
1. Cấu hình `.env` từ `.env.example` (tùy chọn `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TEACHER_INVITE_CODE=EPI27`).
2. Chạy cả 2 service:
   ```powershell
   .\start-local.ps1
   ```
   - Web: `http://localhost:3000`
   - Parser API: `http://127.0.0.1:8001/health`

## Kiểm thử
```powershell
# Parser (11/11 tests)
cd services\parser
.\.venv\Scripts\python -m pytest -v

# Web app (typecheck, 9/9 unit tests, production build)
cd apps\web
npm run typecheck
npm test
npm run build
```
