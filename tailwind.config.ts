import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#18212f",
        field: "#f7f8fb",
        line: "#d8dee8",
        action: "#0f766e",
        caution: "#b7791f",
      },
      boxShadow: {
        panel: "0 12px 30px rgba(24, 33, 47, 0.08)",
      },
    },
  },
  plugins: [],
} satisfies Config;

