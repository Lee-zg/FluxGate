import { createTheme } from "@mui/material/styles";
import type { PaletteMode } from "@mui/material/styles";

const PRIMARY_MAIN = "#22c7b8";
const PRIMARY_DARK = "#0f766e";
const SECONDARY_MAIN = "#8b5cf6";
const WARNING_MAIN = "#f59e0b";
const ERROR_MAIN = "#ef4444";
const SUCCESS_MAIN = "#22c55e";

export const BRAND_GRADIENT = "linear-gradient(135deg, #22c7b8 0%, #4f8cff 52%, #8b5cf6 100%)";
export const TITLEBAR_HEIGHT = 58;
export const APP_SIDEBAR_WIDTH = 252;

export const createAppTheme = (mode: PaletteMode) => {
  const isDark = mode === "dark";

  return createTheme({
    palette: {
      mode,
      primary: {
        main: PRIMARY_MAIN,
        dark: PRIMARY_DARK,
        contrastText: "#051317",
      },
      secondary: {
        main: SECONDARY_MAIN,
      },
      warning: {
        main: WARNING_MAIN,
      },
      error: {
        main: ERROR_MAIN,
      },
      success: {
        main: SUCCESS_MAIN,
      },
      background: {
        default: isDark ? "#071014" : "#eef4f3",
        paper: isDark ? "#101a22" : "#ffffff",
      },
      text: {
        primary: isDark ? "#eef7f6" : "#132025",
        secondary: isDark ? "#93a7b3" : "#60717d",
      },
      divider: isDark ? "rgba(148, 163, 184, 0.16)" : "rgba(15, 23, 42, 0.12)",
    },
    shape: {
      borderRadius: 8,
    },
    typography: {
      fontFamily:
        'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      button: {
        fontWeight: 700,
        textTransform: "none",
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            minWidth: 320,
            minHeight: "100vh",
            backgroundColor: isDark ? "#071014" : "#eef4f3",
            color: isDark ? "#eef7f6" : "#132025",
          },
          "#root": {
            minHeight: "100vh",
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            minHeight: 38,
            borderRadius: 8,
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          size: "small",
          variant: "outlined",
        },
      },
      MuiSelect: {
        defaultProps: {
          size: "small",
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            fontWeight: 700,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 8,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderColor: isDark ? "rgba(148, 163, 184, 0.12)" : "rgba(15, 23, 42, 0.08)",
          },
          head: {
            color: isDark ? "#9db2bd" : "#5c6c78",
            fontSize: 12,
            fontWeight: 800,
            textTransform: "uppercase",
          },
        },
      },
    },
  });
};
