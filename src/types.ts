export type ManagedApp =
  | "codex"
  | "cursor"
  | "vscode"
  | "continue"
  | "openwebui"
  | "claude_code"
  | "custom_openai_compatible";

export interface Project {
  id: number;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface SecretKeyRecord {
  id: number;
  project_id: number;
  project_name: string;
  app: ManagedApp;
  name: string;
  masked_key: string;
  base_url: string;
  enabled: boolean;
  priority: number;
  weight: number;
  current: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupportedApp {
  app: ManagedApp;
  display_name: string;
  implemented: boolean;
  config_hint: string;
}

export interface CurrentKeyState {
  app: ManagedApp;
  installed: boolean;
  config_exists: boolean;
  target_path: string;
  masked_key?: string;
  base_url?: string;
}

export interface AddKeyPayload {
  project_name: string;
  app: ManagedApp;
  name: string;
  api_key: string;
  base_url: string;
  enabled: boolean;
  priority: number;
  weight: number;
}

export interface UpdateKeyPayload {
  project_name: string;
  app: ManagedApp;
  original_name: string;
  name: string;
  api_key?: string;
  base_url: string;
  enabled: boolean;
  priority: number;
  weight: number;
}

export interface SwitchKeyPayload {
  project_name: string;
  app: ManagedApp;
  key_name: string;
}

export interface AppProcessPayload {
  app: ManagedApp;
  launch_path?: string;
}

export interface AppProcessState {
  app: ManagedApp;
  running: boolean;
  process_names: string[];
  can_close: boolean;
  message: string;
}

export interface SwitchResult {
  project_name: string;
  app: ManagedApp;
  key_name: string;
  target_path: string;
  base_url: string;
  switched_at: string;
}

export interface ConnectionTestPayload {
  project_name: string;
  app: ManagedApp;
  key_name: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  status_code?: number;
  latency_ms: number;
  message: string;
  checked_at: string;
}

export interface SecuritySettingsState {
  encryption_enabled: boolean;
  password_configured: boolean;
  unlocked: boolean;
}

export interface SecuritySettingsPayload {
  encryption_enabled: boolean;
  encryption_password?: string;
}
