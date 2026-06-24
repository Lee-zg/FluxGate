use fluxgate_core::{
    ConnectionTestInput, ConnectionTestResult, CurrentKeyState, FluxGateService, ManagedApp,
    Project, SecretKeyInput, SecretKeyRecord, SecretKeyUpdateInput, SupportedApp, SwitchKeyInput,
    SwitchResult,
};
use serde::{Deserialize, Serialize};
use std::{
    process::Command,
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager, State};

const CONNECTION_TEST_TIMEOUT: Duration = Duration::from_secs(8);
const MODELS_ENDPOINT: &str = "models";
const DEFAULT_LOCAL_SECRET: &str = "fluxgate-local-storage-default-password-v1";
const MIN_SECURITY_PASSWORD_LEN: usize = 8;
const PROCESS_CLOSE_RECHECK_DELAY: Duration = Duration::from_millis(900);
const UNSAFE_PROCESS_NAMES: &[&str] = &[
    "bash",
    "bash.exe",
    "cmd",
    "cmd.exe",
    "conhost",
    "conhost.exe",
    "explorer",
    "explorer.exe",
    "fish",
    "fish.exe",
    "node",
    "node.exe",
    "powershell",
    "powershell.exe",
    "pwsh",
    "pwsh.exe",
    "python",
    "python.exe",
    "sh",
    "sh.exe",
    "zsh",
    "zsh.exe",
];

struct AppState {
    service: Mutex<FluxGateService>,
    security: Mutex<SecurityRuntime>,
}

