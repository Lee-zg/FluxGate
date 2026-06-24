import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import type { AppCatalogEntry } from "../../appCatalog";
import { appLabels } from "../../appCatalog";
import {
  addKey,
  closeAppProcesses,
  createProject,
  getAppProcessState,
  getCurrentKey,
  listKeys,
  listProjects,
  listSupportedApps,
  restartApp,
  switchKey,
  testKeyConnection,
  updateKey,
} from "../../tauri";
import type { AppProcessPayload, ConnectionTestResult, ManagedApp, Project, SecretKeyRecord, SupportedApp, SwitchResult } from "../../types";
import type { NotifyOperationInput } from "./useOperationFeedback";
import type { KeyFormState, KeyWorkspaceState, SwitchConfirmationState } from "../types";
import {
  DEFAULT_BASE_URL,
  DEFAULT_PROJECT_NAME,
  KEY_TABLE_DEFAULT_ROWS_PER_PAGE,
  formatErrorMessage,
  getSwitchDisabledReason,
  getUniqueProjectNames,
} from "../utils";

type RefreshDataOptions = {
  includeStaticData?: boolean;
  showSuccess?: boolean;
};

type KeyWorkspaceAction =
  | { type: "refresh_started"; initializing: boolean }
  | {
      type: "refresh_succeeded";
      currentKey: KeyWorkspaceState["currentKey"];
      keys: SecretKeyRecord[];
      projects?: Project[];
      supportedApps?: SupportedApp[];
    }
  | { type: "refresh_failed" }
  | { type: "project_created"; project: Project }
  | { type: "select_project"; project: string }
  | { type: "select_app"; app: ManagedApp }
  | { type: "set_key_table_page"; page: number }
  | { type: "set_key_rows_per_page"; rowsPerPage: number }
  | { type: "test_started"; keyId: number }
  | { type: "test_finished"; keyId: number; result: ConnectionTestResult }
  | { type: "test_settled" }
  | { type: "switch_started"; keyId: number; phase: KeyWorkspaceState["switchPhase"] }
  | { type: "switch_confirmation_opened"; confirmation: SwitchConfirmationState }
  | { type: "switch_confirmation_closing"; closing: boolean }
  | { type: "switch_confirmation_closed" }
  | { type: "switch_finished"; result: SwitchResult }
  | { type: "switch_settled" }
  | { type: "switch_cancelled" };

type UseKeyWorkspaceOptions = {
  notify: (notice: NotifyOperationInput) => void;
  onOpenSettings?: () => void;
};

const emptySwitchConfirmation: SwitchConfirmationState = {
  closing: false,
  open: false,
};

const initialKeyWorkspaceState: KeyWorkspaceState = {
  connectionResults: {},
  currentKey: null,
  initializing: true,
  keyRowsPerPage: KEY_TABLE_DEFAULT_ROWS_PER_PAGE,
  keyTablePage: 0,
  keys: [],
  lastSwitchResult: null,
  projects: [],
  refreshing: false,
  selectedApp: "codex",
  selectedProject: DEFAULT_PROJECT_NAME,
  supportedApps: [],
  switchConfirmation: emptySwitchConfirmation,
  switchPhase: "idle",
  switchingKeyId: null,
  testingKeyId: null,
};

