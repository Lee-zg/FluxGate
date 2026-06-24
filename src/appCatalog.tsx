import { Code2, Cpu, Globe2, Server, Terminal } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import claudeIconSvg from "simple-icons/icons/claude.svg?raw";
import claudeCodeIconSvg from "simple-icons/icons/claudecode.svg?raw";
import cursorIconSvg from "simple-icons/icons/cursor.svg?raw";
import type { ManagedApp, SupportedApp } from "./types";

const APP_CATALOG_STORAGE_VERSION = "v1";
const LEGACY_APP_CATALOG_STORAGE_KEY = "fluxgate.appCatalog";

export const APP_CATALOG_STORAGE_KEY = `${LEGACY_APP_CATALOG_STORAGE_KEY}:${APP_CATALOG_STORAGE_VERSION}`;
export const APP_CATALOG_CHANGED_EVENT = "fluxgate:app-catalog-changed";

export type BuiltInAppSettings = {
  enabled: boolean;
  launch_path: string;
  icon_data_url?: string;
};

export type CustomAppSettings = {
  id: string;
  name: string;
  launch_path: string;
  icon_data_url?: string;
  created_at: string;
};

export type AppCatalogSettings = {
  built_in: Record<ManagedApp, BuiltInAppSettings>;
  custom_apps: CustomAppSettings[];
};

export type AppCatalogEntry = {
  id: ManagedApp;
  displayName: string;
  description: string;
  accent: string;
  shortName: string;
  configHint: string;
  implemented: boolean;
  enabled: boolean;
  launchPath: string;
  iconDataUrl?: string;
  simpleIcon?: string;
  fallbackIcon: LucideIcon;
};

export const builtInAppIds: ManagedApp[] = [
  "codex",
  "cursor",
  "vscode",
  "continue",
  "openwebui",
  "claude_code",
  "custom_openai_compatible",
];

export const appLabels: Record<ManagedApp, string> = {
  codex: "Codex",
  cursor: "Cursor",
  vscode: "VS Code",
  continue: "Continue",
  openwebui: "Open WebUI",
  claude_code: "Claude Code",
  custom_openai_compatible: "OpenAI Compatible",
};

const extractIconPath = (svg: string) => svg.match(/<path d="([^"]+)"/)?.[1];

const appVisualMeta: Record<
  ManagedApp,
  {
    accent: string;
    description: string;
    fallbackIcon: LucideIcon;
    shortName: string;
    simpleIcon?: string;
  }
> = {
  codex: {
    accent: "#22c7b8",
    description: "本地 Codex 配置",
    fallbackIcon: Terminal,
    shortName: "CX",
  },
  cursor: {
    accent: "#8b5cf6",
    description: "编辑器代理配置",
    fallbackIcon: Code2,
    shortName: "CR",
    simpleIcon: extractIconPath(cursorIconSvg),
  },
  vscode: {
    accent: "#4f8cff",
    description: "扩展环境配置",
    fallbackIcon: Code2,
    shortName: "VS",
  },
  continue: {
    accent: "#22c55e",
    description: "Continue 配置",
    fallbackIcon: Server,
    shortName: "CN",
  },
  openwebui: {
    accent: "#f59e0b",
    description: "Web UI 网关",
    fallbackIcon: Globe2,
    shortName: "OW",
  },
  claude_code: {
    accent: "#ef4444",
    description: "Claude Code 预设",
    fallbackIcon: Terminal,
    shortName: "CC",
    simpleIcon: extractIconPath(claudeCodeIconSvg) ?? extractIconPath(claudeIconSvg),
  },
  custom_openai_compatible: {
    accent: "#06b6d4",
    description: "自定义兼容端点",
    fallbackIcon: Cpu,
    shortName: "AI",
  },
};

const fallbackSupportedApps: SupportedApp[] = [
  {
    app: "codex",
    config_hint: "~/.codex/config.toml",
    display_name: appLabels.codex,
    implemented: true,
  },
];

const appCatalogStorageCache = new Map<string, string | null>();

const readLocalStorageValue = (key: string): string | null => {
  if (typeof window === "undefined") {
    return null;
  }

  if (!appCatalogStorageCache.has(key)) {
    try {
      appCatalogStorageCache.set(key, window.localStorage.getItem(key));
    } catch {
      appCatalogStorageCache.set(key, null);
    }
  }

  return appCatalogStorageCache.get(key) ?? null;
};

const writeLocalStorageValue = (key: string, value: string) => {
  window.localStorage.setItem(key, value);
  appCatalogStorageCache.set(key, value);
};

const removeLocalStorageValue = (key: string) => {
  window.localStorage.removeItem(key);
  appCatalogStorageCache.set(key, null);
};

export const invalidateAppCatalogStorageCache = (key?: string | null) => {
  if (key) {
    appCatalogStorageCache.delete(key);
    return;
  }

  appCatalogStorageCache.clear();
};

export const defaultAppCatalogSettings = (): AppCatalogSettings => ({
  built_in: builtInAppIds.reduce(
    (settings, app) => ({
      ...settings,
      [app]: {
        enabled: true,
        launch_path: "",
      },
    }),
    {} as Record<ManagedApp, BuiltInAppSettings>,
  ),
  custom_apps: [],
});

