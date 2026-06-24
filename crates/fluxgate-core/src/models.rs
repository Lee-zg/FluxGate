use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::{fmt, str::FromStr};

use crate::{FluxGateError, Result};

pub const DEFAULT_BASE_URL: &str = "https://api.openai.com/v1";
pub const MAX_PROJECT_NAME_LEN: usize = 80;
pub const MAX_KEY_NAME_LEN: usize = 80;
pub const MAX_BASE_URL_LEN: usize = 300;
pub const MIN_MASTER_PASSWORD_LEN: usize = 8;

#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ManagedApp {
    Codex,
    Cursor,
    Vscode,
    Continue,
    Openwebui,
    ClaudeCode,
    CustomOpenaiCompatible,
}

impl ManagedApp {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Codex => "codex",
            Self::Cursor => "cursor",
            Self::Vscode => "vscode",
            Self::Continue => "continue",
            Self::Openwebui => "openwebui",
            Self::ClaudeCode => "claude_code",
            Self::CustomOpenaiCompatible => "custom_openai_compatible",
        }
    }

    pub const fn display_name(self) -> &'static str {
        match self {
            Self::Codex => "Codex",
            Self::Cursor => "Cursor",
            Self::Vscode => "VS Code",
            Self::Continue => "Continue",
            Self::Openwebui => "Open WebUI",
            Self::ClaudeCode => "Claude Code",
            Self::CustomOpenaiCompatible => "OpenAI Compatible",
        }
    }

    pub const fn implemented(self) -> bool {
        matches!(self, Self::Codex)
    }

    pub const fn config_hint(self) -> &'static str {
        match self {
            Self::Codex => "~/.codex/config.toml",
            Self::Cursor => "预设适配器，后续版本写入 Cursor 配置",
            Self::Vscode => "预设适配器，后续版本写入 VS Code 配置",
            Self::Continue => "预设适配器，后续版本写入 Continue 配置",
            Self::Openwebui => "预设适配器，后续版本写入 Open WebUI 配置",
            Self::ClaudeCode => "预设适配器，后续版本写入 Claude Code 配置",
            Self::CustomOpenaiCompatible => "预设适配器，后续版本写入自定义 OpenAI 兼容配置",
        }
    }

    pub fn all() -> Vec<Self> {
        vec![
            Self::Codex,
            Self::Cursor,
            Self::Vscode,
            Self::Continue,
            Self::Openwebui,
            Self::ClaudeCode,
            Self::CustomOpenaiCompatible,
        ]
    }
}

impl fmt::Display for ManagedApp {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.as_str())
    }
}

impl FromStr for ManagedApp {
    type Err = FluxGateError;

