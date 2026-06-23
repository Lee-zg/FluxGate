use std::{
    fs,
    path::{Path, PathBuf},
};

use directories::BaseDirs;
use toml_edit::{value, DocumentMut, Item};

use crate::{
    models::{mask_secret, CurrentKeyState, ManagedApp, DEFAULT_BASE_URL},
    FluxGateError, Result,
};

pub trait AppAdapter {
    fn app(&self) -> ManagedApp;
    fn target_path(&self) -> PathBuf;
    fn read_current(&self) -> Result<CurrentKeyState>;
    fn switch_key(&self, api_key: &str, base_url: &str) -> Result<PathBuf>;

    fn is_installed(&self) -> bool {
        self.target_path().exists()
    }
}

#[derive(Clone, Debug)]
pub struct CodexAdapter {
    config_path: PathBuf,
}

impl CodexAdapter {
    pub fn new() -> Result<Self> {
        let base_dirs = BaseDirs::new()
            .ok_or_else(|| FluxGateError::DirectoryUnavailable("无法定位用户主目录".to_string()))?;
        Ok(Self {
            config_path: base_dirs.home_dir().join(".codex").join("config.toml"),
        })
    }

    pub fn with_path(config_path: PathBuf) -> Self {
        Self { config_path }
    }
}

impl AppAdapter for CodexAdapter {
    fn app(&self) -> ManagedApp {
        ManagedApp::Codex
    }

    fn target_path(&self) -> PathBuf {
        self.config_path.clone()
    }

    fn read_current(&self) -> Result<CurrentKeyState> {
        let config_exists = self.config_path.exists();
        if !config_exists {
            return Ok(CurrentKeyState {
                app: ManagedApp::Codex,
                installed: false,
                config_exists,
                target_path: self.config_path.display().to_string(),
                masked_key: None,
                base_url: None,
            });
        }

        let content = fs::read_to_string(&self.config_path)?;
        let document = parse_toml_document(&content)?;
        let openai_provider = document
            .get("providers")
            .and_then(|item| item.as_table_like())
            .and_then(|providers| providers.get("openai"))
            .and_then(|item| item.as_table_like());

        let api_key = openai_provider
            .and_then(|table| table.get("api_key"))
            .and_then(Item::as_str)
            .map(mask_secret);
        let base_url = openai_provider
            .and_then(|table| table.get("base_url"))
            .and_then(Item::as_str)
            .map(ToString::to_string);

        Ok(CurrentKeyState {
            app: ManagedApp::Codex,
            installed: true,
            config_exists,
            target_path: self.config_path.display().to_string(),
            masked_key: api_key,
            base_url,
        })
    }

    fn switch_key(&self, api_key: &str, base_url: &str) -> Result<PathBuf> {
        if api_key.trim().is_empty() {
            return Err(FluxGateError::Validation("API Key 不能为空".to_string()));
        }

        if let Some(parent) = self.config_path.parent() {
            fs::create_dir_all(parent)?;
        }

        let existing_content = if self.config_path.exists() {
            fs::read_to_string(&self.config_path)?
        } else {
            default_codex_config()
        };
        let backup_path = backup_path_for(&self.config_path);
        let had_existing_file = self.config_path.exists();

        if had_existing_file {
            fs::copy(&self.config_path, &backup_path)?;
        }

        let write_result = write_updated_codex_config(&self.config_path, &existing_content, api_key, base_url);
        if let Err(error) = write_result {
            // 写入失败时尽量恢复用户原配置，避免半写入造成 Codex 无法启动。
            if had_existing_file && backup_path.exists() {
                let _ = fs::copy(&backup_path, &self.config_path);
            }
            return Err(error);
        }

        Ok(self.config_path.clone())
    }
}

pub fn update_codex_config(content: &str, api_key: &str, base_url: &str) -> Result<String> {
    let mut document = parse_toml_document(content)?;

    if !document["providers"].is_table() {
        document["providers"] = toml_edit::table();
    }
    if !document["providers"]["openai"].is_table() {
        document["providers"]["openai"] = toml_edit::table();
    }

    document["providers"]["openai"]["api_key"] = value(api_key.trim());
    document["providers"]["openai"]["base_url"] = value(base_url.trim().trim_end_matches('/'));

    Ok(document.to_string())
}

fn write_updated_codex_config(path: &Path, content: &str, api_key: &str, base_url: &str) -> Result<()> {
    let updated_content = update_codex_config(content, api_key, base_url)?;
    fs::write(path, updated_content)?;
    Ok(())
}

fn parse_toml_document(content: &str) -> Result<DocumentMut> {
    content
        .parse::<DocumentMut>()
        .map_err(|error| FluxGateError::Toml(error.to_string()))
}

fn default_codex_config() -> String {
    format!("model = \"gpt-5\"\n\n[providers.openai]\nbase_url = \"{DEFAULT_BASE_URL}\"\n")
}

fn backup_path_for(path: &Path) -> PathBuf {
    let mut backup = path.to_path_buf();
    backup.set_extension("toml.bak");
    backup
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codex_update_preserves_unknown_fields() {
        let content = r#"
model = "gpt-5"
approval_policy = "on-request"

[providers.openai]
api_key = "old"

[features]
web_search = true
"#;

        let updated = update_codex_config(content, "sk-new-value", "https://api.openai.com/v1").unwrap();

        assert!(updated.contains("approval_policy"));
        assert!(updated.contains("web_search"));
        assert!(updated.contains("api_key = \"sk-new-value\""));
        assert!(updated.contains("base_url = \"https://api.openai.com/v1\""));
    }

    #[test]
    fn codex_adapter_creates_missing_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(".codex").join("config.toml");
        let adapter = CodexAdapter::with_path(path.clone());

        adapter.switch_key("sk-test-value", "https://api.openai.com/v1").unwrap();

        let content = fs::read_to_string(path).unwrap();
        assert!(content.contains("sk-test-value"));
    }
}