const isManagedApp = (value: string): value is ManagedApp =>
  builtInAppIds.includes(value as ManagedApp);

const normalizeCustomApps = (value: unknown): CustomAppSettings[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Partial<CustomAppSettings> => typeof item === "object" && item !== null)
    .map((item) => ({
      created_at: typeof item.created_at === "string" ? item.created_at : new Date().toISOString(),
      icon_data_url: typeof item.icon_data_url === "string" ? item.icon_data_url : undefined,
      id: typeof item.id === "string" && item.id.trim() ? item.id : crypto.randomUUID(),
      launch_path: typeof item.launch_path === "string" ? item.launch_path : "",
      name: typeof item.name === "string" && item.name.trim() ? item.name.trim() : "自定义应用",
    }));
};

const normalizeAppCatalogSettings = (value: unknown): AppCatalogSettings => {
  const defaults = defaultAppCatalogSettings();
  if (typeof value !== "object" || value === null) {
    return defaults;
  }

  const parsed = value as Partial<AppCatalogSettings>;
  const builtIn = { ...defaults.built_in };
  if (typeof parsed.built_in === "object" && parsed.built_in !== null) {
    Object.entries(parsed.built_in).forEach(([app, rawSetting]) => {
      if (!isManagedApp(app) || typeof rawSetting !== "object" || rawSetting === null) {
        return;
      }

      const setting = rawSetting as Partial<BuiltInAppSettings>;
      builtIn[app] = {
        enabled: typeof setting.enabled === "boolean" ? setting.enabled : true,
        icon_data_url: typeof setting.icon_data_url === "string" ? setting.icon_data_url : undefined,
        launch_path: typeof setting.launch_path === "string" ? setting.launch_path : "",
      };
    });
  }

  return {
    built_in: builtIn,
    custom_apps: normalizeCustomApps(parsed.custom_apps),
  };
};

export const readAppCatalogSettings = (): AppCatalogSettings => {
  if (typeof window === "undefined") {
    return defaultAppCatalogSettings();
  }

  try {
    let rawValue = readLocalStorageValue(APP_CATALOG_STORAGE_KEY);
    if (!rawValue) {
      rawValue = readLocalStorageValue(LEGACY_APP_CATALOG_STORAGE_KEY);
      if (rawValue) {
        // 迁移旧 key，后续读取只命中新版本 key，避免 schema 冲突。
        writeLocalStorageValue(APP_CATALOG_STORAGE_KEY, rawValue);
        removeLocalStorageValue(LEGACY_APP_CATALOG_STORAGE_KEY);
      }
    }

    return rawValue
      ? normalizeAppCatalogSettings(JSON.parse(rawValue))
      : defaultAppCatalogSettings();
  } catch {
    return defaultAppCatalogSettings();
  }
};

export const saveAppCatalogSettings = (settings: AppCatalogSettings): AppCatalogSettings => {
  const normalizedSettings = normalizeAppCatalogSettings(settings);
  try {
    writeLocalStorageValue(APP_CATALOG_STORAGE_KEY, JSON.stringify(normalizedSettings));
    window.dispatchEvent(new Event(APP_CATALOG_CHANGED_EVENT));
    return normalizedSettings;
  } catch {
    throw new Error("保存应用列表设置失败，请检查浏览器存储权限或可用空间");
  }
};

export const buildManagedAppCatalog = (
  supportedApps: SupportedApp[],
  settings: AppCatalogSettings,
): AppCatalogEntry[] => {
  const apps = supportedApps.length > 0 ? supportedApps : fallbackSupportedApps;
  return apps.map((supportedApp) => {
    const visual = appVisualMeta[supportedApp.app];
    const appSetting = settings.built_in[supportedApp.app];

    return {
      accent: visual.accent,
      configHint: supportedApp.config_hint,
      description: visual.description,
      displayName: supportedApp.display_name,
      enabled: appSetting?.enabled ?? true,
      fallbackIcon: visual.fallbackIcon,
      iconDataUrl: appSetting?.icon_data_url,
      id: supportedApp.app,
      implemented: supportedApp.implemented,
      launchPath: appSetting?.launch_path ?? "",
      shortName: visual.shortName,
      simpleIcon: visual.simpleIcon,
    };
  });
};

export type AppIconProps = {
  entry: Pick<AppCatalogEntry, "accent" | "fallbackIcon" | "iconDataUrl" | "simpleIcon" | "shortName">;
  size?: number;
};

export const AppIcon = ({ entry, size = 20 }: AppIconProps) => {
  if (entry.iconDataUrl) {
    return (
      <img
        alt=""
        aria-hidden="true"
        src={entry.iconDataUrl}
        style={{ display: "block", height: size, objectFit: "contain", width: size }}
      />
    );
  }

  if (entry.simpleIcon) {
    return (
      <svg aria-hidden="true" focusable="false" height={size} viewBox="0 0 24 24" width={size}>
        <path d={entry.simpleIcon} fill="currentColor" />
      </svg>
    );
  }

  const FallbackIcon = entry.fallbackIcon;
  return <FallbackIcon aria-hidden="true" size={size} />;
};
