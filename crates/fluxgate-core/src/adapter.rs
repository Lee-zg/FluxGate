use std::{
    ffi::OsString,
    fs,
    path::{Path, PathBuf},
};

use directories::BaseDirs;
use serde_json::{Map, Value};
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

    fn auth_json_path(&self) -> PathBuf {
        auth_json_path_for(&self.config_path)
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
        let auth_json_path = self.auth_json_path();
        let auth_exists = auth_json_path.exists();
        if !config_exists && !auth_exists {
            return Ok(CurrentKeyState {
                app: ManagedApp::Codex,
                installed: false,
                config_exists: false,
                target_path: self.config_path.display().to_string(),
                masked_key: None,
                base_url: None,
            });
        }

        let mut api_key = None;
        if auth_exists {
            let auth_content = fs::read_to_string(&auth_json_path)?;
            api_key = read_api_key_from_auth_json(&auth_content)?.map(|key| mask_secret(&key));
        }

        let base_url = if config_exists {
            let content = fs::read_to_string(&self.config_path)?;
            let document = parse_toml_document(&content)?;
            if api_key.is_none() {
                api_key = read_provider_api_key(&document).map(mask_secret);
            }
            read_codex_base_url(&document).map(ToString::to_string)
        } else {
            None
        };

        Ok(CurrentKeyState {
            app: ManagedApp::Codex,
            installed: true,
            config_exists: config_exists || auth_exists,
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
        let auth_json_path = self.auth_json_path();

        let existing_content = if self.config_path.exists() {
            fs::read_to_string(&self.config_path)?
        } else {
            default_codex_config()
        };
        let existing_auth_content = if auth_json_path.exists() {
            fs::read_to_string(&auth_json_path)?
        } else {
            "{}".to_string()
        };
        let config_backup_path = backup_path_for(&self.config_path);
        let auth_backup_path = backup_path_for(&auth_json_path);
        let had_existing_config_file = self.config_path.exists();
        let had_existing_auth_file = auth_json_path.exists();

        if had_existing_config_file {
            fs::copy(&self.config_path, &config_backup_path)?;
        }
        if had_existing_auth_file {
            fs::copy(&auth_json_path, &auth_backup_path)?;
        }

        let write_result = (|| {
            write_updated_codex_auth_json(&auth_json_path, &existing_auth_content, api_key)?;
            write_updated_codex_config(&self.config_path, &existing_content, api_key, base_url)
        })();
        if let Err(error) = write_result {
            // 写入失败时尽量恢复用户原配置，避免半写入造成 Codex 无法启动。
            restore_file_after_failed_write(
                &self.config_path,
                &config_backup_path,
                had_existing_config_file,
            );
            restore_file_after_failed_write(
                &auth_json_path,
                &auth_backup_path,
                had_existing_auth_file,
            );
            return Err(error);
        }

        Ok(self.config_path.clone())
    }
}

pub fn update_codex_config(content: &str, api_key: &str, base_url: &str) -> Result<String> {
    let mut document = parse_toml_document(content)?;
    let normalized_base_url = base_url.trim().trim_end_matches('/');
    let root_table = document.as_table_mut();

    root_table["base_url"] = value(normalized_base_url);
    root_table.remove("base-url");

    let providers_item = root_table.entry("providers").or_insert(toml_edit::table());
    if !providers_item.is_table() {
        *providers_item = toml_edit::table();
    }
    let providers_table = providers_item
        .as_table_mut()
        .ok_or_else(|| FluxGateError::Toml("providers 不是 TOML 表".to_string()))?;
    let openai_item = providers_table
        .entry("openai")
        .or_insert(toml_edit::table());
    if !openai_item.is_table() {
        *openai_item = toml_edit::table();
    }
    let openai_table = openai_item
        .as_table_mut()
        .ok_or_else(|| FluxGateError::Toml("providers.openai 不是 TOML 表".to_string()))?;

    openai_table["api_key"] = value(api_key.trim());
    openai_table["base_url"] = value(normalized_base_url);

    Ok(document.to_string())
}

pub fn update_codex_auth_json(content: &str, api_key: &str) -> Result<String> {
    let mut document = parse_auth_json_object(content)?;
    document.insert(
        "OPENAI_API_KEY".to_string(),
        Value::String(api_key.trim().to_string()),
    );

    let mut serialized = serde_json::to_string_pretty(&Value::Object(document))
        .map_err(|error| FluxGateError::InvalidConfig(error.to_string()))?;
    serialized.push('\n');
    Ok(serialized)
}

fn write_updated_codex_config(
    path: &Path,
    content: &str,
    api_key: &str,
    base_url: &str,
) -> Result<()> {
    let updated_content = update_codex_config(content, api_key, base_url)?;
    fs::write(path, updated_content)?;
    Ok(())
}

fn write_updated_codex_auth_json(path: &Path, content: &str, api_key: &str) -> Result<()> {
    let updated_content = update_codex_auth_json(content, api_key)?;
    fs::write(path, updated_content)?;
    Ok(())
}

fn parse_toml_document(content: &str) -> Result<DocumentMut> {
    content
        .parse::<DocumentMut>()
        .map_err(|error| FluxGateError::Toml(error.to_string()))
}

fn parse_auth_json_object(content: &str) -> Result<Map<String, Value>> {
    if content.trim().is_empty() {
        return Ok(Map::new());
    }

    let value = serde_json::from_str::<Value>(content)
        .map_err(|error| FluxGateError::InvalidConfig(format!("auth.json 解析失败：{error}")))?;
    match value {
        Value::Object(object) => Ok(object),
        _ => Err(FluxGateError::InvalidConfig(
            "auth.json 必须是 JSON 对象".to_string(),
        )),
    }
}

fn read_api_key_from_auth_json(content: &str) -> Result<Option<String>> {
    let document = parse_auth_json_object(content)?;
    Ok(document
        .get("OPENAI_API_KEY")
        .and_then(Value::as_str)
        .map(ToString::to_string))
}

fn read_provider_api_key(document: &DocumentMut) -> Option<&str> {
    document
        .get("providers")
        .and_then(|item| item.as_table_like())
        .and_then(|providers| providers.get("openai"))
        .and_then(|item| item.as_table_like())
        .and_then(|table| table.get("api_key"))
        .and_then(Item::as_str)
}

fn read_codex_base_url(document: &DocumentMut) -> Option<&str> {
    document
        .get("base_url")
        .or_else(|| document.get("base-url"))
        .and_then(Item::as_str)
        .or_else(|| {
            document
                .get("providers")
                .and_then(|item| item.as_table_like())
                .and_then(|providers| providers.get("openai"))
                .and_then(|item| item.as_table_like())
                .and_then(|table| table.get("base_url"))
                .and_then(Item::as_str)
        })
}

fn default_codex_config() -> String {
    format!(
        "model = \"gpt-5\"\nbase_url = \"{DEFAULT_BASE_URL}\"\n\n[providers.openai]\nbase_url = \"{DEFAULT_BASE_URL}\"\n"
    )
}

fn backup_path_for(path: &Path) -> PathBuf {
    let mut backup = OsString::from(path.as_os_str());
    backup.push(".bak");
    PathBuf::from(backup)
}

fn auth_json_path_for(config_path: &Path) -> PathBuf {
    config_path
        .parent()
        .map(|parent| parent.join("auth.json"))
        .unwrap_or_else(|| PathBuf::from("auth.json"))
}

fn restore_file_after_failed_write(path: &Path, backup_path: &Path, had_existing_file: bool) {
    if had_existing_file && backup_path.exists() {
        let _ = fs::copy(backup_path, path);
        return;
    }

    if !had_existing_file && path.exists() {
        let _ = fs::remove_file(path);
    }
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

        let updated =
            update_codex_config(content, "sk-new-value", "https://api.openai.com/v1").unwrap();

        assert!(updated.contains("approval_policy"));
        assert!(updated.contains("web_search"));
        assert!(updated.contains("base_url = \"https://api.openai.com/v1\""));
        assert!(updated.contains("api_key = \"sk-new-value\""));
        assert!(updated.contains("[providers.openai]"));
    }

    #[test]
    fn codex_update_promotes_legacy_base_url_key() {
        let content = r#"
model = "gpt-5"
base-url = "https://old.example/v1"
"#;

        let updated =
            update_codex_config(content, "sk-new-value", "https://api.openai.com/v1/").unwrap();

        assert!(updated.contains("base_url = \"https://api.openai.com/v1\""));
        assert!(!updated.contains("base-url"));
    }

    #[test]
    fn codex_auth_update_preserves_unknown_fields() {
        let content = r#"{
  "account_id": "acct_123",
  "OPENAI_API_KEY": "old"
}"#;

        let updated = update_codex_auth_json(content, "sk-new-value").unwrap();

        assert!(updated.contains("\"account_id\": \"acct_123\""));
        assert!(updated.contains("\"OPENAI_API_KEY\": \"sk-new-value\""));
    }

    #[test]
    fn codex_adapter_creates_missing_files() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(".codex").join("config.toml");
        let adapter = CodexAdapter::with_path(path.clone());

        adapter
            .switch_key("sk-test-value", "https://api.openai.com/v1")
            .unwrap();

        let content = fs::read_to_string(path).unwrap();
        let auth_content = fs::read_to_string(dir.path().join(".codex").join("auth.json")).unwrap();

        assert!(content.contains("sk-test-value"));
        assert!(content.contains("base_url = \"https://api.openai.com/v1\""));
        assert!(auth_content.contains("\"OPENAI_API_KEY\": \"sk-test-value\""));
    }

    #[test]
    fn codex_adapter_reads_auth_json_and_top_level_base_url() {
        let dir = tempfile::tempdir().unwrap();
        let codex_dir = dir.path().join(".codex");
        fs::create_dir_all(&codex_dir).unwrap();
        let config_path = codex_dir.join("config.toml");
        fs::write(
            &config_path,
            "model = \"gpt-5\"\nbase_url = \"https://api.openai.com/v1\"\n",
        )
        .unwrap();
        fs::write(
            codex_dir.join("auth.json"),
            "{\n  \"OPENAI_API_KEY\": \"sk-test-value\"\n}\n",
        )
        .unwrap();

        let adapter = CodexAdapter::with_path(config_path);
        let state = adapter.read_current().unwrap();

        assert!(state.config_exists);
        assert_eq!(state.masked_key.as_deref(), Some("sk-...alue"));
        assert_eq!(state.base_url.as_deref(), Some("https://api.openai.com/v1"));
    }
}
