pub mod adapter;
pub mod crypto;
pub mod error;
pub mod models;
pub mod service;
pub mod store;

pub use adapter::{AppAdapter, CodexAdapter};
pub use error::{FluxGateError, Result};
pub use models::{
    CurrentKeyState, ManagedApp, Project, SecretKeyInput, SecretKeyRecord, SupportedApp,
    SwitchKeyInput, SwitchResult,
};
pub use service::FluxGateService;
pub use store::{default_database_path, SqliteSecretStore};
