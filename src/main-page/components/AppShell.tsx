import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import type { PaletteMode } from "@mui/material/styles";
import { Maximize2, Minus, Moon, Sun, X } from "lucide-react";
import type { ReactNode } from "react";
import type { AppCatalogEntry } from "../../appCatalog";
import { FluxGateLogo } from "../../brand";
import { APP_SIDEBAR_WIDTH, TITLEBAR_HEIGHT } from "../../theme";

type AppShellProps = {
  children: ReactNode;
  onCloseWindow: () => void;
  onMinimizeWindow: () => void;
  onStartDragging: () => void;
  onToggleMaximizeWindow: () => void;
  onToggleThemeMode: () => void;
  prefersReducedMotion: boolean;
  selectedAppEntry?: AppCatalogEntry;
  sidebar: ReactNode;
  themeMode: PaletteMode;
};

export const AppShell = ({
  children,
  onCloseWindow,
  onMinimizeWindow,
  onStartDragging,
  onToggleMaximizeWindow,
  onToggleThemeMode,
  prefersReducedMotion,
  selectedAppEntry,
  sidebar,
  themeMode,
}: AppShellProps) => (
  <Box
    sx={(currentTheme) => ({
      bgcolor: "background.default",
      color: "text.primary",
      display: "grid",
      gridTemplateRows: `${TITLEBAR_HEIGHT}px minmax(0, 1fr)`,
      height: "100vh",
      overflow: "hidden",
      transition: prefersReducedMotion
        ? "none"
        : currentTheme.transitions.create(["background-color", "color"], {
            duration: currentTheme.transitions.duration.shorter,
          }),
    })}
  >
    <Box
      component="header"
      sx={(currentTheme) => ({
        alignItems: "center",
        bgcolor:
          themeMode === "dark"
            ? alpha(currentTheme.palette.background.paper, 0.9)
            : alpha(currentTheme.palette.background.paper, 0.94),
        borderBottom: "1px solid",
        borderColor: "divider",
        display: "grid",
        gridTemplateColumns: {
          md: `${APP_SIDEBAR_WIDTH}px minmax(0, 1fr) auto`,
          xs: "minmax(0, 1fr) auto",
        },
        minWidth: 0,
      })}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", minWidth: 0, px: 2 }}>
        <Box
          sx={{
            borderRadius: 2,
            boxShadow: selectedAppEntry ? `0 0 24px ${alpha(selectedAppEntry.accent, 0.2)}` : "none",
            flex: "0 0 auto",
          }}
        >
          <FluxGateLogo />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h1" sx={{ fontSize: 17, fontWeight: 900, lineHeight: 1.1 }}>
            FluxGate
          </Typography>
          <Typography color="text.secondary" noWrap sx={{ fontSize: 12 }}>
            API Key Manager
          </Typography>
        </Box>
      </Stack>

      <Box
        onDoubleClick={onToggleMaximizeWindow}
        onMouseDown={(event) => {
          if (event.button === 0) {
            onStartDragging();
          }
        }}
        sx={{ alignSelf: "stretch", cursor: "default", display: { md: "block", xs: "none" }, minWidth: 0 }}
      />

      <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", px: 1.25 }}>
        <Tooltip title={themeMode === "dark" ? "切换浅色主题" : "切换深色主题"}>
          <IconButton aria-label="切换主题" onClick={onToggleThemeMode} size="small">
            {themeMode === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </IconButton>
        </Tooltip>
        <Tooltip title="最小化">
          <IconButton aria-label="最小化窗口" onClick={onMinimizeWindow} size="small">
            <Minus size={17} />
          </IconButton>
        </Tooltip>
        <Tooltip title="最大化/还原">
          <IconButton aria-label="最大化或还原窗口" onClick={onToggleMaximizeWindow} size="small">
            <Maximize2 size={16} />
          </IconButton>
        </Tooltip>
        <Tooltip title="关闭">
          <IconButton
            aria-label="关闭窗口"
            onClick={onCloseWindow}
            size="small"
            sx={(currentTheme) => ({
              "&:hover": {
                bgcolor: alpha(currentTheme.palette.error.main, 0.14),
                color: "error.main",
              },
            })}
          >
            <X size={17} />
          </IconButton>
        </Tooltip>
      </Stack>
    </Box>

    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: {
          md: `${APP_SIDEBAR_WIDTH}px minmax(0, 1fr)`,
          xs: "minmax(0, 1fr)",
        },
        minHeight: 0,
      }}
    >
      <Box sx={{ display: { md: "block", xs: "none" }, minHeight: 0 }}>{sidebar}</Box>
      {children}
    </Box>
  </Box>
);