struct SecurityRuntime {
    encryption_enabled: bool,
    session_password: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AppProcessInput {
    app: ManagedApp,
    launch_path: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
struct AppProcessState {
    app: ManagedApp,
    running: bool,
    process_names: Vec<String>,
    can_close: bool,
    message: String,
}

#[derive(Debug, Deserialize)]
struct UiSecretKeyInput {
    project_name: String,
    app: ManagedApp,
    name: String,
    api_key: String,
    base_url: String,
    enabled: bool,
    priority: i64,
    weight: i64,
}

#[derive(Debug, Deserialize)]
struct UiSecretKeyUpdateInput {
    project_name: String,
    app: ManagedApp,
    original_name: String,
    name: String,
    api_key: Option<String>,
    base_url: String,
    enabled: bool,
    priority: i64,
    weight: i64,
}

#[derive(Debug, Deserialize)]
struct UiSwitchKeyInput {
    project_name: String,
    app: ManagedApp,
    key_name: String,
}

#[derive(Debug, Deserialize)]
struct UiConnectionTestInput {
    project_name: String,
    app: ManagedApp,
    key_name: String,
}

#[derive(Debug, Deserialize)]
struct SecuritySettingsInput {
    encryption_enabled: bool,
    encryption_password: Option<String>,
}

#[derive(Debug, Serialize)]
struct SecuritySettingsState {
    encryption_enabled: bool,
    password_configured: bool,
    unlocked: bool,
}

#[tauri::command]
fn list_projects(state: State<'_, AppState>) -> Result<Vec<Project>, String> {
    with_service(&state, |service| service.list_projects())
}

#[tauri::command]
fn create_project(name: String, state: State<'_, AppState>) -> Result<Project, String> {
    with_service(&state, |service| service.create_project(&name))
}

#[tauri::command]
fn list_supported_apps(state: State<'_, AppState>) -> Result<Vec<SupportedApp>, String> {
    with_service(&state, |service| Ok(service.list_supported_apps()))
}

#[tauri::command]
fn list_keys(
    project_name: String,
    app: ManagedApp,
    state: State<'_, AppState>,
) -> Result<Vec<SecretKeyRecord>, String> {
    with_service(&state, |service| service.list_keys(&project_name, app))
}

#[tauri::command]
fn add_key(input: UiSecretKeyInput, state: State<'_, AppState>) -> Result<SecretKeyRecord, String> {
    // 后端不记录 input，避免 API Key 和主密码进入日志。
    let master_password = resolve_security_password(&state)?;
    with_service(&state, |service| {
        service.add_key(SecretKeyInput {
            project_name: input.project_name,
            app: input.app,
            name: input.name,
            api_key: input.api_key,
            base_url: input.base_url,
            master_password,
            enabled: input.enabled,
            priority: input.priority,
            weight: input.weight,
        })
    })
}

#[tauri::command]
fn update_key(
    input: UiSecretKeyUpdateInput,
    state: State<'_, AppState>,
) -> Result<SecretKeyRecord, String> {
    let master_password = resolve_security_password(&state)?;
    with_service(&state, |service| {
        service.update_key(SecretKeyUpdateInput {
            project_name: input.project_name,
            app: input.app,
            original_name: input.original_name,
            name: input.name,
            api_key: input.api_key.filter(|value| !value.trim().is_empty()),
            base_url: input.base_url,
            master_password,
            enabled: input.enabled,
            priority: input.priority,
            weight: input.weight,
        })
    })
}

#[tauri::command]
fn switch_key(input: UiSwitchKeyInput, state: State<'_, AppState>) -> Result<SwitchResult, String> {
    let master_password = resolve_security_password(&state)?;
    with_service(&state, |service| {
        service.switch_key(SwitchKeyInput {
            project_name: input.project_name,
            app: input.app,
            key_name: input.key_name,
            master_password,
        })
    })
}

#[tauri::command]
fn get_current_key(app: ManagedApp, state: State<'_, AppState>) -> Result<CurrentKeyState, String> {
    with_service(&state, |service| service.get_current_key(app))
}

#[tauri::command]
fn get_app_process_state(input: AppProcessInput) -> Result<AppProcessState, String> {
    Ok(build_app_process_state(
        input.app,
        input.launch_path.as_deref(),
    ))
}

#[tauri::command]
fn close_app_processes(input: AppProcessInput) -> Result<AppProcessState, String> {
    let current_state = build_app_process_state(input.app, input.launch_path.as_deref());
    if !current_state.running {
        return Ok(current_state);
    }
    if !current_state.can_close {
        return Ok(AppProcessState {
            message: "目标应用正在运行，但没有可安全关闭的进程名，请手动关闭后再切换".to_string(),
            ..current_state
        });
    }

    close_process_names(&current_state.process_names)?;
    std::thread::sleep(PROCESS_CLOSE_RECHECK_DELAY);

    let next_state = build_app_process_state(input.app, input.launch_path.as_deref());
    if next_state.running {
        return Ok(AppProcessState {
            message: "目标应用仍在运行，请保存工作并手动关闭后再切换".to_string(),
            ..next_state
        });
    }

    Ok(AppProcessState {
        app: input.app,
        running: false,
        process_names: current_state.process_names,
        can_close: false,
        message: "目标应用已关闭，可以继续切换".to_string(),
    })
}

#[tauri::command]
async fn test_key_connection(
    input: UiConnectionTestInput,
    state: State<'_, AppState>,
) -> Result<ConnectionTestResult, String> {
    let master_password = resolve_security_password(&state)?;
    let decrypted = with_service(&state, |service| {
        service.decrypt_key_for_connection(&ConnectionTestInput {
            project_name: input.project_name,
            app: input.app,
            key_name: input.key_name,
            master_password,
        })
    })?;
    let start_time = Instant::now();
    let urls = match build_models_urls(&decrypted.base_url) {
        Ok(urls) => urls,
        Err(message) => {
            return Ok(ConnectionTestResult::new(false, None, 0, message));
        }
    };
    let client = reqwest::Client::builder()
        .timeout(CONNECTION_TEST_TIMEOUT)
        .build()
        .map_err(|_| "连接测试客户端初始化失败".to_string())?;

    let mut last_failure = None;
    for url in urls {
        // 不读取响应体，避免服务端错误内容包含敏感回显。
        match client.get(url).bearer_auth(&decrypted.api_key).send().await {
            Ok(response) => {
                let status = response.status();
                let latency_ms = duration_to_millis(start_time.elapsed());
                if status.is_success() {
                    return Ok(ConnectionTestResult::new(
                        true,
                        Some(status.as_u16()),
                        latency_ms,
                        format!("连接成功，响应状态 {}", status.as_u16()),
                    ));
                }

                last_failure = Some(ConnectionTestResult::new(
                    false,
                    Some(status.as_u16()),
                    latency_ms,
                    format!("连接失败，HTTP 状态 {}", status.as_u16()),
                ));
            }
            Err(error) => {
                last_failure = Some(ConnectionTestResult::new(
                    false,
                    error.status().map(|status| status.as_u16()),
                    duration_to_millis(start_time.elapsed()),
                    classify_connection_error(&error),
                ));
            }
        }
    }

    Ok(last_failure.unwrap_or_else(|| {
        ConnectionTestResult::new(false, None, 0, "未生成可测试的模型端点".to_string())
    }))
}

#[tauri::command]
fn restart_app(app: AppHandle) -> Result<(), String> {
    let current_exe =
        std::env::current_exe().map_err(|error| format!("无法定位当前程序：{error}"))?;
    Command::new(current_exe)
        .spawn()
        .map_err(|error| format!("重启程序失败：{error}"))?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn get_security_settings(state: State<'_, AppState>) -> Result<SecuritySettingsState, String> {
    let security = state
        .security
        .lock()
        .map_err(|_| "安全设置状态被锁定，请重启 FluxGate".to_string())?;
    Ok(SecuritySettingsState {
        encryption_enabled: security.encryption_enabled,
        password_configured: security.session_password.is_some(),
        unlocked: !security.encryption_enabled || security.session_password.is_some(),
    })
}

#[tauri::command]
fn save_security_settings(
    input: SecuritySettingsInput,
    state: State<'_, AppState>,
) -> Result<SecuritySettingsState, String> {
    let normalized_password = input
        .encryption_password
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());

    if input.encryption_enabled {
        let password = normalized_password
            .as_ref()
            .ok_or_else(|| "开启加密前需要设置加密密码".to_string())?;
        if password.chars().count() < MIN_SECURITY_PASSWORD_LEN {
            return Err(format!(
                "加密密码至少需要 {MIN_SECURITY_PASSWORD_LEN} 个字符"
            ));
        }
    }

    with_service(&state, |service| {
        service.set_encryption_enabled(input.encryption_enabled)
    })?;
    let mut security = state
        .security
        .lock()
        .map_err(|_| "安全设置状态被锁定，请重启 FluxGate".to_string())?;
    security.encryption_enabled = input.encryption_enabled;
    security.session_password = if input.encryption_enabled {
        normalized_password
    } else {
        None
    };

    Ok(SecuritySettingsState {
        encryption_enabled: security.encryption_enabled,
        password_configured: security.session_password.is_some(),
        unlocked: !security.encryption_enabled || security.session_password.is_some(),
    })
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let service = FluxGateService::open_default().map_err(|error| {
                std::io::Error::other(format!("初始化 FluxGate 服务失败：{error}"))
            })?;
            let encryption_enabled = service
                .encryption_enabled()
                .map_err(|error| std::io::Error::other(format!("读取安全设置失败：{error}")))?;
            app.manage(AppState {
                service: Mutex::new(service),
                security: Mutex::new(SecurityRuntime {
                    encryption_enabled,
                    session_password: None,
                }),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_projects,
            create_project,
            list_supported_apps,
            list_keys,
            add_key,
            update_key,
            switch_key,
            get_current_key,
            get_app_process_state,
            close_app_processes,
            test_key_connection,
            restart_app,
            get_security_settings,
            save_security_settings
        ])
        .run(tauri::generate_context!())
        .expect("运行 FluxGate 桌面端失败");
}

fn with_service<T>(
    state: &State<'_, AppState>,
    operation: impl FnOnce(&FluxGateService) -> fluxgate_core::Result<T>,
) -> Result<T, String> {
    let service = state
        .service
        .lock()
        .map_err(|_| "服务状态被锁定，请重启 FluxGate".to_string())?;
    operation(&service).map_err(|error| error.to_string())
}

fn resolve_security_password(state: &State<'_, AppState>) -> Result<String, String> {
    let security = state
        .security
        .lock()
        .map_err(|_| "安全设置状态被锁定，请重启 FluxGate".to_string())?;

    if security.encryption_enabled {
        return security
            .session_password
            .clone()
            .ok_or_else(|| "请先在设置的安全页面设置或解锁加密密码".to_string());
    }

    Ok(DEFAULT_LOCAL_SECRET.to_string())
}

fn build_app_process_state(app: ManagedApp, launch_path: Option<&str>) -> AppProcessState {
    let candidates = safe_process_candidates(app, launch_path);
    if candidates.is_empty() {
        return AppProcessState {
            app,
            running: false,
            process_names: Vec::new(),
            can_close: false,
            message: "未找到可安全检测的目标进程名".to_string(),
        };
    }

    match running_process_names(&candidates) {
        Ok(running_names) => {
            if running_names.is_empty() {
                AppProcessState {
                    app,
                    running: false,
                    process_names: candidates,
                    can_close: false,
                    message: "目标应用未运行，可以直接切换".to_string(),
                }
            } else {
                AppProcessState {
                    app,
                    running: true,
                    process_names: running_names,
                    can_close: true,
                    message: "检测到目标应用正在运行，切换前需要关闭".to_string(),
                }
            }
        }
        Err(message) => AppProcessState {
            app,
            running: false,
            process_names: candidates,
            can_close: false,
            message,
        },
    }
}

fn safe_process_candidates(app: ManagedApp, launch_path: Option<&str>) -> Vec<String> {
    let mut candidates = Vec::new();
    if let Some(process_name) = launch_path.and_then(extract_process_name_from_launch_path) {
        add_process_candidate(&mut candidates, &process_name);
    }

    for process_name in fallback_process_names(app) {
        add_process_candidate(&mut candidates, process_name);
    }

    candidates
        .into_iter()
        .filter(|process_name| !is_unsafe_process_name(process_name))
        .fold(Vec::<String>::new(), |mut unique_names, process_name| {
            if !unique_names
                .iter()
                .any(|name| name.eq_ignore_ascii_case(&process_name))
            {
                unique_names.push(process_name);
            }
            unique_names
        })
}

fn add_process_candidate(candidates: &mut Vec<String>, process_name: &str) {
    let normalized_name = process_name.trim().trim_matches('"');
    if normalized_name.is_empty() {
        return;
    }

    candidates.push(normalized_name.to_string());

    #[cfg(target_os = "windows")]
    {
        if !normalized_name.to_ascii_lowercase().ends_with(".exe") {
            candidates.push(format!("{normalized_name}.exe"));
        }
    }
}

fn extract_process_name_from_launch_path(launch_path: &str) -> Option<String> {
    let normalized_path = launch_path.trim().trim_matches('"');
    if normalized_path.is_empty() {
        return None;
    }

    normalized_path
        .rsplit(['\\', '/'])
        .next()
        .map(str::trim)
        .filter(|process_name| !process_name.is_empty())
        .map(ToString::to_string)
}

fn fallback_process_names(app: ManagedApp) -> &'static [&'static str] {
    match app {
        ManagedApp::Codex => &["codex.exe", "codex"],
        ManagedApp::Cursor => &["Cursor.exe", "cursor"],
        ManagedApp::Vscode => &["Code.exe", "code"],
        ManagedApp::Continue => &["Continue.exe", "continue"],
        ManagedApp::Openwebui => &["open-webui.exe", "open-webui"],
        ManagedApp::ClaudeCode => &["claude.exe", "claude"],
        ManagedApp::CustomOpenaiCompatible => &[],
    }
}

fn is_unsafe_process_name(process_name: &str) -> bool {
    let normalized_name = process_name.trim().trim_matches('"').to_ascii_lowercase();
    UNSAFE_PROCESS_NAMES
        .iter()
        .any(|unsafe_name| normalized_name == *unsafe_name)
}

fn running_process_names(candidates: &[String]) -> Result<Vec<String>, String> {
    #[cfg(target_os = "windows")]
    {
        running_process_names_windows(candidates)
    }

    #[cfg(not(target_os = "windows"))]
    {
        running_process_names_unix(candidates)
    }
}

#[cfg(target_os = "windows")]
fn running_process_names_windows(candidates: &[String]) -> Result<Vec<String>, String> {
    let output = Command::new("tasklist")
        .args(["/FO", "CSV", "/NH"])
        .output()
        .map_err(|error| format!("检测目标应用进程失败：{error}"))?;

    if !output.status.success() {
        return Err("检测目标应用进程失败：tasklist 执行失败".to_string());
    }

    let tasklist_output = String::from_utf8_lossy(&output.stdout);
    let running_names = parse_tasklist_process_names(&tasklist_output);
    Ok(candidates
        .iter()
        .filter(|candidate| {
            running_names
                .iter()
                .any(|running_name| running_name.eq_ignore_ascii_case(candidate))
        })
        .cloned()
        .collect())
}

#[cfg(not(target_os = "windows"))]
fn running_process_names_unix(candidates: &[String]) -> Result<Vec<String>, String> {
    let mut running_names = Vec::new();
    for candidate in candidates {
        let output = Command::new("pgrep")
            .args(["-x", candidate])
            .output()
            .map_err(|error| format!("当前平台无法自动检测目标应用进程：{error}"))?;
        if output.status.success() {
            running_names.push(candidate.clone());
        }
    }
    Ok(running_names)
}

#[cfg(target_os = "windows")]
fn parse_tasklist_process_names(output: &str) -> Vec<String> {
    output
        .lines()
        .filter_map(parse_csv_first_field)
        .collect::<Vec<_>>()
}

#[cfg(target_os = "windows")]
fn parse_csv_first_field(line: &str) -> Option<String> {
    let trimmed_line = line.trim();
    if trimmed_line.is_empty() {
        return None;
    }

    if let Some(rest) = trimmed_line.strip_prefix('"') {
        let mut value = String::new();
        let mut chars = rest.chars().peekable();
        while let Some(character) = chars.next() {
            if character == '"' {
                if chars.peek() == Some(&'"') {
                    value.push('"');
                    chars.next();
                    continue;
                }
                break;
            }
            value.push(character);
        }
        return Some(value);
    }

    trimmed_line
        .split(',')
        .next()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
}

fn close_process_names(process_names: &[String]) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        close_process_names_windows(process_names)
    }

    #[cfg(not(target_os = "windows"))]
    {
        close_process_names_unix(process_names)
    }
}

