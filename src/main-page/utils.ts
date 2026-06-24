import type { AlertColor } from "@mui/material/Alert";
import type { AppCatalogEntry } from "../appCatalog";
import type { ConnectionTestResult, Project, SecretKeyRecord } from "../types";
import type { KeyDialogMode, KeyFilterState, KeyFormErrors, KeyFormState, OperationNotice } from "./types";

export const DEFAULT_PROJECT_NAME = "default";
export const DEFAULT_BASE_URL = "https://api.openai.com/v1";
export const DEFAULT_KEY_PRIORITY = 100;
export const DEFAULT_KEY_WEIGHT = 1;
export const KEY_TABLE_DEFAULT_ROWS_PER_PAGE = 25;
export const KEY_TABLE_ROWS_PER_PAGE_OPTIONS = [10, 25, 50, 100];
export const FEEDBACK_SUCCESS_AUTO_HIDE_MS = 3200;
export const FEEDBACK_INFO_AUTO_HIDE_MS = 4600;
export const KEY_LIST_DESKTOP_MIN_WIDTH = 860;

const MIN_NUMERIC_VALUE = 1;
const HTTP_URL_PROTOCOLS = new Set(["http:", "https:"]);

export const emptyKeyForm = (): KeyFormState => ({
  apiKey: "",
  baseUrl: DEFAULT_BASE_URL,
  enabled: true,
  name: "",
  priority: DEFAULT_KEY_PRIORITY,
  weight: DEFAULT_KEY_WEIGHT,
});

export const getUniqueProjectNames = (projects: Project[]) =>
  [DEFAULT_PROJECT_NAME, ...projects.map((project) => project.name)].filter(
    (name, index, allNames) => allNames.indexOf(name) === index,
  );

export const getNoticeSeverity = (kind: OperationNotice["kind"]): AlertColor => {
  if (kind === "error") {
    return "error";
  }

  if (kind === "success") {
    return "success";
  }

  return "info";
};

export const formatErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export const formatLatency = (result?: ConnectionTestResult) => {
  if (!result) {
    return "未测试";
  }

  return result.ok ? `${result.latency_ms} ms` : "失败";
};

export const formatDateTime = (value?: string) => {
  if (!value) {
    return "暂无记录";
  }

  const parsedDate = new Date(value);
  return Number.isNaN(parsedDate.getTime()) ? value : parsedDate.toLocaleString();
};

export const validateKeyForm = (form: KeyFormState, mode: KeyDialogMode): KeyFormErrors => {
  const errors: KeyFormErrors = {};
  const normalizedName = form.name.trim();
  const normalizedApiKey = form.apiKey.trim();
  const normalizedBaseUrl = form.baseUrl.trim() || DEFAULT_BASE_URL;

  if (!normalizedName) {
    errors.name = "密钥名称不能为空";
  }

  if (mode === "create" && !normalizedApiKey) {
    errors.apiKey = "API Key 不能为空";
  }

  try {
    const parsedBaseUrl = new URL(normalizedBaseUrl);
    if (!HTTP_URL_PROTOCOLS.has(parsedBaseUrl.protocol)) {
      errors.baseUrl = "Base URL 需要使用 http 或 https";
    }
  } catch {
    errors.baseUrl = "Base URL 格式无效";
  }

  if (!Number.isFinite(form.priority) || form.priority < MIN_NUMERIC_VALUE) {
    errors.priority = "优先级必须大于或等于 1";
  }

  if (!Number.isFinite(form.weight) || form.weight < MIN_NUMERIC_VALUE) {
    errors.weight = "权重必须大于或等于 1";
  }

  return errors;
};

export const hasKeyFormErrors = (errors: KeyFormErrors) => Object.keys(errors).length > 0;

const normalizeSearchText = (value: string) => value.trim().toLocaleLowerCase();

export const filterKeys = (
  keys: SecretKeyRecord[],
  searchText: string,
  filter: KeyFilterState,
  connectionResults: Record<number, ConnectionTestResult>,
) => {
  const normalizedSearchText = normalizeSearchText(searchText);

  return keys.filter((record) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "current" && record.current) ||
      (filter === "enabled" && record.enabled) ||
      (filter === "disabled" && !record.enabled) ||
      (filter === "failed" && connectionResults[record.id]?.ok === false);

    if (!matchesFilter) {
      return false;
    }

    if (!normalizedSearchText) {
      return true;
    }

    return [record.name, record.masked_key, record.base_url, record.project_name]
      .join(" ")
      .toLocaleLowerCase()
      .includes(normalizedSearchText);
  });
};

export const getSwitchDisabledReason = (
  record: SecretKeyRecord,
  appEntry?: Pick<AppCatalogEntry, "implemented">,
) => {
  if (record.current) {
    return "已经是当前密钥";
  }

  if (!record.enabled) {
    return "禁用的密钥不能切换";
  }

  if (!appEntry?.implemented) {
    return "当前应用适配器尚未实现配置写入";
  }

  return null;
};
