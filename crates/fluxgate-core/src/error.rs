use thiserror::Error;

pub type Result<T> = std::result::Result<T, FluxGateError>;

#[derive(Debug, Error)]
pub enum FluxGateError {
    #[error("输入无效：{0}")]
    Validation(String),
    #[error("不支持的应用：{0}")]
    UnsupportedApp(String),
    #[error("项目不存在：{0}")]
    ProjectNotFound(String),
    #[error("密钥不存在：{0}")]
    KeyNotFound(String),
    #[error("密钥名称已存在：{0}")]
    DuplicateKey(String),
    #[error("主密码错误或密钥数据已损坏")]
    DecryptionFailed,
    #[error("本地配置无效：{0}")]
    InvalidConfig(String),
    #[error("数据库错误：{0}")]
    Database(#[from] rusqlite::Error),
    #[error("文件系统错误：{0}")]
    Io(#[from] std::io::Error),
    #[error("TOML 解析错误：{0}")]
    Toml(String),
    #[error("加密失败")]
    EncryptionFailed,
    #[error("系统目录不可用：{0}")]
    DirectoryUnavailable(String),
}
