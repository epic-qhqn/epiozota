# Epizota

Clone Azota có cả dark mode (mặc định) và light mode, đổi cùng màu chủ đạo, viền, cỡ chữ và trang trí lễ Tết bằng nút bảng màu cuối thanh bên trái, **bất kỳ tài khoản nào cũng tự tạo đề thi được** từ file `.docx` / `.pdf`.

## Kiến trúc
- `services/parser/`: Python FastAPI (`lxml`, `PyMuPDF`, `httpx`, `pytest`) — bóc OOXML giữ đầy đủ bảng biểu (`OPTION_TABLE`, `TF_TABLE`, `STEM_LAYOUT_TABLE`, `DATA_TABLE`), ảnh `w:drawing` & `w:pict` VML, `m:oMath` → LaTeX, OLE MathType/ChemDraw, mốc `HẾT` + bảng đáp án, tô sáng vàng / gạch chân / chữ đỏ.
  - `model_resolver.py` tự quét danh sách model khả dụng từ `GEMINI_API_KEY` và chọn **model thấp/rẻ nhất đủ dùng** (`gemini-2.5-flash-lite`), chỉ gọi khi người dùng bấm *"AI sửa câu này"* trong Editor (có cache SHA-256).
- `apps/web/`: Next.js (App Router, TS, Tailwind, màu sáng/tối khai báo trong `src/app/globals.css`, KaTeX, QRCode) + SQLite local (`node:sqlite` tại `data/epizota.db`) + lưu ảnh local (`data/uploads/`).

## Chạy local
1. Cấu hình `.env` từ `.env.example` (tùy chọn `GEMINI_API_KEY`).
2. Chạy cả 2 service:
   ```powershell
   .\start-local.ps1
   ```
   - Web: `http://localhost:3000`
   - Parser API: `http://127.0.0.1:8001/health`
3. Chạy test bộ 6 đề thật:
   ```powershell
   cd services\parser
   .\.venv\Scripts\python -m pytest -v
   ```
