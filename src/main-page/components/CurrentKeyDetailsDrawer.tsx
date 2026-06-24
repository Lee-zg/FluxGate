import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Modal from "@mui/material/Modal";
import Paper from "@mui/material/Paper";
import Slide from "@mui/material/Slide";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { CircleAlert, Database, FileKey2, Link2, Server, ShieldCheck, Shuffle, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AppCatalogEntry } from "../../appCatalog";
import { appLabels } from "../../appCatalog";
import { TITLEBAR_HEIGHT } from "../../theme";
import type { CurrentKeyState, ManagedApp, SecretKeyRecord, SwitchResult } from "../../types";
import { DEFAULT_BASE_URL, formatDateTime } from "../utils";

type CurrentKeyDetailsDrawerProps = {
  activeKeyRecord?: SecretKeyRecord;
  currentKey: CurrentKeyState | null;
  lastSwitchResult: SwitchResult | null;
  onClose: () => void;
  open: boolean;
  selectedApp: ManagedApp;
  selectedAppEntry?: AppCatalogEntry;
};

type DetailItemProps = {
  icon: LucideIcon;
  label: string;
  value: string;
};

const BODY_PANEL_TOP = `${TITLEBAR_HEIGHT}px`;

const DetailItem = ({ icon: ItemIcon, label, value }: DetailItemProps) => (
  <Stack direction="row" spacing={1.25} sx={{ alignItems: "flex-start", minWidth: 0 }}>
    <Box
      sx={(currentTheme) => ({
        alignItems: "center",
        border: "1px solid",
        borderColor: alpha(currentTheme.palette.primary.main, 0.28),
        borderRadius: 2,
        color: "primary.main",
        display: "grid",
        flex: "0 0 auto",
        height: 36,
        justifyContent: "center",
        width: 36,
      })}
    >
      <ItemIcon size={18} />
    </Box>
    <Box sx={{ minWidth: 0 }}>
      <Typography color="text.secondary" sx={{ fontSize: 12, fontWeight: 800 }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: 13, fontWeight: 800, overflowWrap: "anywhere" }}>{value}</Typography>
    </Box>
  </Stack>
);

