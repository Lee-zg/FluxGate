import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Modal from "@mui/material/Modal";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import type { PaletteMode } from "@mui/material/styles";
import {
  Check,
  CircleAlert,
  Eye,
  EyeOff,
  FolderCog,
  LayoutList,
  Save,
  Settings,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppIcon,
  type AppCatalogSettings,
  type CustomAppSettings,
  appLabels,
  buildManagedAppCatalog,
  builtInAppIds,
  defaultAppCatalogSettings,
  readAppCatalogSettings,
  saveAppCatalogSettings,
} from "./appCatalog";
import { getCurrentKey, getSecuritySettings, listProjects, listSupportedApps, saveSecuritySettings } from "./tauri";
import { TITLEBAR_HEIGHT } from "./theme";
import type { CurrentKeyState, ManagedApp, Project, SecuritySettingsState, SupportedApp } from "./types";

const MAX_ICON_FILE_BYTES = 512 * 1024;
const SETTINGS_DIALOG_MAX_WIDTH = 1100;
const BODY_MODAL_TOP = `${TITLEBAR_HEIGHT}px`;

type SettingsPage = "overview" | "apps" | "security";

type Notice = {
  kind: "success" | "error" | "info";
  text: string;
};

type CustomAppDraft = {
  name: string;
  launch_path: string;
  icon_data_url?: string;
};

type SettingsPanelProps = {
  open: boolean;
  onClose: () => void;
  themeMode: PaletteMode;
};

const settingsPages: Array<{
  id: SettingsPage;
  label: string;
  description: string;
  icon: typeof Settings;
}> = [
  {
    description: "项目、适配器和配置路径",
    icon: LayoutList,
    id: "overview",
    label: "概览",
  },
  {
    description: "内置应用与自定义应用",
    icon: FolderCog,
    id: "apps",
    label: "应用管理",
  },
  {
    description: "本地密钥加密",
    icon: ShieldCheck,
    id: "security",
    label: "安全设置",
  },
];

const settingsPageById = new Map(settingsPages.map((page) => [page.id, page]));

const getNoticeSeverity = (kind: Notice["kind"]) => {
  if (kind === "error") {
    return "error";
  }

  if (kind === "success") {
    return "success";
  }

  return "info";
};

const formatErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const createFallbackSupportedApps = (): SupportedApp[] =>
  builtInAppIds.map((app) => ({
    app,
    config_hint: app === "codex" ? "~/.codex/config.toml" : "预设适配器，后续版本写入配置",
    display_name: appLabels[app],
    implemented: app === "codex",
  }));

const FALLBACK_SUPPORTED_APPS = createFallbackSupportedApps();

const emptyCustomAppDraft = (): CustomAppDraft => ({
  launch_path: "",
  name: "",
});

const readIconFileAsDataUrl = async (file: File): Promise<string> => {
  if (!file.type.startsWith("image/")) {
    throw new Error("图标文件必须是图片格式");
  }

  if (file.size > MAX_ICON_FILE_BYTES) {
    throw new Error("图标文件不能超过 512KB");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("读取图标文件失败"));
    });
    reader.addEventListener("error", () => reject(new Error("读取图标文件失败")));
    reader.readAsDataURL(file);
  });
};

