import type { Config } from "tailwindcss";

const themed = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "selector",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // Giá trị sáng/tối nằm trong globals.css (:root và .dark).
        azota: {
          rail: themed("azota-rail"),
          canvas: themed("azota-canvas"),
          card: themed("azota-card"),
          cardHover: themed("azota-card-hover"),
          pill: themed("azota-pill"),
          border: themed("azota-border"),
          borderSubtle: themed("azota-border-subtle"),
          blueSoft: themed("azota-blue-soft"),
          text: themed("azota-text"),
          muted: themed("azota-muted"),
          strong: themed("azota-strong"),
          overlay: themed("azota-overlay"),
          editor: themed("azota-editor"),
          toggle: themed("azota-toggle"),
          // Đổi theo màu chủ đạo
          sidebar: themed("azota-sidebar"),
          blue: themed("accent"),
          blueHover: themed("accent-hover"),
          // Giống nhau ở cả hai chế độ
          orange: "#f97316",
          orangeHover: "#ea580c",
          cream: "#fef3c7",
        },
        // Viền và nền "blue" là màu nhấn, nên cũng theo màu chủ đạo
        blue: { 300: themed("accent-line"), 400: themed("accent-line"), 500: themed("accent") },
      },
      // Các sắc chữ nhạt chỉ đọc được trên nền tối, nên ở chế độ sáng chúng đổi sang sắc đậm.
      textColor: {
        azota: { orange: themed("text-orange") },
        slate: { 100: themed("text-slate-100"), 200: themed("text-slate-200"), 300: themed("text-slate-300"), 400: themed("text-slate-400"), 600: themed("text-slate-600") },
        blue: { 200: themed("text-blue-200"), 300: themed("text-blue-300"), 400: themed("text-blue-400") },
        amber: { 200: themed("text-amber-200"), 300: themed("text-amber-300"), 400: themed("text-amber-400") },
        emerald: { 200: themed("text-emerald-200"), 300: themed("text-emerald-300"), 400: themed("text-emerald-400") },
        rose: { 200: themed("text-rose-200"), 300: themed("text-rose-300"), 400: themed("text-rose-400") },
        purple: { 300: themed("text-purple-300"), 400: themed("text-purple-400") },
        sky: { 400: themed("text-sky-400") },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
