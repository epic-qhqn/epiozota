import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // Exact Azota dark-mode palette sampled from uploaded screenshots (no light mode!)
        azota: {
          rail: "#182030",
          canvas: "#1d2638",
          card: "#263147",
          cardHover: "#2c3952",
          pill: "#2d3a54",
          border: "#34425e",
          borderSubtle: "#2d3a53",
          orange: "#f97316",
          orangeHover: "#ea580c",
          blue: "#2563eb",
          blueHover: "#1d4ed8",
          blueSoft: "#1e3a6e",
          cream: "#fef3c7",
          text: "#e5eaf3",
          muted: "#94a3b8",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
