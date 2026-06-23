use fluxgate_core::{
    CurrentKeyState, FluxGateService, ManagedApp, Project, SecretKeyInput, SecretKeyRecord,
    SupportedApp, SwitchKeyInput, SwitchResult,
};
use std::sync::Mutex;
use tauri::{Manager, State};

struct AppState {
    service: Mutex<FluxGateService>,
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
fn add_key(input: SecretKeyInput, state: State<'_, AppState>) -> Result<SecretKeyRecord, String> {
    // 后端不记录 input，避免 API Key 和主密码进入日志。
    with_service(&state, |service| service.add_key(input))
}

#[tauri::command]
fn switch_key(input: SwitchKeyInput, state: State<'_, AppState>) -> Result<SwitchResult, String> {
    with_service(&state, |service| service.switch_key(input))
}

#[tauri::command]
fn get_current_key(app: ManagedApp, state: State<'_, AppState>) -> Result<CurrentKeyState, String> {
    with_service(&state, |service| service.get_current_key(app))
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let service = FluxGateService::open_default().map_err(|error| {
                std::io::Error::new(
                    std::io::ErrorKind::Other,
                    format!("初始化 FluxGate 服务失败：{error}"),
                )
            })?;
            app.manage(AppState {
                service: Mutex::new(service),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_projects,
            create_project,
            list_supported_apps,
            list_keys,
            add_key,
            switch_key,
            get_current_key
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