const keyWorkspaceReducer = (
  state: KeyWorkspaceState,
  action: KeyWorkspaceAction,
): KeyWorkspaceState => {
  switch (action.type) {
    case "refresh_started":
      return {
        ...state,
        initializing: action.initializing,
        refreshing: true,
      };
    case "refresh_succeeded":
      return {
        ...state,
        currentKey: action.currentKey,
        initializing: false,
        keys: action.keys,
        projects: action.projects ?? state.projects,
        refreshing: false,
        supportedApps: action.supportedApps ?? state.supportedApps,
      };
    case "refresh_failed":
      return {
        ...state,
        initializing: false,
        refreshing: false,
      };
    case "project_created":
      return {
        ...state,
        keyTablePage: 0,
        lastSwitchResult: null,
        projects: state.projects.some((item) => item.name === action.project.name)
          ? state.projects
          : [...state.projects, action.project],
        selectedProject: action.project.name,
      };
    case "select_project":
      // 切换上下文时清理与旧列表绑定的瞬时结果，避免误展示旧项目的测试状态。
      return {
        ...state,
        connectionResults: {},
        keyTablePage: 0,
        lastSwitchResult: null,
        selectedProject: action.project,
      };
    case "select_app":
      return {
        ...state,
        connectionResults: {},
        keyTablePage: 0,
        lastSwitchResult: null,
        selectedApp: action.app,
      };
    case "set_key_table_page":
      return {
        ...state,
        keyTablePage: action.page,
      };
    case "set_key_rows_per_page":
      return {
        ...state,
        keyRowsPerPage: action.rowsPerPage,
        keyTablePage: 0,
      };
    case "test_started":
      return {
        ...state,
        testingKeyId: action.keyId,
      };
    case "test_finished":
      return {
        ...state,
        connectionResults: {
          ...state.connectionResults,
          [action.keyId]: action.result,
        },
      };
    case "test_settled":
      return {
        ...state,
        testingKeyId: null,
      };
    case "switch_started":
      return {
        ...state,
        switchPhase: action.phase,
        switchingKeyId: action.keyId,
      };
    case "switch_confirmation_opened":
      return {
        ...state,
        switchConfirmation: action.confirmation,
        switchPhase: "awaiting_confirmation",
        switchingKeyId: action.confirmation.record?.id ?? state.switchingKeyId,
      };
    case "switch_confirmation_closing":
      return {
        ...state,
        switchConfirmation: {
          ...state.switchConfirmation,
          closing: action.closing,
        },
        switchPhase: action.closing ? "closing_process" : "awaiting_confirmation",
      };
    case "switch_confirmation_closed":
      return {
        ...state,
        switchConfirmation: emptySwitchConfirmation,
      };
    case "switch_finished":
      return {
        ...state,
        lastSwitchResult: action.result,
      };
    case "switch_settled":
      return {
        ...state,
        switchPhase: "idle",
        switchingKeyId: null,
      };
    case "switch_cancelled":
      return {
        ...state,
        switchConfirmation: emptySwitchConfirmation,
        switchPhase: "idle",
        switchingKeyId: null,
      };
    default:
      return state;
  }
};

const buildAppProcessPayload = (app: ManagedApp, appEntry?: AppCatalogEntry): AppProcessPayload => {
  const launchPath = appEntry?.launchPath.trim();
  return {
    app,
    launch_path: launchPath || undefined,
  };
};

