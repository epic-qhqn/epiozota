# Epiozota Design Chart

- Product: Epiozota - Vietnamese online exam, assignment, classroom, and analytics workspace (local Azota clone).
- Platforms: Web (Desktop + Mobile responsive: 375px, 768px, 1280px, 1440px).
- Stack: Next.js 15.5.31 App Router, React 19, TypeScript, Tailwind CSS, SQLite (`node:sqlite`), Recharts, KaTeX.
- Top tasks:
  1. Teachers upload/edit exams (Word/PDF/Excel/DSL + Listening Audio), assign to classes, review comprehensive analytics & export Excel (`.xlsx`), and grade essays/homework with optional BYOK Gemini rubric checklists.
  2. Students take exams (`classic`, `ielts`, `focus` modes) with highlighting, strikethrough elimination, listening audio with play limits, and Casio calculator.
- Brand & Theme Decisions:
  - Supports Light, Dark, and System modes plus **8 official Azota palettes** (`Muc xanh`, `Bien dem`, `Rung thong`, `Ho thu`, `Ruou vang`, `Man chin`, `Ca phe`, `Than chi`).
  - 4 configurable desktop navigation modes (`left-rail`, `right-rail`, `left-sidebar`, `top-bar`).
  - Plain ASCII hyphens `-` only (no em-dash or en-dash).
  - No monetization clutter (`Mua point`, `Nang VIP`, `Vi xu`, ads).
- Accepted Exceptions:
  - `components/tools/casioThemes.ts` gradients model physical Casio calculator hardware colors.
  - `app/layout.tsx` uses `Inter` / `Be Vietnam Pro` Vietnamese-ready font pairing via `next/font`.