#[cfg(target_os = "windows")]
fn close_process_names_windows(process_names: &[String]) -> Result<(), String> {
    for process_name in process_names {
        let status = Command::new("taskkill")
            .args(["/IM", process_name, "/T"])
            .status()
            .map_err(|error| format!("关闭目标应用失败：{error}"))?;

        if !status.success() {
            return Err(format!("关闭目标应用失败：{process_name} 拒绝退出或不存在"));
        }
    }

    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn close_process_names_unix(process_names: &[String]) -> Result<(), String> {
    for process_name in process_names {
        let status = Command::new("pkill")
            .args(["-x", process_name])
            .status()
            .map_err(|error| format!("当前平台无法自动关闭目标应用进程：{error}"))?;

        if !status.success() {
            return Err(format!("关闭目标应用失败：{process_name} 拒绝退出或不存在"));
        }
    }

    Ok(())
}

fn build_models_urls(base_url: &str) -> Result<Vec<reqwest::Url>, String> {
    let normalized_base_url = base_url.trim().trim_end_matches('/');
    if normalized_base_url.is_empty() {
        return Err("Base URL 不能为空".to_string());
    }

    let mut candidates = vec![format!("{normalized_base_url}/{MODELS_ENDPOINT}")];
    if !base_url_has_version_suffix(normalized_base_url) {
        candidates.push(format!("{normalized_base_url}/v1/{MODELS_ENDPOINT}"));
    }

    let mut urls = Vec::new();
    for candidate in candidates {
        let url = reqwest::Url::parse(&candidate)
            .map_err(|_| "Base URL 无法拼接 /models 端点".to_string())?;
        if !urls.iter().any(|existing: &reqwest::Url| existing == &url) {
            urls.push(url);
        }
    }

    Ok(urls)
}

fn base_url_has_version_suffix(base_url: &str) -> bool {
    reqwest::Url::parse(base_url)
        .ok()
        .and_then(|url| {
            url.path_segments()
                .and_then(|mut segments| segments.rfind(|segment| !segment.is_empty()))
                .map(is_api_version_segment)
        })
        .unwrap_or(false)
}

fn is_api_version_segment(segment: &str) -> bool {
    segment
        .strip_prefix('v')
        .map(|version| {
            !version.is_empty() && version.chars().all(|character| character.is_ascii_digit())
        })
        .unwrap_or(false)
}

fn duration_to_millis(duration: Duration) -> u64 {
    u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
}

fn classify_connection_error(error: &reqwest::Error) -> String {
    if error.is_timeout() {
        return "连接超时，请检查网络或 Base URL".to_string();
    }

    if error.is_connect() {
        return "无法连接到服务，请检查 Base URL 和网络".to_string();
    }

    "连接测试失败，请检查服务端兼容性".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_models_urls_appends_models_endpoint() {
        let urls = build_models_urls("https://api.openai.com/v1/").unwrap();

        assert_eq!(urls.len(), 1);
        assert_eq!(urls[0].as_str(), "https://api.openai.com/v1/models");
    }

    #[test]
    fn build_models_urls_adds_v1_fallback_without_version_suffix() {
        let urls = build_models_urls("https://api.freemodel.dev/").unwrap();

        assert_eq!(urls.len(), 2);
        assert_eq!(urls[0].as_str(), "https://api.freemodel.dev/models");
        assert_eq!(urls[1].as_str(), "https://api.freemodel.dev/v1/models");
    }

    #[test]
    fn extracts_process_name_from_launch_path() {
        let process_name =
            extract_process_name_from_launch_path(r#""C:\Program Files\Flux\flux.exe""#);

        assert_eq!(process_name.as_deref(), Some("flux.exe"));
    }

    #[test]
    fn filters_unsafe_process_names() {
        let candidates = safe_process_candidates(
            ManagedApp::CustomOpenaiCompatible,
            Some(r#"C:\Program Files\node\node.exe"#),
        );

        assert!(candidates.is_empty());
    }

    #[test]
    fn returns_safe_message_when_no_process_candidates_exist() {
        let state = build_app_process_state(ManagedApp::CustomOpenaiCompatible, Some("node.exe"));

        assert!(!state.running);
        assert!(!state.can_close);
        assert_eq!(state.message, "未找到可安全检测的目标进程名");
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn parses_windows_tasklist_csv_process_names() {
        let output = "\"codex.exe\",\"1200\",\"Console\",\"1\",\"12,344 K\"\r\n\"Code.exe\",\"9900\",\"Console\",\"1\",\"64,000 K\"\r\n";
        let process_names = parse_tasklist_process_names(output);

        assert_eq!(process_names, vec!["codex.exe", "Code.exe"]);
    }
}