export const CurrentKeyDetailsDrawer = ({
  activeKeyRecord,
  currentKey,
  lastSwitchResult,
  onClose,
  open,
  selectedApp,
  selectedAppEntry,
}: CurrentKeyDetailsDrawerProps) => {
  const appName = selectedAppEntry?.displayName ?? appLabels[selectedApp];
  const activeKeyName = activeKeyRecord?.name ?? "未设置当前密钥";
  const activeMaskedKey = currentKey?.masked_key ?? activeKeyRecord?.masked_key ?? "暂无";
  const activeBaseUrl = currentKey?.base_url ?? activeKeyRecord?.base_url ?? DEFAULT_BASE_URL;
  const targetPath = currentKey?.target_path ?? selectedAppEntry?.configHint ?? "~/.codex/config.toml";

  return (
    <Modal
      aria-describedby="current-key-details-description"
      aria-labelledby="current-key-details-title"
      keepMounted
      onClose={onClose}
      open={open}
      slotProps={{
        backdrop: {
          sx: {
            top: BODY_PANEL_TOP,
          },
        },
      }}
      sx={{
        alignItems: "stretch",
        bottom: 0,
        display: "flex",
        justifyContent: "flex-end",
        top: BODY_PANEL_TOP,
      }}
    >
      <Slide direction="left" in={open} mountOnEnter unmountOnExit>
        <Paper
          elevation={0}
          sx={(currentTheme) => ({
            bgcolor:
              currentTheme.palette.mode === "dark"
                ? alpha(currentTheme.palette.background.default, 0.98)
                : currentTheme.palette.background.default,
            borderLeft: "1px solid",
            borderColor: "divider",
            color: "text.primary",
            display: "grid",
            gridTemplateRows: "auto minmax(0, 1fr)",
            height: "100%",
            maxWidth: "100vw",
            outline: 0,
            overflow: "hidden",
            width: { sm: 460, xs: "100vw" },
          })}
        >
          <Box
            component="header"
            sx={(currentTheme) => ({
              alignItems: "center",
              bgcolor:
                currentTheme.palette.mode === "dark"
                  ? alpha(currentTheme.palette.background.paper, 0.9)
                  : alpha(currentTheme.palette.background.paper, 0.94),
              borderBottom: "1px solid",
              borderColor: "divider",
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) auto",
              minWidth: 0,
              px: 2,
              py: 1.5,
            })}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography id="current-key-details-title" sx={{ fontSize: 19, fontWeight: 900, lineHeight: 1.15 }}>
                当前节点详情
              </Typography>
              <Typography color="text.secondary" id="current-key-details-description" noWrap sx={{ fontSize: 12 }}>
                {appName} / {activeKeyName}
              </Typography>
            </Box>
            <Tooltip title="关闭详情">
              <IconButton
                aria-label="关闭当前节点详情"
                onClick={onClose}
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
          </Box>

          <Stack spacing={1.25} sx={{ minHeight: 0, overflow: "auto", p: 2 }}>
            <Paper
              component="section"
              elevation={0}
              sx={(currentTheme) => ({
                border: "1px solid",
                borderColor: alpha(currentTheme.palette.primary.main, 0.24),
                p: 1.5,
              })}
            >
              <Stack spacing={1.25}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
                  <Box
                    sx={(currentTheme) => ({
                      alignItems: "center",
                      bgcolor: alpha(currentTheme.palette.primary.main, 0.14),
                      border: "1px solid",
                      borderColor: alpha(currentTheme.palette.primary.main, 0.34),
                      borderRadius: 2,
                      color: "primary.main",
                      display: "grid",
                      flex: "0 0 auto",
                      height: 46,
                      justifyContent: "center",
                      width: 46,
                    })}
                  >
                    <Database size={22} />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontSize: 16, fontWeight: 900 }}>{activeKeyName}</Typography>
                    <Typography color="text.secondary" noWrap sx={{ fontSize: 12 }}>
                      {appName}
                    </Typography>
                  </Box>
                </Stack>

                <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
                  <Chip
                    color={currentKey?.installed ? "primary" : "default"}
                    icon={currentKey?.installed ? <ShieldCheck size={15} /> : <CircleAlert size={15} />}
                    label={currentKey?.installed ? "应用已安装" : "应用未检测"}
                    size="small"
                  />
                  <Chip
                    color={currentKey?.config_exists ? "primary" : "default"}
                    icon={<FileKey2 size={15} />}
                    label={currentKey?.config_exists ? "配置存在" : "配置未生成"}
                    size="small"
                    variant="outlined"
                  />
                </Stack>
              </Stack>
            </Paper>

            <Paper component="section" elevation={0} sx={{ border: "1px solid", borderColor: "divider", p: 1.5 }}>
              <Stack spacing={1.5}>
                <Typography sx={{ fontSize: 13, fontWeight: 900 }}>连接配置</Typography>
                <DetailItem icon={FileKey2} label="API Key" value={activeMaskedKey} />
                <DetailItem icon={Link2} label="Base URL" value={activeBaseUrl} />
              </Stack>
            </Paper>

            <Paper component="section" elevation={0} sx={{ border: "1px solid", borderColor: "divider", p: 1.5 }}>
              <Stack spacing={1.5}>
                <Typography sx={{ fontSize: 13, fontWeight: 900 }}>目标配置</Typography>
                <DetailItem icon={Server} label="配置路径" value={targetPath} />
                <Divider />
                <DetailItem icon={Shuffle} label="上次切换" value={formatDateTime(lastSwitchResult?.switched_at)} />
              </Stack>
            </Paper>
          </Stack>
        </Paper>
      </Slide>
    </Modal>
  );
};
