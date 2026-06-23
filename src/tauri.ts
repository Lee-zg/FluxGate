import { invoke } from "@tauri-apps/api/core";
import type {
  AddKeyPayload,
  CurrentKeyState,
  ManagedApp,
  Project,
  SecretKeyRecord,
  SupportedApp,
  SwitchKeyPayload,
  SwitchResult,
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

export const switchKey = async (payload: SwitchKeyPayload): Promise<SwitchResult> =>
  invoke("switch_key", { input: payload });

export const getCurrentKey = async (app: ManagedApp): Promise<CurrentKeyState> =>
  invoke("get_current_key", { app });

