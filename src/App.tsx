import Box from "@mui/material/Box";
import CssBaseline from "@mui/material/CssBaseline";
import LinearProgress from "@mui/material/LinearProgress";
import { ThemeProvider } from "@mui/material/styles";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { AppSidebar } from "./main-page/components/AppSidebar";
import { AppShell } from "./main-page/components/AppShell";
import { CurrentKeyDetailsDrawer } from "./main-page/components/CurrentKeyDetailsDrawer";
import { FeedbackCenter } from "./main-page/components/FeedbackCenter";
import { KeyEditorDialog } from "./main-page/components/KeyEditorDialog";
import { KeyWorkspace } from "./main-page/components/KeyWorkspace";
import { ProjectDialog } from "./main-page/components/ProjectDialog";
import { RestartConfirmDialog } from "./main-page/components/RestartConfirmDialog";
import { SwitchConfirmDialog } from "./main-page/components/SwitchConfirmDialog";
import { WorkspaceHeader } from "./main-page/components/WorkspaceHeader";
import { useAppCatalog } from "./main-page/hooks/useAppCatalog";
import { useKeyWorkspace } from "./main-page/hooks/useKeyWorkspace";
import { useOperationFeedback } from "./main-page/hooks/useOperationFeedback";
import { useThemeMode } from "./main-page/hooks/useThemeMode";
import { formatErrorMessage } from "./main-page/utils";
import { createAppTheme } from "./theme";
import type { SecretKeyRecord } from "./types";
import { closeWindow, minimizeWindow, startDragging, toggleMaximizeWindow } from "./windowControls";

const LazySettingsPanel = lazy(() =>
  import("./SettingsPanel").then((module) => ({
    default: module.SettingsPanel,
  })),
);

const usePrefersReducedMotion = () => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);

    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

  return prefersReducedMotion;
};

