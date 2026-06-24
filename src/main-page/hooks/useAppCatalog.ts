import { useEffect, useMemo, useState } from "react";
import {
  APP_CATALOG_CHANGED_EVENT,
  APP_CATALOG_STORAGE_KEY,
  appLabels,
  buildManagedAppCatalog,
  invalidateAppCatalogStorageCache,
  readAppCatalogSettings,
} from "../../appCatalog";
import type { ManagedApp, SupportedApp } from "../../types";

const FALLBACK_SUPPORTED_APPS: SupportedApp[] = [
  {
    app: "codex",
    config_hint: "~/.codex/config.toml",
    display_name: appLabels.codex,
    implemented: true,
  },
];

export const useAppCatalog = (supportedApps: SupportedApp[], selectedApp: ManagedApp) => {
  const [catalogRevision, setCatalogRevision] = useState(0);
  const catalogSettings = useMemo(() => readAppCatalogSettings(), [catalogRevision]);
  const backendApps = supportedApps.length > 0 ? supportedApps : FALLBACK_SUPPORTED_APPS;

  const appCatalog = useMemo(
    () => buildManagedAppCatalog(backendApps, catalogSettings),
    [backendApps, catalogSettings],
  );
  const appCatalogById = useMemo(() => new Map(appCatalog.map((item) => [item.id, item])), [appCatalog]);
  const visibleApps = useMemo(() => appCatalog.filter((item) => item.enabled), [appCatalog]);
  const visibleAppById = useMemo(() => new Map(visibleApps.map((item) => [item.id, item])), [visibleApps]);
  const selectedAppEntry = useMemo(
    () => visibleAppById.get(selectedApp) ?? appCatalog[0] ?? visibleApps[0],
    [appCatalog, selectedApp, visibleAppById, visibleApps],
  );

  useEffect(() => {
    const refreshCatalog = (event?: StorageEvent | Event) => {
      if (event instanceof StorageEvent && event.key !== APP_CATALOG_STORAGE_KEY) {
        return;
      }

      invalidateAppCatalogStorageCache(event instanceof StorageEvent ? event.key : APP_CATALOG_STORAGE_KEY);
      setCatalogRevision((currentRevision) => currentRevision + 1);
    };

    window.addEventListener("storage", refreshCatalog);
    window.addEventListener(APP_CATALOG_CHANGED_EVENT, refreshCatalog);

    return () => {
      window.removeEventListener("storage", refreshCatalog);
      window.removeEventListener(APP_CATALOG_CHANGED_EVENT, refreshCatalog);
    };
  }, []);

  return {
    appCatalog,
    appCatalogById,
    selectedAppEntry,
    visibleAppById,
    visibleApps,
  };
};
