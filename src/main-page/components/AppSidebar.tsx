import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import type { PaletteMode } from "@mui/material/styles";
import { Settings } from "lucide-react";
import { AppIcon } from "../../appCatalog";
import type { AppCatalogEntry } from "../../appCatalog";
import type { ManagedApp } from "../../types";

type AppSidebarProps = {
  onOpenSettings: () => void;
  onSelectApp: (app: ManagedApp) => void;
  selectedApp: ManagedApp;
  themeMode: PaletteMode;
  visibleApps: AppCatalogEntry[];
};

export const AppSidebar = ({
  onOpenSettings,
  onSelectApp,
  selectedApp,
  themeMode,
  visibleApps,
}: AppSidebarProps) => (
  <Box
    component="aside"
    sx={(currentTheme) => ({
      bgcolor:
        themeMode === "dark"
          ? alpha(currentTheme.palette.background.paper, 0.68)
          : alpha(currentTheme.palette.background.paper, 0.9),
      borderRight: "1px solid",
      borderColor: "divider",
      display: "grid",
      gridTemplateRows: "auto minmax(0, 1fr) auto",
      height: "100%",
      minHeight: 0,
      overflow: "hidden",
      p: 1.5,
    })}
  >
    <Box sx={{ px: 0.75, py: 1 }}>
      <Typography color="text.secondary" sx={{ fontSize: 12, fontWeight: 900 }}>
        应用上下文
      </Typography>
      <Typography color="text.secondary" sx={{ fontSize: 12, mt: 0.5 }}>
        选择要写入配置的目标应用
      </Typography>
    </Box>

    <Stack spacing={0.75} sx={{ minHeight: 0, overflow: "auto", pr: 0.5 }}>
      {visibleApps.map((item) => {
        const selected = item.id === selectedApp;

        return (
          <ButtonBase
            aria-current={selected ? "page" : undefined}
            aria-pressed={selected}
            key={item.id}
            onClick={() => onSelectApp(item.id)}
            sx={(currentTheme) => ({
              alignItems: "center",
              bgcolor: selected ? alpha(item.accent, themeMode === "dark" ? 0.16 : 0.1) : "transparent",
              border: "1px solid",
              borderColor: selected ? alpha(item.accent, 0.46) : "transparent",
              borderRadius: 2,
              color: selected ? "text.primary" : "text.secondary",
              display: "grid",
              gap: 1.25,
              gridTemplateColumns: "42px minmax(0, 1fr)",
              justifyContent: "start",
              minHeight: 66,
              px: 1.25,
              py: 1,
              textAlign: "left",
              transition: currentTheme.transitions.create(["background-color", "border-color", "color"], {
                duration: currentTheme.transitions.duration.short,
              }),
              width: "100%",
              "&:hover": {
                bgcolor: alpha(item.accent, themeMode === "dark" ? 0.12 : 0.08),
              },
            })}
          >
            <Box
              sx={{
                alignItems: "center",
                bgcolor: alpha(item.accent, 0.16),
                border: "1px solid",
                borderColor: alpha(item.accent, 0.36),
                borderRadius: 2,
                color: item.accent,
                display: "grid",
                height: 42,
                justifyContent: "center",
                width: 42,
              }}
            >
              <AppIcon entry={item} size={20} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: 800 }}>
                  {item.displayName}
                </Typography>
                {!item.implemented ? <Chip label="预设" size="small" variant="outlined" /> : null}
              </Stack>
              <Typography color="text.secondary" noWrap sx={{ fontSize: 12 }}>
                {item.description}
              </Typography>
            </Box>
          </ButtonBase>
        );
      })}
    </Stack>

    <Box sx={{ pt: 1.25 }}>
      <Button fullWidth onClick={onOpenSettings} startIcon={<Settings size={18} />} variant="outlined">
        设置
      </Button>
    </Box>
  </Box>
);
