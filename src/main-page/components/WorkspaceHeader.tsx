import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import FormControl from "@mui/material/FormControl";
import IconButton from "@mui/material/IconButton";
import InputLabel from "@mui/material/InputLabel";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import type { SelectChangeEvent } from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { Database, MoreHorizontal, Plus, Power, RefreshCcw } from "lucide-react";
import { useState } from "react";
import { AppIcon, appLabels } from "../../appCatalog";
import type { AppCatalogEntry } from "../../appCatalog";
import { BRAND_GRADIENT } from "../../theme";
import type { CurrentKeyState, ManagedApp, SecretKeyRecord } from "../../types";

type WorkspaceHeaderProps = {
  activeKeyRecord?: SecretKeyRecord;
  currentKey: CurrentKeyState | null;
  onAddKey: () => void;
  onCreateProject: () => void;
  onOpenCurrentKeyDetails: () => void;
  onOpenSettings: () => void;
  onRefresh: () => void;
  onRestart: () => void;
  onSelectApp: (app: ManagedApp) => void;
  onSelectProject: (project: string) => void;
  projectNames: string[];
  refreshing: boolean;
  selectedApp: ManagedApp;
  selectedAppEntry?: AppCatalogEntry;
  selectedProject: string;
  visibleApps: AppCatalogEntry[];
};

export const WorkspaceHeader = ({
  activeKeyRecord,
  currentKey,
  onAddKey,
  onCreateProject,
  onOpenCurrentKeyDetails,
  onOpenSettings,
  onRefresh,
  onRestart,
  onSelectApp,
  onSelectProject,
  projectNames,
  refreshing,
  selectedApp,
  selectedAppEntry,
  selectedProject,
  visibleApps,
}: WorkspaceHeaderProps) => {
  const [moreAnchorEl, setMoreAnchorEl] = useState<HTMLElement | null>(null);
  const moreMenuOpen = Boolean(moreAnchorEl);
  const currentKeyLabel = activeKeyRecord?.name ?? (currentKey?.masked_key ? "外部配置" : "未设置");

  const closeMoreMenu = () => {
    setMoreAnchorEl(null);
  };

  const runMoreAction = (action: () => void) => {
    closeMoreMenu();
    action();
  };

  return (
    <Paper
      component="section"
      elevation={0}
      sx={(currentTheme) => ({
        bgcolor: alpha(currentTheme.palette.background.paper, currentTheme.palette.mode === "dark" ? 0.84 : 0.96),
        border: "1px solid",
        borderColor: "divider",
        p: { sm: 1.5, xs: 1.25 },
      })}
    >
      <Stack
        direction={{ md: "row", xs: "column" }}
        spacing={1.25}
        sx={{ alignItems: { md: "center", xs: "stretch" }, minWidth: 0 }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", flex: 1, minWidth: 0 }}>
          <Box
            sx={{
              alignItems: "center",
              background: BRAND_GRADIENT,
              borderRadius: 2,
              color: "#ffffff",
              display: "grid",
              flex: "0 0 auto",
              height: 48,
              justifyContent: "center",
              width: 48,
            }}
          >
            {selectedAppEntry ? <AppIcon entry={selectedAppEntry} size={23} /> : null}
          </Box>

          <Box sx={{ minWidth: 0 }}>
            <Typography color="text.secondary" sx={{ fontSize: 12, fontWeight: 800 }}>
              {selectedProject}
            </Typography>
            <Typography component="h2" noWrap sx={{ fontSize: { sm: 22, xs: 19 }, fontWeight: 900, lineHeight: 1.25 }}>
              {selectedAppEntry?.displayName ?? appLabels[selectedApp]} 密钥管理
            </Typography>
          </Box>
        </Stack>

        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1,
            justifyContent: { md: "flex-end", xs: "flex-start" },
          }}
        >
          <FormControl size="small" sx={{ display: { md: "none", xs: "flex" }, minWidth: 168 }}>
            <InputLabel id="app-select-label">应用</InputLabel>
            <Select
              label="应用"
              labelId="app-select-label"
              onChange={(event: SelectChangeEvent<ManagedApp>) => onSelectApp(event.target.value as ManagedApp)}
              value={selectedApp}
            >
              {visibleApps.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {item.displayName}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel id="project-select-label">项目</InputLabel>
            <Select
              label="项目"
              labelId="project-select-label"
              onChange={(event: SelectChangeEvent<string>) => onSelectProject(event.target.value)}
              value={selectedProject}
            >
              {projectNames.map((name) => (
                <MenuItem key={name} value={name}>
                  {name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Divider flexItem orientation="vertical" sx={{ display: { sm: "block", xs: "none" } }} />

          <Tooltip title="查看当前节点详情">
            <Button
              onClick={onOpenCurrentKeyDetails}
              startIcon={<Database size={17} />}
              sx={{ justifyContent: "flex-start", maxWidth: { sm: 190, xs: "100%" }, minWidth: 0 }}
              variant="outlined"
            >
              <Typography component="span" noWrap sx={{ fontSize: 13, fontWeight: 800, minWidth: 0 }}>
                当前: {currentKeyLabel}
              </Typography>
            </Button>
          </Tooltip>

          <Button disabled={refreshing} onClick={onAddKey} startIcon={<Plus size={18} />} variant="contained">
            添加密钥
          </Button>

          <Tooltip title="刷新/同步">
            <span>
              <IconButton aria-label="刷新或同步" disabled={refreshing} onClick={onRefresh}>
                {refreshing ? <CircularProgress color="inherit" size={18} /> : <RefreshCcw size={18} />}
              </IconButton>
            </span>
          </Tooltip>

          <Tooltip title="更多操作">
            <IconButton
              aria-controls={moreMenuOpen ? "workspace-more-menu" : undefined}
              aria-expanded={moreMenuOpen ? "true" : undefined}
              aria-haspopup="true"
              aria-label="更多操作"
              onClick={(event) => setMoreAnchorEl(event.currentTarget)}
            >
              <MoreHorizontal size={19} />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      <Menu anchorEl={moreAnchorEl} id="workspace-more-menu" onClose={closeMoreMenu} open={moreMenuOpen}>
        <MenuItem onClick={() => runMoreAction(onCreateProject)}>新建项目</MenuItem>
        <MenuItem onClick={() => runMoreAction(onOpenSettings)}>打开设置</MenuItem>
        <MenuItem onClick={() => runMoreAction(onRestart)}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Power size={16} />
            <span>重启程序</span>
          </Stack>
        </MenuItem>
      </Menu>
    </Paper>
  );
};