    fn from_str(value: &str) -> Result<Self> {
        match value {
            "codex" => Ok(Self::Codex),
            "cursor" => Ok(Self::Cursor),
            "vscode" => Ok(Self::Vscode),
            "continue" => Ok(Self::Continue),
            "openwebui" => Ok(Self::Openwebui),
            "claude_code" => Ok(Self::ClaudeCode),
            "custom_openai_compatible" => Ok(Self::CustomOpenaiCompatible),
            other => Err(FluxGateError::UnsupportedApp(other.to_string())),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Project {
    pub id: i64,
    pub name: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SecretKeyRecord {
    pub id: i64,
    pub project_id: i64,
    pub project_name: String,
    pub app: ManagedApp,
    pub name: String,
    pub masked_key: String,
    pub base_url: String,
    pub enabled: bool,
    pub priority: i64,
    pub weight: i64,
    pub current: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SecretKeyInput {
    pub project_name: String,
    pub app: ManagedApp,
    pub name: String,
    pub api_key: String,
    pub base_url: String,
    pub master_password: String,
    pub enabled: bool,
    pub priority: i64,
    pub weight: i64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SecretKeyUpdateInput {
    pub project_name: String,
    pub app: ManagedApp,
    pub original_name: String,
    pub name: String,
    pub api_key: Option<String>,
    pub base_url: String,
    pub master_password: String,
    pub enabled: bool,
    pub priority: i64,
    pub weight: i64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SwitchKeyInput {
    pub project_name: String,
    pub app: ManagedApp,
    pub key_name: String,
    pub master_password: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SwitchResult {
    pub project_name: String,
    pub app: ManagedApp,
    pub key_name: String,
    pub target_path: String,
    pub base_url: String,
    pub switched_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ConnectionTestInput {
    pub project_name: String,
    pub app: ManagedApp,
    pub key_name: String,
    pub master_password: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ConnectionTestResult {
    pub ok: bool,
    pub status_code: Option<u16>,
    pub latency_ms: u64,
    pub message: String,
    pub checked_at: DateTime<Utc>,
}

impl ConnectionTestResult {
    pub fn new(ok: bool, status_code: Option<u16>, latency_ms: u64, message: String) -> Self {
        Self {
            ok,
            status_code,
            latency_ms,
            message,
            checked_at: Utc::now(),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct CurrentKeyState {
    pub app: ManagedApp,
    pub installed: bool,
    pub config_exists: bool,
    pub target_path: String,
    pub masked_key: Option<String>,
    pub base_url: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SupportedApp {
    pub app: ManagedApp,
    pub display_name: String,
    pub implemented: bool,
    pub config_hint: String,
}

#[derive(Clone, Debug)]
pub struct DecryptedSecret {
    pub id: i64,
    pub project_name: String,
    pub app: ManagedApp,
    pub name: String,
    pub api_key: String,
    pub base_url: String,
}

pub fn mask_secret(secret: &str) -> String {
    let trimmed = secret.trim();
    let char_count = trimmed.chars().count();

    if char_count <= 8 {
        return "****".to_string();
    }

    let prefix: String = trimmed.chars().take(3).collect();
    let suffix: String = trimmed
        .chars()
        .rev()
        .take(4)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();

    format!("{prefix}...{suffix}")
}

pub fn validate_project_name(name: &str) -> Result<String> {
    let normalized = name.trim();
    if normalized.is_empty() {
        return Err(FluxGateError::Validation("项目名称不能为空".to_string()));
    }
    if normalized.chars().count() > MAX_PROJECT_NAME_LEN {
        return Err(FluxGateError::Validation(format!(
            "项目名称不能超过 {MAX_PROJECT_NAME_LEN} 个字符"
        )));
    }
    Ok(normalized.to_string())
}

pub fn validate_key_name(name: &str) -> Result<String> {
    let normalized = name.trim();
    if normalized.is_empty() {
        return Err(FluxGateError::Validation("密钥名称不能为空".to_string()));
    }
    if normalized.chars().count() > MAX_KEY_NAME_LEN {
        return Err(FluxGateError::Validation(format!(
            "密钥名称不能超过 {MAX_KEY_NAME_LEN} 个字符"
        )));
    }
    Ok(normalized.to_string())
}

pub fn validate_api_key(api_key: &str) -> Result<String> {
    let normalized = api_key.trim();
    if normalized.is_empty() {
        return Err(FluxGateError::Validation("API Key 不能为空".to_string()));
    }
    if normalized.chars().count() < 8 {
        return Err(FluxGateError::Validation("API Key 长度过短".to_string()));
    }
    Ok(normalized.to_string())
}

pub fn validate_master_password(master_password: &str) -> Result<()> {
    if master_password.chars().count() < MIN_MASTER_PASSWORD_LEN {
        return Err(FluxGateError::Validation(format!(
            "主密码至少需要 {MIN_MASTER_PASSWORD_LEN} 个字符"
        )));
    }
    Ok(())
}

pub fn validate_base_url(base_url: &str) -> Result<String> {
    let normalized = if base_url.trim().is_empty() {
        DEFAULT_BASE_URL
    } else {
        base_url.trim()
    };

    if normalized.chars().count() > MAX_BASE_URL_LEN {
        return Err(FluxGateError::Validation(format!(
            "Base URL 不能超过 {MAX_BASE_URL_LEN} 个字符"
        )));
    }

    // url crate 会容忍 https:///v1 这类缺少 authority 的输入，先按原始文本拦截。
    if normalized.starts_with("http:///") || normalized.starts_with("https:///") {
        return Err(FluxGateError::Validation(
            "Base URL 必须包含主机名".to_string(),
        ));
    }

    let parsed = url::Url::parse(normalized)
        .map_err(|_| FluxGateError::Validation("Base URL 必须是合法 URL".to_string()))?;
    if parsed.scheme() != "https" && parsed.scheme() != "http" {
        return Err(FluxGateError::Validation(
            "Base URL 仅支持 http 或 https".to_string(),
        ));
    }
    if parsed.host_str().is_none() {
        return Err(FluxGateError::Validation(
            "Base URL 必须包含主机名".to_string(),
        ));
    }

    Ok(normalized.trim_end_matches('/').to_string())
}

pub fn supported_apps() -> Vec<SupportedApp> {
    ManagedApp::all()
        .into_iter()
        .map(|app| SupportedApp {
            app,
            display_name: app.display_name().to_string(),
            implemented: app.implemented(),
            config_hint: app.config_hint().to_string(),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mask_secret_does_not_reveal_full_value() {
        let secret = "sk-test-secret-value";
        let masked = mask_secret(secret);

        assert_ne!(masked, secret);
        assert!(masked.starts_with("sk-"));
        assert!(masked.ends_with("alue"));
        assert!(!masked.contains("test-secret"));
    }

    #[test]
    fn validate_base_url_requires_host() {
        let result = validate_base_url("https:///v1");
        assert!(result.is_err());
    }
}
