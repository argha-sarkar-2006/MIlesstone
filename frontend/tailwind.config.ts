import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-card)",
        subtle: "var(--bg-subtle)",
        ink: "var(--text-primary)",
        muted: "var(--text-muted)",
        brand: "var(--blue-600)",
        success: "var(--green-600)",
        warning: "var(--amber-600)",
        danger: "var(--red-600)",
        sidebar: "var(--sidebar-bg)",
      },
      fontFamily: { sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"] },
      boxShadow: {
        card: "var(--shadow-card)",
        popover: "var(--shadow-popover)",
      },
      borderRadius: {
        card: "var(--radius-lg)",
      },
    },
  },
  plugins: [],
};

export default config;
