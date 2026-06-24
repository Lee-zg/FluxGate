import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const TAURI_HOST = process.env.TAURI_DEV_HOST;
const NODE_MODULES_SEGMENT = "node_modules";
const ICON_VENDOR_PACKAGES = ["lucide-react", "simple-icons"];
const MUI_PACKAGE_MARKERS = ["/@mui/", "\\@mui\\", "@mui+"];

const containsPackageName = (id: string, packageNames: string[]) =>
  packageNames.some((packageName) => id.includes(`${NODE_MODULES_SEGMENT}/${packageName}`) || id.includes(`${NODE_MODULES_SEGMENT}\\${packageName}`));

const createManualChunk = (id: string) => {
  if (!id.includes(NODE_MODULES_SEGMENT)) {
    return undefined;
  }

  if (MUI_PACKAGE_MARKERS.some((marker) => id.includes(marker))) {
    return "mui-vendor";
  }

  if (containsPackageName(id, ICON_VENDOR_PACKAGES)) {
    return "icons-vendor";
  }

  return "vendor";
};

export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      output: {
        manualChunks: createManualChunk,
      },
    },
  },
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
