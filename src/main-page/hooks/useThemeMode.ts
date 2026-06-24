import type { PaletteMode } from "@mui/material/styles";
import { useEffect, useState } from "react";

const LEGACY_THEME_STORAGE_KEY = "fluxgate.themeMode";
const THEME_STORAGE_KEY = `${LEGACY_THEME_STORAGE_KEY}:v1`;

const getInitialThemeMode = (): PaletteMode => {
  if (typeof window === "undefined") {
    return "dark";
  }

  try {
    const storedThemeMode =
      window.localStorage.getItem(THEME_STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    return storedThemeMode === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
};

export const useThemeMode = () => {
  const [themeMode, setThemeMode] = useState<PaletteMode>(getInitialThemeMode);

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
      window.localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
    } catch {
      // 主题偏好只影响体验，不阻断主流程。
    }
  }, [themeMode]);

  const toggleThemeMode = () => {
    setThemeMode((currentMode) => (currentMode === "dark" ? "light" : "dark"));
  };

  return {
    setThemeMode,
    themeMode,
    toggleThemeMode,
  };
};