export const useKeyWorkspace = ({ notify, onOpenSettings }: UseKeyWorkspaceOptions) => {
  const [state, dispatch] = useReducer(keyWorkspaceReducer, initialKeyWorkspaceState);
  const initialRefreshRef = useRef(true);
  const refreshSequenceRef = useRef(0);

  const refreshData = useCallback(
    async (project: string, app: ManagedApp, options: RefreshDataOptions = {}) => {
      const includeStaticData = options.includeStaticData ?? false;
      const showSuccess = options.showSuccess ?? false;
      const refreshSequence = refreshSequenceRef.current + 1;
      refreshSequenceRef.current = refreshSequence;

      dispatch({ initializing: initialRefreshRef.current, type: "refresh_started" });
      try {
        const [nextKeys, nextCurrentKey, staticData] = await Promise.all([
          listKeys(project, app),
          getCurrentKey(app),
          includeStaticData
            ? Promise.all([listProjects(), listSupportedApps()])
            : Promise.resolve<[Project[] | null, SupportedApp[] | null]>([null, null]),
        ]);

        if (refreshSequence !== refreshSequenceRef.current) {
          return;
        }

        const [nextProjects, nextApps] = staticData;
        dispatch({
          currentKey: nextCurrentKey,
          keys: nextKeys,
          projects: nextProjects ?? undefined,
          supportedApps: nextApps ?? undefined,
          type: "refresh_succeeded",
        });

        if (showSuccess) {
          notify({
            kind: "success",
            phase: "success",
            source: "refresh",
            text: "本地状态已同步",
          });
        }
      } catch (error) {
        if (refreshSequence === refreshSequenceRef.current) {
          dispatch({ type: "refresh_failed" });
          notify({
            action: {
              label: "重试",
              onClick: () => {
                void refreshData(project, app, { includeStaticData, showSuccess: true });
              },
            },
            kind: "error",
            phase: "error",
            source: "refresh",
            text: formatErrorMessage(error),
          });
        }
      }
    },
    [notify],
  );

  useEffect(() => {
    const includeStaticData = initialRefreshRef.current;
    void refreshData(state.selectedProject, state.selectedApp, {
      includeStaticData,
      showSuccess: false,
    });
    initialRefreshRef.current = false;
  }, [refreshData, state.selectedApp, state.selectedProject]);

  const projectNames = useMemo(() => getUniqueProjectNames(state.projects), [state.projects]);
  const activeKeyRecord = useMemo(() => state.keys.find((record) => record.current), [state.keys]);

  const selectProject = useCallback((project: string) => {
    dispatch({ project, type: "select_project" });
  }, []);

  const selectApp = useCallback((app: ManagedApp) => {
    dispatch({ app, type: "select_app" });
  }, []);

  const setKeyTablePage = useCallback((page: number) => {
    dispatch({ page, type: "set_key_table_page" });
  }, []);

  const setKeyRowsPerPage = useCallback((rowsPerPage: number) => {
    dispatch({ rowsPerPage, type: "set_key_rows_per_page" });
  }, []);

  const refreshCurrent = useCallback(() => {
    void refreshData(state.selectedProject, state.selectedApp, {
      includeStaticData: true,
      showSuccess: true,
    });
  }, [refreshData, state.selectedApp, state.selectedProject]);

  const createProjectByName = useCallback(
    async (name: string) => {
      const normalizedName = name.trim();
      if (!normalizedName) {
        notify({
          kind: "error",
          phase: "error",
          source: "create_project",
          text: "项目名称不能为空",
        });
        return;
      }

      try {
        const project = await createProject(normalizedName);
        dispatch({ project, type: "project_created" });
        notify({
          kind: "success",
          phase: "success",
          source: "create_project",
          text: `已创建项目 ${project.name}`,
        });
      } catch (error) {
        notify({
          kind: "error",
          phase: "error",
          source: "create_project",
          text: formatErrorMessage(error),
        });
        throw error;
      }
    },
    [notify],
  );

  const saveKeyForm = useCallback(
    async (form: KeyFormState, record?: SecretKeyRecord) => {
      const normalizedName = form.name.trim();
      const normalizedBaseUrl = form.baseUrl.trim() || DEFAULT_BASE_URL;

      try {
        if (record) {
          await updateKey({
            app: record.app,
            api_key: form.apiKey.trim() ? form.apiKey.trim() : undefined,
            base_url: normalizedBaseUrl,
            enabled: form.enabled,
            name: normalizedName,
            original_name: record.name,
            priority: form.priority,
            project_name: record.project_name,
            weight: form.weight,
          });
        } else {
          await addKey({
            app: state.selectedApp,
            api_key: form.apiKey.trim(),
            base_url: normalizedBaseUrl,
            enabled: form.enabled,
            name: normalizedName,
            priority: form.priority,
            project_name: state.selectedProject,
            weight: form.weight,
          });
        }

        notify({
          kind: "success",
          phase: "success",
          source: "save_key",
          text: record ? "密钥已更新" : "密钥已添加",
        });
        await refreshData(record?.project_name ?? state.selectedProject, record?.app ?? state.selectedApp);
      } catch (error) {
        notify({
          kind: "error",
          phase: "error",
          source: "save_key",
          text: formatErrorMessage(error),
        });
        throw error;
      }
    },
    [notify, refreshData, state.selectedApp, state.selectedProject],
  );

  const testKey = useCallback(
    async (record: SecretKeyRecord) => {
      dispatch({ keyId: record.id, type: "test_started" });
      try {
        const result = await testKeyConnection({
          app: record.app,
          key_name: record.name,
          project_name: record.project_name,
        });
        dispatch({ keyId: record.id, result, type: "test_finished" });
        notify({
          kind: result.ok ? "success" : "error",
          phase: result.ok ? "success" : "error",
          source: "test_key",
          text: `${record.name}: ${result.message}`,
        });
      } catch (error) {
        notify({
          kind: "error",
          phase: "error",
          source: "test_key",
          text: formatErrorMessage(error),
        });
      } finally {
        dispatch({ type: "test_settled" });
      }
    },
    [notify],
  );

  const executeSwitchKey = useCallback(
    async (record: SecretKeyRecord) => {
      dispatch({ keyId: record.id, phase: "writing_config", type: "switch_started" });
      try {
        const result = await switchKey({
          app: record.app,
          key_name: record.name,
          project_name: record.project_name,
        });
        dispatch({ result, type: "switch_finished" });
        notify({
          kind: "success",
          phase: "success",
          source: "switch_key",
          text: `已切换 ${appLabels[result.app]} / ${result.key_name}`,
        });
        await refreshData(record.project_name, record.app);
      } catch (error) {
        notify({
          action: {
            label: "重试",
            onClick: () => {
              void executeSwitchKey(record);
            },
          },
          kind: "error",
          phase: "error",
          source: "switch_key",
          text: formatErrorMessage(error),
        });
      } finally {
        dispatch({ type: "switch_settled" });
      }
    },
    [notify, refreshData],
  );

  const requestSwitchKey = useCallback(
    async (record: SecretKeyRecord, appEntry?: AppCatalogEntry) => {
      const disabledReason = getSwitchDisabledReason(record, appEntry);
      if (disabledReason) {
        notify({
          action: !appEntry?.implemented && onOpenSettings
            ? {
                label: "打开设置",
                onClick: onOpenSettings,
              }
            : undefined,
          kind: "error",
          phase: "error",
          source: "switch_key",
          text: disabledReason,
        });
        return;
      }

      let shouldSettle = true;
      dispatch({ keyId: record.id, phase: "checking_process", type: "switch_started" });
      notify({
        kind: "info",
        phase: "checking_process",
        source: "switch_key",
        text: "正在检测目标应用进程",
      });

      try {
        const processState = await getAppProcessState(buildAppProcessPayload(record.app, appEntry));
        if (processState.running) {
          shouldSettle = false;
          dispatch({
            confirmation: {
              closing: false,
              open: true,
              processState,
              record,
            },
            type: "switch_confirmation_opened",
          });
          notify({
            action: {
              label: "重新检测",
              onClick: () => {
                void requestSwitchKey(record, appEntry);
              },
            },
            kind: "info",
            phase: "awaiting_confirmation",
            source: "switch_key",
            text: processState.message,
          });
          return;
        }

        shouldSettle = false;
        await executeSwitchKey(record);
      } catch (error) {
        notify({
          action: {
            label: "重试",
            onClick: () => {
              void requestSwitchKey(record, appEntry);
            },
          },
          kind: "error",
          phase: "error",
          source: "switch_key",
          text: formatErrorMessage(error),
        });
      } finally {
        if (shouldSettle) {
          dispatch({ type: "switch_settled" });
        }
      }
    },
    [executeSwitchKey, notify, onOpenSettings],
  );

  const cancelSwitchConfirmation = useCallback(() => {
    dispatch({ type: "switch_cancelled" });
    notify({
      kind: "info",
      phase: "idle",
      source: "switch_key",
      text: "已取消切换",
    });
  }, [notify]);

  const confirmCloseAndSwitch = useCallback(
    async (appEntry?: AppCatalogEntry) => {
      const pendingRecord = state.switchConfirmation.record;
      if (!pendingRecord) {
        dispatch({ type: "switch_confirmation_closed" });
        return;
      }

      dispatch({ closing: true, type: "switch_confirmation_closing" });
      try {
        const processState = await closeAppProcesses(buildAppProcessPayload(pendingRecord.app, appEntry));
        if (processState.running) {
          dispatch({
            confirmation: {
              closing: false,
              open: true,
              processState,
              record: pendingRecord,
            },
            type: "switch_confirmation_opened",
          });
          notify({
            action: {
              label: "重新关闭",
              onClick: () => {
                void confirmCloseAndSwitch(appEntry);
              },
            },
            kind: "error",
            phase: "awaiting_confirmation",
            source: "switch_key",
            text: processState.message,
          });
          return;
        }

        dispatch({ type: "switch_confirmation_closed" });
        await executeSwitchKey(pendingRecord);
      } catch (error) {
        dispatch({ closing: false, type: "switch_confirmation_closing" });
        notify({
          action: {
            label: "重试",
            onClick: () => {
              void confirmCloseAndSwitch(appEntry);
            },
          },
          kind: "error",
          phase: "error",
          source: "switch_key",
          text: formatErrorMessage(error),
        });
      }
    },
    [executeSwitchKey, notify, state.switchConfirmation.record],
  );

  const restartApplication = useCallback(async () => {
    try {
      notify({
        kind: "info",
        phase: "loading",
        source: "restart",
        text: "正在重启程序",
      });
      await restartApp();
    } catch (error) {
      notify({
        kind: "error",
        phase: "error",
        source: "restart",
        text: formatErrorMessage(error),
      });
    }
  }, [notify]);

  return {
    activeKeyRecord,
    cancelSwitchConfirmation,
    confirmCloseAndSwitch,
    createProjectByName,
    projectNames,
    refreshCurrent,
    requestSwitchKey,
    restartApplication,
    saveKeyForm,
    selectApp,
    selectProject,
    setKeyRowsPerPage,
    setKeyTablePage,
    state,
    testKey,
  };
};