export const App = () => {
  const { themeMode, toggleThemeMode } = useThemeMode();
  const prefersReducedMotion = usePrefersReducedMotion();
  const theme = useMemo(() => createAppTheme(themeMode), [themeMode]);
  const feedback = useOperationFeedback();
  const [settingsPanelOpen, setSettingsPanelOpen] = useState(false);
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [restartDialogOpen, setRestartDialogOpen] = useState(false);
  const [keyEditorRecord, setKeyEditorRecord] = useState<SecretKeyRecord | undefined>();
  const [keyEditorOpen, setKeyEditorOpen] = useState(false);
  const [currentKeyDetailsOpen, setCurrentKeyDetailsOpen] = useState(false);

  const openSettings = useCallback(() => {
    setSettingsPanelOpen(true);
  }, []);

  const workspace = useKeyWorkspace({
    notify: feedback.notify,
    onOpenSettings: openSettings,
  });
  const { state } = workspace;
  const { appCatalogById, selectedAppEntry, visibleAppById, visibleApps } = useAppCatalog(
    state.supportedApps,
    state.selectedApp,
  );
  const selectWorkspaceApp = workspace.selectApp;

  useEffect(() => {
    if (visibleApps.length > 0 && !visibleAppById.has(state.selectedApp)) {
      selectWorkspaceApp(visibleApps[0].id);
    }
  }, [selectWorkspaceApp, state.selectedApp, visibleAppById, visibleApps]);

  const runWindowAction = useCallback(
    (action: () => Promise<void>, failureMessage: string) => {
      action().catch((error: unknown) => {
        feedback.notify({
          kind: "error",
          phase: "error",
          source: "window",
          text: `${failureMessage}: ${formatErrorMessage(error)}`,
        });
      });
    },
    [feedback],
  );

  const openCreateKeyDialog = () => {
    setKeyEditorRecord(undefined);
    setKeyEditorOpen(true);
  };

  const openEditKeyDialog = (record: SecretKeyRecord) => {
    setKeyEditorRecord(record);
    setKeyEditorOpen(true);
  };

  const closeKeyEditorDialog = () => {
    setKeyEditorOpen(false);
    setKeyEditorRecord(undefined);
  };

  const handleSwitchKey = (record: SecretKeyRecord) => {
    void workspace.requestSwitchKey(record, appCatalogById.get(record.app));
  };

  const handleConfirmSwitch = async () => {
    const pendingApp = state.switchConfirmation.record?.app ?? state.selectedApp;
    await workspace.confirmCloseAndSwitch(appCatalogById.get(pendingApp));
  };

  const handleConfirmRestart = async () => {
    await workspace.restartApplication();
    setRestartDialogOpen(false);
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AppShell
        onCloseWindow={() => runWindowAction(closeWindow, "关闭窗口失败")}
        onMinimizeWindow={() => runWindowAction(minimizeWindow, "最小化窗口失败")}
        onStartDragging={() => runWindowAction(startDragging, "拖动窗口失败")}
        onToggleMaximizeWindow={() => runWindowAction(toggleMaximizeWindow, "最大化窗口失败")}
        onToggleThemeMode={toggleThemeMode}
        prefersReducedMotion={prefersReducedMotion}
        selectedAppEntry={selectedAppEntry}
        sidebar={
          <AppSidebar
            onOpenSettings={openSettings}
            onSelectApp={workspace.selectApp}
            selectedApp={state.selectedApp}
            themeMode={themeMode}
            visibleApps={visibleApps}
          />
        }
        themeMode={themeMode}
      >
        <Box
          component="main"
          sx={{
            display: "grid",
            gap: 1.25,
            gridTemplateRows: "auto auto minmax(0, 1fr)",
            minHeight: 0,
            minWidth: 0,
            overflow: "hidden",
            p: { sm: 2, xs: 1 },
          }}
        >
          <WorkspaceHeader
            activeKeyRecord={workspace.activeKeyRecord}
            currentKey={state.currentKey}
            onAddKey={openCreateKeyDialog}
            onCreateProject={() => setProjectDialogOpen(true)}
            onOpenCurrentKeyDetails={() => setCurrentKeyDetailsOpen(true)}
            onOpenSettings={openSettings}
            onRefresh={workspace.refreshCurrent}
            onRestart={() => setRestartDialogOpen(true)}
            onSelectApp={workspace.selectApp}
            onSelectProject={workspace.selectProject}
            projectNames={workspace.projectNames}
            refreshing={state.refreshing}
            selectedApp={state.selectedApp}
            selectedAppEntry={selectedAppEntry}
            selectedProject={state.selectedProject}
            visibleApps={visibleApps}
          />

          {state.refreshing && !state.initializing ? <LinearProgress aria-label="正在同步本地状态" /> : <Box />}

          <KeyWorkspace
            activeKeyRecord={workspace.activeKeyRecord}
            connectionResults={state.connectionResults}
            currentKey={state.currentKey}
            initializing={state.initializing}
            keyRowsPerPage={state.keyRowsPerPage}
            keyTablePage={state.keyTablePage}
            keys={state.keys}
            onAddKey={openCreateKeyDialog}
            onEditKey={openEditKeyDialog}
            onPageChange={workspace.setKeyTablePage}
            onRowsPerPageChange={workspace.setKeyRowsPerPage}
            onSwitchKey={handleSwitchKey}
            onTestKey={(record) => {
              void workspace.testKey(record);
            }}
            refreshing={state.refreshing}
            selectedAppEntry={selectedAppEntry}
            switchPhase={state.switchPhase}
            switchingKeyId={state.switchingKeyId}
            testingKeyId={state.testingKeyId}
          />
        </Box>
      </AppShell>

      <ProjectDialog
        onClose={() => setProjectDialogOpen(false)}
        onCreate={workspace.createProjectByName}
        open={projectDialogOpen}
      />

      <KeyEditorDialog
        onClose={closeKeyEditorDialog}
        onSave={workspace.saveKeyForm}
        open={keyEditorOpen}
        record={keyEditorRecord}
        selectedApp={state.selectedApp}
        selectedAppEntry={selectedAppEntry}
        selectedProject={state.selectedProject}
      />

      <SwitchConfirmDialog
        confirmation={state.switchConfirmation}
        onCancel={workspace.cancelSwitchConfirmation}
        onConfirm={handleConfirmSwitch}
        selectedAppEntry={selectedAppEntry}
      />

      <CurrentKeyDetailsDrawer
        activeKeyRecord={workspace.activeKeyRecord}
        currentKey={state.currentKey}
        lastSwitchResult={state.lastSwitchResult}
        onClose={() => setCurrentKeyDetailsOpen(false)}
        open={currentKeyDetailsOpen}
        selectedApp={state.selectedApp}
        selectedAppEntry={selectedAppEntry}
      />

      <RestartConfirmDialog
        onClose={() => setRestartDialogOpen(false)}
        onConfirm={handleConfirmRestart}
        open={restartDialogOpen}
      />

      {settingsPanelOpen ? (
        <Suspense fallback={<LinearProgress aria-label="正在加载设置面板" />}>
          <LazySettingsPanel
            onClose={() => setSettingsPanelOpen(false)}
            open={settingsPanelOpen}
            themeMode={themeMode}
          />
        </Suspense>
      ) : null}

      <FeedbackCenter notice={feedback.notice} onClose={feedback.closeNotice} open={feedback.open} />
    </ThemeProvider>
  );
};
