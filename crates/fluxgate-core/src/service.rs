use chrono::Utc;

use crate::{
    adapter::{AppAdapter, CodexAdapter},
    models::{
        supported_apps, ConnectionTestInput, CurrentKeyState, DecryptedSecret, ManagedApp, Project,
        SecretKeyInput, SecretKeyRecord, SecretKeyUpdateInput, SupportedApp, SwitchKeyInput,
        SwitchResult,
    },
    FluxGateError, Result, SqliteSecretStore,
};

pub struct FluxGateService {
    store: SqliteSecretStore,
}

impl FluxGateService {
    pub fn open_default() -> Result<Self> {
        Ok(Self {
            store: SqliteSecretStore::open_default()?,
        })
    }

    pub fn from_store(store: SqliteSecretStore) -> Self {
        Self { store }
    }

    pub fn list_supported_apps(&self) -> Vec<SupportedApp> {
        supported_apps()
    }

    pub fn list_projects(&self) -> Result<Vec<Project>> {
        self.store.list_projects()
    }

    pub fn create_project(&self, name: &str) -> Result<Project> {
        self.store.create_project(name)
    }

    pub fn list_keys(&self, project_name: &str, app: ManagedApp) -> Result<Vec<SecretKeyRecord>> {
        self.store.list_keys(project_name, app)
    }

    pub fn add_key(&self, input: SecretKeyInput) -> Result<SecretKeyRecord> {
        self.store.add_key(input)
    }

    pub fn update_key(&self, input: SecretKeyUpdateInput) -> Result<SecretKeyRecord> {
        self.store.update_key(input)
    }

    pub fn switch_key(&self, input: SwitchKeyInput) -> Result<SwitchResult> {
        let decrypted = self.store.decrypt_key(
            &input.project_name,
            input.app,
            &input.key_name,
            &input.master_password,
        )?;
        let adapter = self.adapter_for(input.app)?;
        let target_path = adapter.switch_key(&decrypted.api_key, &decrypted.base_url)?;
        self.store
            .mark_current(decrypted.id, &decrypted.project_name, decrypted.app)?;

        Ok(SwitchResult {
            project_name: decrypted.project_name,
            app: decrypted.app,
            key_name: decrypted.name,
            target_path: target_path.display().to_string(),
            base_url: decrypted.base_url,
            switched_at: Utc::now(),
        })
    }

    pub fn decrypt_key_for_connection(
        &self,
        input: &ConnectionTestInput,
    ) -> Result<DecryptedSecret> {
        self.store.decrypt_key(
            &input.project_name,
            input.app,
            &input.key_name,
            &input.master_password,
        )
    }

    pub fn get_current_key(&self, app: ManagedApp) -> Result<CurrentKeyState> {
        if app != ManagedApp::Codex {
            return Ok(CurrentKeyState {
                app,
                installed: false,
                config_exists: false,
                target_path: app.config_hint().to_string(),
                masked_key: None,
                base_url: None,
            });
        }

        self.adapter_for(app)?.read_current()
    }

    pub fn encryption_enabled(&self) -> Result<bool> {
        self.store.encryption_enabled()
    }

    pub fn set_encryption_enabled(&self, enabled: bool) -> Result<()> {
        self.store.set_encryption_enabled(enabled)
    }

    fn adapter_for(&self, app: ManagedApp) -> Result<Box<dyn AppAdapter>> {
        match app {
            ManagedApp::Codex => Ok(Box::new(CodexAdapter::new()?)),
            other => Err(FluxGateError::UnsupportedApp(format!(
                "{} 目前仅提供预设骨架，尚未实现配置写入",
                other.display_name()
            ))),
        }
    }
}
