import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const TAURI_HOST = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    host: TAURI_HOST ?? false,
    port: 5173,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});