export const SettingsPanel = ({ open, onClose, themeMode }: SettingsPanelProps) => {
  const [selectedPage, setSelectedPage] = useState<SettingsPage>("overview");
  const [notice, setNotice] = useState<Notice>({ kind: "info", text: "正在加载设置" });
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [supportedApps, setSupportedApps] = useState<SupportedApp[]>([]);
  const [currentStates, setCurrentStates] = useState<Partial<Record<ManagedApp, CurrentKeyState>>>({});
  const [catalogSettings, setCatalogSettings] = useState<AppCatalogSettings>(readAppCatalogSettings);
  const [securityState, setSecurityState] = useState<SecuritySettingsState | null>(null);
  const [securityEnabled, setSecurityEnabled] = useState(false);
  const [securityPassword, setSecurityPassword] = useState("");
  const [showSecurityPassword, setShowSecurityPassword] = useState(false);
  const [customAppDraft, setCustomAppDraft] = useState<CustomAppDraft>(emptyCustomAppDraft);
  const [currentStatesLoading, setCurrentStatesLoading] = useState(false);
  const settingsRefreshSequenceRef = useRef(0);

  const appManagementSupportedApps = supportedApps.length > 0 ? supportedApps : FALLBACK_SUPPORTED_APPS;
  const managedApps = useMemo(
    () => buildManagedAppCatalog(appManagementSupportedApps, catalogSettings),
    [appManagementSupportedApps, catalogSettings],
  );
  const selectedSettingsPage = useMemo(
    () => settingsPageById.get(selectedPage) ?? settingsPages[0],
    [selectedPage],
  );
  const hasCurrentStates = Object.keys(currentStates).length > 0;
  const noticeSeverity = getNoticeSeverity(notice.kind);

  const loadCurrentStates = useCallback(
    async (apps: SupportedApp[], refreshSequence = settingsRefreshSequenceRef.current) => {
      setCurrentStatesLoading(true);
      try {
        const fallbackStates = apps.reduce<Partial<Record<ManagedApp, CurrentKeyState>>>(
          (states, item) => ({
            ...states,
            [item.app]: {
              app: item.app,
              config_exists: false,
              installed: false,
              target_path: item.config_hint,
            },
          }),
          {},
        );
        const statePairs = await Promise.all(
          apps
            .filter((item) => item.implemented)
            .map(async (item) => {
              try {
                const state = await getCurrentKey(item.app);
                return [item.app, state] as const;
              } catch {
                return [item.app, undefined] as const;
              }
            }),
        );

        if (refreshSequence !== settingsRefreshSequenceRef.current) {
          return;
        }

        setCurrentStates(
          statePairs.reduce<Partial<Record<ManagedApp, CurrentKeyState>>>(
            (states, [app, state]) => {
              if (state) {
                states[app] = state;
              }
              return states;
            },
            fallbackStates,
          ),
        );
      } finally {
        if (refreshSequence === settingsRefreshSequenceRef.current) {
          setCurrentStatesLoading(false);
        }
      }
    },
    [],
  );

  const refreshSettings = useCallback(async (options?: { loadCurrentStates?: boolean }) => {
    const refreshSequence = settingsRefreshSequenceRef.current + 1;
    settingsRefreshSequenceRef.current = refreshSequence;
    setLoading(true);
    try {
      const [nextProjects, nextApps, nextSecurityState] = await Promise.all([
        listProjects(),
        listSupportedApps(),
        getSecuritySettings(),
      ]);

      if (refreshSequence !== settingsRefreshSequenceRef.current) {
        return;
      }

      setProjects(nextProjects);
      setSupportedApps(nextApps);
      setSecurityState(nextSecurityState);
      setSecurityEnabled(nextSecurityState.encryption_enabled);
      setCatalogSettings(readAppCatalogSettings());
      setNotice({ kind: "success", text: "设置已同步" });
      if (options?.loadCurrentStates) {
        window.setTimeout(() => {
          void loadCurrentStates(nextApps, refreshSequence);
        }, 0);
      }
    } catch (error) {
      if (refreshSequence === settingsRefreshSequenceRef.current) {
        setNotice({ kind: "error", text: formatErrorMessage(error) });
      }
    } finally {
      if (refreshSequence === settingsRefreshSequenceRef.current) {
        setLoading(false);
      }
    }
  }, [loadCurrentStates]);

  useEffect(() => {
    if (!open) {
      return;
    }

    refreshSettings({ loadCurrentStates: false }).catch((error: unknown) => {
      setNotice({ kind: "error", text: formatErrorMessage(error) });
    });
  }, [open, refreshSettings]);

  useEffect(() => {
    if (!open || selectedPage !== "overview" || supportedApps.length === 0 || hasCurrentStates || currentStatesLoading) {
      return undefined;
    }

    const loadTimer = window.setTimeout(() => {
      void loadCurrentStates(supportedApps);
    }, 0);

    return () => window.clearTimeout(loadTimer);
  }, [currentStatesLoading, hasCurrentStates, loadCurrentStates, open, selectedPage, supportedApps]);

  const updateBuiltInSetting = (
    app: ManagedApp,
    patch: Partial<AppCatalogSettings["built_in"][ManagedApp]>,
  ) => {
    setCatalogSettings((currentSettings) => ({
      ...currentSettings,
      built_in: {
        ...currentSettings.built_in,
        [app]: {
          ...currentSettings.built_in[app],
          ...patch,
        },
      },
    }));
  };

  const handleBuiltInIconChange = async (app: ManagedApp, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    try {
      const iconDataUrl = await readIconFileAsDataUrl(file);
      updateBuiltInSetting(app, { icon_data_url: iconDataUrl });
    } catch (error) {
      setNotice({ kind: "error", text: formatErrorMessage(error) });
    }
  };

  const handleCustomIconChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    try {
      const iconDataUrl = await readIconFileAsDataUrl(file);
      setCustomAppDraft((currentDraft) => ({
        ...currentDraft,
        icon_data_url: iconDataUrl,
      }));
    } catch (error) {
      setNotice({ kind: "error", text: formatErrorMessage(error) });
    }
  };

  const handleSaveAppCatalog = () => {
    try {
      const normalizedSettings = saveAppCatalogSettings(catalogSettings);
      setCatalogSettings(normalizedSettings);
      setNotice({ kind: "success", text: "应用列表设置已保存" });
    } catch (error) {
      setNotice({ kind: "error", text: formatErrorMessage(error) });
    }
  };

  const handleAddCustomApp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedName = customAppDraft.name.trim();
    if (!normalizedName) {
      setNotice({ kind: "error", text: "自定义应用名称不能为空" });
      return;
    }

    const nextCustomApp: CustomAppSettings = {
      created_at: new Date().toISOString(),
      icon_data_url: customAppDraft.icon_data_url,
      id: crypto.randomUUID(),
      launch_path: customAppDraft.launch_path.trim(),
      name: normalizedName,
    };

    setCatalogSettings((currentSettings) => ({
      ...currentSettings,
      custom_apps: [...currentSettings.custom_apps, nextCustomApp],
    }));
    setCustomAppDraft(emptyCustomAppDraft());
    setNotice({ kind: "info", text: "自定义应用已加入草稿，保存后生效" });
  };

  const handleRemoveCustomApp = (id: string) => {
    setCatalogSettings((currentSettings) => ({
      ...currentSettings,
      custom_apps: currentSettings.custom_apps.filter((item) => item.id !== id),
    }));
  };

  const handleSaveSecurity = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (securityEnabled && !securityPassword.trim()) {
      setNotice({ kind: "error", text: "开启或解锁加密功能需要输入加密密码" });
      return;
    }

    setLoading(true);
    try {
      const nextState = await saveSecuritySettings({
        encryption_enabled: securityEnabled,
        encryption_password: securityPassword.trim() || undefined,
      });
      setSecurityPassword("");
      setSecurityState(nextState);
      setSecurityEnabled(nextState.encryption_enabled);
      setNotice({ kind: "success", text: "安全设置已保存" });
    } catch (error) {
      setNotice({ kind: "error", text: formatErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  const handleResetCatalogDraft = () => {
    setCatalogSettings(defaultAppCatalogSettings());
    setNotice({ kind: "info", text: "已恢复默认应用列表草稿，保存后生效" });
  };

  const renderOverviewPage = () => (
    <Stack spacing={1.5}>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        <Paper elevation={0} sx={{ border: "1px solid", borderColor: "divider", flex: "1 1 180px", p: 1.5 }}>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>
            项目数量
          </Typography>
          <Typography sx={{ fontSize: 26, fontWeight: 900 }}>{projects.length}</Typography>
        </Paper>
        <Paper elevation={0} sx={{ border: "1px solid", borderColor: "divider", flex: "1 1 180px", p: 1.5 }}>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>
            启用应用
          </Typography>
          <Typography sx={{ fontSize: 26, fontWeight: 900 }}>
            {managedApps.filter((item) => item.enabled).length}
          </Typography>
        </Paper>
        <Paper elevation={0} sx={{ border: "1px solid", borderColor: "divider", flex: "1 1 180px", p: 1.5 }}>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>
            本地加密
          </Typography>
          <Typography sx={{ fontSize: 26, fontWeight: 900 }}>
            {securityState?.encryption_enabled ? "开启" : "关闭"}
          </Typography>
        </Paper>
      </Stack>

      <Paper
        elevation={0}
        sx={{
          border: "1px solid",
          borderColor: "divider",
          display: "grid",
          gridTemplateRows: "auto minmax(0, 1fr)",
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        <Box sx={{ borderBottom: "1px solid", borderColor: "divider", px: 2, py: 1.5 }}>
          <Typography sx={{ fontSize: 17, fontWeight: 900 }}>当前配置路径</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>
            原主界面的配置信息已集中到这里
          </Typography>
        </Box>
        <TableContainer sx={{ maxHeight: 360 }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>应用</TableCell>
                <TableCell>配置路径</TableCell>
                <TableCell>检测状态</TableCell>
                <TableCell>当前 Key</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {managedApps.map((item) => {
                const currentState = currentStates[item.id];
                return (
                  <TableRow hover key={item.id}>
                    <TableCell>
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Box sx={{ color: item.accent, display: "grid" }}>
                          <AppIcon entry={item} size={18} />
                        </Box>
                        <Typography sx={{ fontWeight: 800 }}>{item.displayName}</Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography sx={{ maxWidth: 420, overflowWrap: "anywhere" }} variant="body2">
                        {currentState?.target_path ?? item.configHint}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5 }}>
                        <Chip
                          color={currentState?.installed ? "primary" : "default"}
                          label={currentState?.installed ? "已安装" : "未检测"}
                          size="small"
                        />
                        <Chip
                          color={currentState?.config_exists ? "primary" : "default"}
                          label={currentState?.config_exists ? "配置存在" : "未生成"}
                          size="small"
                          variant="outlined"
                        />
                      </Stack>
                    </TableCell>
                    <TableCell>{currentState?.masked_key ?? "暂无"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Stack>
  );

  const renderAppsPage = () => (
    <Stack spacing={1.5}>
      <Paper elevation={0} sx={{ border: "1px solid", borderColor: "divider", p: 2 }}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
          <Box>
            <Typography sx={{ fontSize: 17, fontWeight: 900 }}>内置应用</Typography>
            <Typography color="text.secondary" sx={{ fontSize: 12 }}>
              管理主界面中显示的系统内置应用
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button onClick={handleResetCatalogDraft} variant="outlined">
              恢复默认
            </Button>
            <Button onClick={handleSaveAppCatalog} startIcon={<Save size={17} />} variant="contained">
              保存应用列表
            </Button>
          </Stack>
        </Stack>
      </Paper>

      <Paper elevation={0} sx={{ border: "1px solid", borderColor: "divider", overflow: "hidden" }}>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>应用</TableCell>
                <TableCell>启用</TableCell>
                <TableCell>启动程序路径</TableCell>
                <TableCell align="right">图标</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {managedApps.map((item) => (
                <TableRow hover key={item.id}>
                  <TableCell>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Box sx={{ color: item.accent, display: "grid" }}>
                        <AppIcon entry={item} size={22} />
                      </Box>
                      <Box>
                        <Typography sx={{ fontWeight: 900 }}>{item.displayName}</Typography>
                        <Typography color="text.secondary" sx={{ fontSize: 12 }}>
                          {item.id}
                        </Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={catalogSettings.built_in[item.id]?.enabled ?? true}
                      onChange={(event) => updateBuiltInSetting(item.id, { enabled: event.target.checked })}
                    />
                  </TableCell>
                  <TableCell>
                    <TextField
                      fullWidth
                      onChange={(event) => updateBuiltInSetting(item.id, { launch_path: event.target.value })}
                      placeholder="可选，例如 C:\\Program Files\\..."
                      value={catalogSettings.built_in[item.id]?.launch_path ?? ""}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                      <Button component="label" size="small" startIcon={<Upload size={15} />} variant="outlined">
                        选择
                        <input
                          hidden
                          accept="image/*"
                          onChange={(event) => handleBuiltInIconChange(item.id, event)}
                          type="file"
                        />
                      </Button>
                      <Button
                        disabled={!catalogSettings.built_in[item.id]?.icon_data_url}
                        onClick={() => updateBuiltInSetting(item.id, { icon_data_url: undefined })}
                        size="small"
                        variant="text"
                      >
                        还原
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Paper elevation={0} sx={{ border: "1px solid", borderColor: "divider", p: 2 }}>
        <Typography sx={{ fontSize: 17, fontWeight: 900 }}>自定义应用</Typography>
        <Typography color="text.secondary" sx={{ fontSize: 12, mb: 1.5 }}>
          自定义应用用于记录图标、名称和启动程序路径
        </Typography>
        <Box component="form" noValidate onSubmit={handleAddCustomApp}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Box
              sx={(currentTheme) => ({
                alignItems: "center",
                border: "1px solid",
                borderColor: alpha(currentTheme.palette.primary.main, 0.28),
                borderRadius: 2,
                color: "primary.main",
                display: "grid",
                height: 40,
                justifyContent: "center",
                overflow: "hidden",
                width: 40,
              })}
            >
              {customAppDraft.icon_data_url ? (
                <img alt="" src={customAppDraft.icon_data_url} style={{ height: 24, objectFit: "contain", width: 24 }} />
              ) : (
                <FolderCog size={20} />
              )}
            </Box>
            <TextField
              label="应用名称"
              onChange={(event) => setCustomAppDraft((draft) => ({ ...draft, name: event.target.value }))}
              sx={{ width: 180 }}
              value={customAppDraft.name}
            />
            <TextField
              label="启动程序路径"
              onChange={(event) => setCustomAppDraft((draft) => ({ ...draft, launch_path: event.target.value }))}
              sx={{ flex: 1 }}
              value={customAppDraft.launch_path}
            />
            <Button component="label" startIcon={<Upload size={17} />} variant="outlined">
              图标
              <input hidden accept="image/*" onChange={handleCustomIconChange} type="file" />
            </Button>
            <Button startIcon={<Check size={17} />} type="submit" variant="contained">
              添加
            </Button>
          </Stack>
        </Box>
        <Divider sx={{ my: 1.5 }} />
        <Stack spacing={0.75}>
          {catalogSettings.custom_apps.length === 0 ? (
            <Typography color="text.secondary" sx={{ fontSize: 13 }}>
              暂无自定义应用
            </Typography>
          ) : (
            catalogSettings.custom_apps.map((item) => (
              <Stack
                direction="row"
                key={item.id}
                sx={{
                  alignItems: "center",
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                  gap: 1,
                  px: 1.25,
                  py: 1,
                }}
              >
                <Box sx={{ display: "grid", height: 28, justifyContent: "center", width: 28 }}>
                  {item.icon_data_url ? (
                    <img alt="" src={item.icon_data_url} style={{ height: 24, objectFit: "contain", width: 24 }} />
                  ) : (
                    <FolderCog size={20} />
                  )}
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontWeight: 800 }}>
                    {item.name}
                  </Typography>
                  <Typography color="text.secondary" noWrap sx={{ fontSize: 12 }}>
                    {item.launch_path || "未设置启动路径"}
                  </Typography>
                </Box>
                <Button color="error" onClick={() => handleRemoveCustomApp(item.id)} size="small" variant="text">
                  移除
                </Button>
              </Stack>
            ))
          )}
        </Stack>
      </Paper>
    </Stack>
  );

  const renderSecurityPage = () => (
    <Paper elevation={0} sx={{ border: "1px solid", borderColor: "divider", p: 2 }}>
      <Stack spacing={2}>
        <Box>
          <Typography sx={{ fontSize: 17, fontWeight: 900 }}>安全设置</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>
            管理 API Key 本地存储加密
          </Typography>
        </Box>
        <Alert severity="info" variant="outlined">
          该加密功能仅用于加密本地存储的 API 密钥数据，不用于其他用途。
        </Alert>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Chip
            color={securityState?.encryption_enabled ? "primary" : "default"}
            label={securityState?.encryption_enabled ? "加密已开启" : "加密已关闭"}
            variant={securityState?.encryption_enabled ? "filled" : "outlined"}
          />
          <Chip
            color={securityState?.unlocked ? "primary" : "warning"}
            label={securityState?.unlocked ? "会话已解锁" : "等待解锁"}
            variant="outlined"
          />
          <Chip
            label={securityState?.password_configured ? "本次会话已设置密码" : "本次会话未设置密码"}
            variant="outlined"
          />
        </Stack>
        <Box component="form" noValidate onSubmit={handleSaveSecurity}>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Switch checked={securityEnabled} onChange={(event) => setSecurityEnabled(event.target.checked)} />
              <Box>
                <Typography sx={{ fontWeight: 900 }}>启用本地 API Key 加密</Typography>
                <Typography color="text.secondary" sx={{ fontSize: 12 }}>
                  关闭后，后续保存和切换会使用本地默认存储保护策略
                </Typography>
              </Box>
            </Stack>
            <TextField
              autoComplete="new-password"
              disabled={!securityEnabled}
              label="加密密码"
              onChange={(event) => setSecurityPassword(event.target.value)}
              placeholder="至少 8 个字符"
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title={showSecurityPassword ? "隐藏密码" : "显示密码"}>
                        <IconButton
                          aria-label={showSecurityPassword ? "隐藏密码" : "显示密码"}
                          edge="end"
                          onClick={() => setShowSecurityPassword((value) => !value)}
                        >
                          {showSecurityPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                },
              }}
              type={showSecurityPassword ? "text" : "password"}
              value={securityPassword}
            />
            <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
              <Button
                disabled={loading}
                startIcon={loading ? <CircularProgress color="inherit" size={16} /> : <Save size={17} />}
                type="submit"
                variant="contained"
              >
                保存安全设置
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Stack>
    </Paper>
  );

  const renderCurrentPage = () => {
    if (selectedPage === "apps") {
      return renderAppsPage();
    }

    if (selectedPage === "security") {
      return renderSecurityPage();
    }

    return renderOverviewPage();
  };

  return (
    <Modal
      aria-describedby="settings-panel-description"
      aria-labelledby="settings-panel-title"
      keepMounted
      onClose={onClose}
      open={open}
      slotProps={{
        backdrop: {
          sx: {
            top: BODY_MODAL_TOP,
          },
        },
      }}
      sx={{
        bottom: 0,
        display: "grid",
        p: { md: 2, xs: 1 },
        placeItems: "center",
        top: BODY_MODAL_TOP,
      }}
    >
      <Paper
        elevation={0}
        sx={(currentTheme) => ({
          bgcolor:
            themeMode === "dark"
              ? alpha(currentTheme.palette.background.default, 0.98)
              : currentTheme.palette.background.default,
          border: "1px solid",
          borderColor: "divider",
          color: "text.primary",
          display: "grid",
          gridTemplateRows: "auto minmax(0, 1fr)",
          height: {
            md: `calc(100vh - ${TITLEBAR_HEIGHT}px - 32px)`,
            xs: `calc(100vh - ${TITLEBAR_HEIGHT}px - 16px)`,
          },
          maxHeight: "100%",
          maxWidth: {
            md: `min(${SETTINGS_DIALOG_MAX_WIDTH}px, calc(100vw - 32px))`,
            xs: "calc(100vw - 16px)",
          },
          outline: 0,
          overflow: "hidden",
          width: "100%",
        })}
      >
      <Box
        component="header"
        sx={(currentTheme) => ({
          alignItems: "center",
          bgcolor:
            themeMode === "dark"
              ? alpha(currentTheme.palette.background.paper, 0.9)
              : alpha(currentTheme.palette.background.paper, 0.86),
          borderBottom: "1px solid",
          borderColor: "divider",
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) auto",
          minWidth: 0,
          px: 2,
          py: 1.35,
        })}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" id="settings-panel-title" sx={{ fontSize: 19, fontWeight: 900, lineHeight: 1.15 }}>
            FluxGate 设置
          </Typography>
          <Typography color="text.secondary" id="settings-panel-description" noWrap sx={{ fontSize: 12 }}>
            应用、配置路径与本地安全策略
          </Typography>
        </Box>
        <Tooltip title="关闭设置">
          <IconButton
            aria-label="关闭设置面板"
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

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "220px minmax(0, 1fr)" },
          minHeight: 0,
        }}
      >
        <Box
          component="aside"
          sx={(currentTheme) => ({
            bgcolor:
              themeMode === "dark"
                ? alpha(currentTheme.palette.background.paper, 0.68)
                : alpha(currentTheme.palette.background.paper, 0.78),
            borderRight: { xs: 0, md: "1px solid" },
            borderBottom: { xs: "1px solid", md: 0 },
            borderColor: "divider",
            display: "grid",
            gridTemplateRows: { xs: "auto", md: "auto minmax(0, 1fr)" },
            minHeight: 0,
            p: 1.5,
          })}
        >
          <Box sx={{ px: 0.75, py: 1 }}>
            <Typography color="text.secondary" sx={{ fontSize: 12, fontWeight: 900 }}>
              设置分类
            </Typography>
          </Box>
          <Stack direction={{ xs: "row", md: "column" }} spacing={0.75} sx={{ overflow: "auto" }}>
            {settingsPages.map((item) => {
              const selected = item.id === selectedPage;
              const PageIcon = item.icon;
              return (
                <ButtonBase
                  key={item.id}
                  onClick={() => setSelectedPage(item.id)}
                  sx={(currentTheme) => ({
                    alignItems: "center",
                    border: "1px solid",
                    borderColor: selected ? alpha(currentTheme.palette.primary.main, 0.38) : "transparent",
                    borderRadius: 2,
                    display: "grid",
                    flex: { xs: "0 0 172px", md: "initial" },
                    gap: 1,
                    gridTemplateColumns: "36px minmax(0, 1fr)",
                    justifyContent: "start",
                    minHeight: 58,
                    px: 1,
                    textAlign: "left",
                    width: "100%",
                    bgcolor: selected ? alpha(currentTheme.palette.primary.main, 0.12) : "transparent",
                    "&:hover": {
                      bgcolor: alpha(currentTheme.palette.primary.main, 0.08),
                    },
                  })}
                >
                  <Box sx={{ color: selected ? "primary.main" : "text.secondary", display: "grid" }}>
                    <PageIcon size={18} />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography noWrap sx={{ fontWeight: 900 }}>
                      {item.label}
                    </Typography>
                    <Typography color="text.secondary" noWrap sx={{ fontSize: 12 }}>
                      {item.description}
                    </Typography>
                  </Box>
                </ButtonBase>
              );
            })}
          </Stack>
        </Box>

        <Box
          component="main"
          sx={{
            display: "grid",
            gridTemplateRows: "auto minmax(0, 1fr)",
            minHeight: 0,
            minWidth: 0,
            overflow: "hidden",
            p: 2,
          }}
        >
          <Stack spacing={1} sx={{ mb: 1.5 }}>
            <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
              <Box>
                <Typography sx={{ fontSize: 22, fontWeight: 900 }}>
                  {selectedSettingsPage.label}
                </Typography>
                <Typography color="text.secondary" sx={{ fontSize: 12 }}>
                  {selectedSettingsPage.description}
                </Typography>
              </Box>
              <Button
                disabled={loading}
                onClick={() => refreshSettings({ loadCurrentStates: selectedPage === "overview" })}
                startIcon={
                  loading || currentStatesLoading ? (
                    <CircularProgress color="inherit" size={16} />
                  ) : (
                    <Settings size={17} />
                  )
                }
                variant="outlined"
              >
                同步
              </Button>
            </Stack>
            <Alert
              icon={notice.kind === "error" ? <CircleAlert size={18} /> : <ShieldCheck size={18} />}
              severity={noticeSeverity}
              variant="outlined"
            >
              {notice.text}
            </Alert>
          </Stack>

          <Box sx={{ minHeight: 0, overflow: "auto", pr: 0.5 }}>{renderCurrentPage()}</Box>
        </Box>
      </Box>
      </Paper>
    </Modal>
  );
};
