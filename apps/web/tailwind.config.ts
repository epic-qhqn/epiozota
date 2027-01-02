import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        azota: {
          rail: "rgb(var(--az-rail) / <alpha-value>)",
          railActive: "rgb(var(--az-canvas) / <alpha-value>)",
          canvas: "rgb(var(--az-canvas) / <alpha-value>)",
          canvasDeep: "rgb(var(--az-canvas-deep) / <alpha-value>)",
          surfaceSubtle: "rgb(var(--az-surface-subtle) / <alpha-value>)",
          tableHead: "rgb(var(--az-table-head) / <alpha-value>)",
          card: "rgb(var(--az-card) / <alpha-value>)",
          cardHover: "rgb(var(--az-card-hover) / <alpha-value>)",
          pill: "rgb(var(--az-pill) / <alpha-value>)",
          border: "rgb(var(--az-border) / <alpha-value>)",
          borderSubtle: "rgb(var(--az-border-subtle) / <alpha-value>)",
          purple: "rgb(var(--az-purple) / <alpha-value>)",
          purpleHover: "rgb(var(--az-purple-hover) / <alpha-value>)",
          purpleSoft: "rgb(var(--az-purple-soft) / <alpha-value>)",
          orange: "#f97316",
          orangeHover: "#ea580c",
          blue: "#3b82f6",
          blueHover: "#2563eb",
          blueSoft: "rgb(var(--az-blue-soft) / <alpha-value>)",
          cream: "#fef3c7",
          text: "rgb(var(--az-text) / <alpha-value>)",
          muted: "rgb(var(--az-muted) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "var(--az-shadow-card)",
        glowPurple: "0 4px 20px -4px rgb(var(--az-purple) / 0.42)",
      },
    },
  },
  plugins: [],
};

export default config;
