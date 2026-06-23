import {
  Check,
  CircleAlert,
  Database,
  KeyRound,
  Loader2,
  Plus,
  RefreshCcw,
  ShieldCheck,
  ToggleRight,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  addKey,
  createProject,
  getCurrentKey,
  listKeys,
  listProjects,
  listSupportedApps,
  switchKey,
} from "./tauri";
import type { CurrentKeyState, ManagedApp, Project, SecretKeyRecord, SupportedApp } from "./types";

const DEFAULT_PROJECT_NAME = "default";
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_KEY_PRIORITY = 100;
const DEFAULT_KEY_WEIGHT = 1;

type Notice = {
  kind: "success" | "error" | "info";
  text: string;
};

const appLabels: Record<ManagedApp, string> = {
  codex: "Codex",
  cursor: "Cursor",
  vscode: "VS Code",
  continue: "Continue",
  openwebui: "Open WebUI",
  claude_code: "Claude Code",
  custom_openai_compatible: "OpenAI Compatible",
};

export const App = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [supportedApps, setSupportedApps] = useState<SupportedApp[]>([]);
  const [selectedProject, setSelectedProject] = useState(DEFAULT_PROJECT_NAME);
  const [selectedApp, setSelectedApp] = useState<ManagedApp>("codex");
  const [keys, setKeys] = useState<SecretKeyRecord[]>([]);
  const [currentKey, setCurrentKey] = useState<CurrentKeyState | null>(null);
  const [notice, setNotice] = useState<Notice>({ kind: "info", text: "正在加载本地配置" });
  const [loading, setLoading] = useState(false);

  const [projectName, setProjectName] = useState(DEFAULT_PROJECT_NAME);
  const [keyName, setKeyName] = useState("");
  const [baseUrl, setBaseUrl] = useState(DEFAULT_BASE_URL);
  const [apiKey, setApiKey] = useState("");
  const [masterPassword, setMasterPassword] = useState("");

  const selectedAppMeta = useMemo(
    () => supportedApps.find((item) => item.app === selectedApp),
    [selectedApp, supportedApps],
  );

  const refreshData = async (project = selectedProject, app = selectedApp) => {
    setLoading(true);
    try {
      const [nextProjects, nextApps, nextKeys, nextCurrentKey] = await Promise.all([
        listProjects(),
        listSupportedApps(),
        listKeys(project, app),
        getCurrentKey(app),
      ]);
      setProjects(nextProjects);
      setSupportedApps(nextApps);
      setKeys(nextKeys);
      setCurrentKey(nextCurrentKey);
      setNotice({ kind: "success", text: "本地状态已同步" });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData().catch((error: unknown) => {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    });
  }, []);

  useEffect(() => {
    refreshData(selectedProject, selectedApp).catch((error: unknown) => {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    });
  }, [selectedProject, selectedApp]);

  const handleCreateProject = async () => {
    const normalizedName = projectName.trim();
    if (!normalizedName) {
      setNotice({ kind: "error", text: "项目名称不能为空" });
      return;
    }

    try {
      const project = await createProject(normalizedName);
      setSelectedProject(project.name);
      setProjectName(project.name);
      await refreshData(project.name, selectedApp);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    }
  };

  const handleAddKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedName = keyName.trim();

    if (!normalizedName || !apiKey.trim() || !masterPassword.trim()) {
      setNotice({ kind: "error", text: "密钥名称、API Key 和主密码都不能为空" });
      return;
    }

    try {
      await addKey({
        project_name: selectedProject,
        app: selectedApp,
        name: normalizedName,
        api_key: apiKey,
        base_url: baseUrl.trim() || DEFAULT_BASE_URL,
        master_password: masterPassword,
        enabled: true,
        priority: DEFAULT_KEY_PRIORITY,
        weight: DEFAULT_KEY_WEIGHT,
      });
      setKeyName("");
      setApiKey("");
      await refreshData(selectedProject, selectedApp);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    }
  };

  const handleSwitchKey = async (record: SecretKeyRecord) => {
    if (!masterPassword.trim()) {
      setNotice({ kind: "error", text: "切换前需要输入主密码" });
      return;
    }

    try {
      const result = await switchKey({
        project_name: record.project_name,
        app: record.app,
        key_name: record.name,
        master_password: masterPassword,
      });
      setNotice({
        kind: "success",
        text: `已切换 ${appLabels[result.app]} / ${result.key_name}`,
      });
      await refreshData(record.project_name, record.app);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    }
  };

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <KeyRound size={22} />
          </div>
          <div>
            <h1>FluxGate</h1>
            <p>API Key Manager</p>
          </div>
        </div>

        <section className="control-group">
          <label htmlFor="projectName">项目</label>
          <div className="inline-input">
            <input
              id="projectName"
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
              placeholder="default"
            />
            <button type="button" className="icon-button" onClick={handleCreateProject} title="新建项目">
              <Plus size={17} />
            </button>
          </div>
          <select value={selectedProject} onChange={(event) => setSelectedProject(event.target.value)}>
            {[DEFAULT_PROJECT_NAME, ...projects.map((project) => project.name)]
              .filter((name, index, allNames) => allNames.indexOf(name) === index)
              .map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
          </select>
        </section>

        <section className="control-group">
          <label htmlFor="managedApp">应用</label>
          <select
            id="managedApp"
            value={selectedApp}
            onChange={(event) => setSelectedApp(event.target.value as ManagedApp)}
          >
            {supportedApps.length === 0 ? (
              <option value="codex">Codex</option>
            ) : (
              supportedApps.map((item) => (
                <option key={item.app} value={item.app}>
                  {item.display_name}
                  {item.implemented ? "" : "（预设）"}
                </option>
              ))
            )}
          </select>
        </section>

        <section className="status-panel">
          <div className="status-title">
            <Database size={18} />
            <span>当前配置</span>
          </div>
          <dl>
            <dt>应用</dt>
            <dd>{selectedAppMeta?.display_name ?? appLabels[selectedApp]}</dd>
            <dt>Key</dt>
            <dd>{currentKey?.masked_key ?? "未检测到"}</dd>
            <dt>Base URL</dt>
            <dd>{currentKey?.base_url ?? DEFAULT_BASE_URL}</dd>
            <dt>路径</dt>
            <dd className="path-text">{currentKey?.target_path ?? "~/.codex/config.toml"}</dd>
          </dl>
        </section>
      </aside>

      <section className="workspace">
        <header className="toolbar">
          <div>
            <p className="eyebrow">本地优先</p>
            <h2>{selectedProject} / {appLabels[selectedApp]}</h2>
          </div>
          <button type="button" className="secondary-button" onClick={() => refreshData()} disabled={loading}>
            {loading ? <Loader2 className="spin" size={17} /> : <RefreshCcw size={17} />}
            刷新
          </button>
        </header>

        <div className={`notice ${notice.kind}`}>
          {notice.kind === "error" ? <CircleAlert size={18} /> : <ShieldCheck size={18} />}
          <span>{notice.text}</span>
        </div>

        <section className="form-band">
          <form onSubmit={handleAddKey} className="key-form">
            <label>
              密钥名称
              <input value={keyName} onChange={(event) => setKeyName(event.target.value)} placeholder="main" />
            </label>
            <label>
              Base URL
              <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
            </label>
            <label>
              API Key
              <input
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                type="password"
                autoComplete="off"
                placeholder="sk-..."
              />
            </label>
            <label>
              主密码
              <input
                value={masterPassword}
                onChange={(event) => setMasterPassword(event.target.value)}
                type="password"
                autoComplete="current-password"
                placeholder="用于加密和切换"
              />
            </label>
            <button type="submit" className="primary-button">
              <Plus size={18} />
              添加密钥
            </button>
          </form>
        </section>

        <section className="table-wrap">
          <div className="table-title">
            <h3>密钥池</h3>
            <span>{keys.length} 个密钥</span>
          </div>
          <div className="key-table" role="table" aria-label="密钥池">
            <div className="table-row table-head" role="row">
              <span>名称</span>
              <span>Key</span>
              <span>Base URL</span>
              <span>优先级</span>
              <span>权重</span>
              <span>状态</span>
              <span>操作</span>
            </div>
            {keys.length === 0 ? (
              <div className="empty-state">暂无密钥</div>
            ) : (
              keys.map((record) => (
                <div className="table-row" role="row" key={record.id}>
                  <span className="strong">{record.name}</span>
                  <span>{record.masked_key}</span>
                  <span className="path-text">{record.base_url}</span>
                  <span>{record.priority}</span>
                  <span>{record.weight}</span>
                  <span className={record.current ? "pill active" : "pill"}>
                    {record.current ? <Check size={15} /> : <ToggleRight size={15} />}
                    {record.current ? "当前" : record.enabled ? "可用" : "禁用"}
                  </span>
                  <button type="button" className="row-button" onClick={() => handleSwitchKey(record)}>
                    切换
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </section>
    </main>
  );
};
