import type { AppCatalogEntry } from "../appCatalog";
import type {
  AppProcessState,
  ConnectionTestResult,
  CurrentKeyState,
  ManagedApp,
  Project,
  SecretKeyRecord,
  SupportedApp,
  SwitchResult,
} from "../types";

export type OperationKind =
  | "create_project"
  | "refresh"
  | "restart"
  | "save_key"
  | "switch_key"
  | "test_key"
  | "window";

export type OperationPhase =
  | "idle"
  | "loading"
  | "checking_process"
  | "awaiting_confirmation"
  | "closing_process"
  | "writing_config"
  | "success"
  | "error";

export type OperationNotice = {
  action?: {
    label: string;
    onClick: () => void;
  };
  autoHideMs?: number | null;
  id: number;
  kind: "success" | "error" | "info";
  phase?: OperationPhase;
  source?: OperationKind;
  text: string;
  title?: string;
};

export type KeyDialogMode = "create" | "edit";

export type KeyFormState = {
  apiKey: string;
  baseUrl: string;
  enabled: boolean;
  name: string;
  priority: number;
  weight: number;
};

export type KeyFormErrors = Partial<Record<keyof KeyFormState, string>>;

export type KeyFilterState = "all" | "current" | "enabled" | "disabled" | "failed";

export type SwitchConfirmationState = {
  closing: boolean;
  open: boolean;
  processState?: AppProcessState;
  record?: SecretKeyRecord;
};

export type KeyWorkspaceState = {
  connectionResults: Record<number, ConnectionTestResult>;
  currentKey: CurrentKeyState | null;
  initializing: boolean;
  keyRowsPerPage: number;
  keyTablePage: number;
  keys: SecretKeyRecord[];
  lastSwitchResult: SwitchResult | null;
  projects: Project[];
  refreshing: boolean;
  selectedApp: ManagedApp;
  selectedProject: string;
  supportedApps: SupportedApp[];
  switchConfirmation: SwitchConfirmationState;
  switchPhase: OperationPhase;
  switchingKeyId: number | null;
  testingKeyId: number | null;
};

export type AppSelectionContext = {
  selectedAppEntry?: AppCatalogEntry;
  visibleApps: AppCatalogEntry[];
};
