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
  master_password: string;
  enabled: boolean;
  priority: number;
  weight: number;
}

export interface SwitchKeyPayload {
  project_name: string;
  app: ManagedApp;
  key_name: string;
  master_password: string;
}

export interface SwitchResult {
  project_name: string;
  app: ManagedApp;
  key_name: string;
  target_path: string;
  base_url: string;
  switched_at: string;
}

