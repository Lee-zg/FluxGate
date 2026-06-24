import { invoke } from "@tauri-apps/api/core";
import type {
  AddKeyPayload,
  AppProcessPayload,
  AppProcessState,
  ConnectionTestPayload,
  ConnectionTestResult,
  CurrentKeyState,
  ManagedApp,
  Project,
  SecretKeyRecord,
  SecuritySettingsPayload,
  SecuritySettingsState,
  SupportedApp,
  SwitchKeyPayload,
  SwitchResult,
  UpdateKeyPayload,
} from "./types";

export const listProjects = async (): Promise<Project[]> => invoke("list_projects");

export const createProject = async (name: string): Promise<Project> =>
  invoke("create_project", { name });

export const listSupportedApps = async (): Promise<SupportedApp[]> =>
  invoke("list_supported_apps");

export const listKeys = async (
  projectName: string,
  app: ManagedApp,
): Promise<SecretKeyRecord[]> => invoke("list_keys", { projectName, app });

export const addKey = async (payload: AddKeyPayload): Promise<SecretKeyRecord> =>
  invoke("add_key", { input: payload });

export const updateKey = async (payload: UpdateKeyPayload): Promise<SecretKeyRecord> =>
  invoke("update_key", { input: payload });

export const switchKey = async (payload: SwitchKeyPayload): Promise<SwitchResult> =>
  invoke("switch_key", { input: payload });

export const getCurrentKey = async (app: ManagedApp): Promise<CurrentKeyState> =>
  invoke("get_current_key", { app });

export const getAppProcessState = async (
  payload: AppProcessPayload,
): Promise<AppProcessState> => invoke("get_app_process_state", { input: payload });

export const closeAppProcesses = async (
  payload: AppProcessPayload,
): Promise<AppProcessState> => invoke("close_app_processes", { input: payload });

export const testKeyConnection = async (
  payload: ConnectionTestPayload,
): Promise<ConnectionTestResult> => invoke("test_key_connection", { input: payload });

export const restartApp = async (): Promise<void> => invoke("restart_app");

export const getSecuritySettings = async (): Promise<SecuritySettingsState> =>
  invoke("get_security_settings");

export const saveSecuritySettings = async (
  payload: SecuritySettingsPayload,
): Promise<SecuritySettingsState> => invoke("save_security_settings", { input: payload });
