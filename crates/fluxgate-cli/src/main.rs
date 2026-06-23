use clap::{Args, Parser, Subcommand};
use fluxgate_core::{
    FluxGateService, ManagedApp, SecretKeyInput, SqliteSecretStore, SwitchKeyInput,
};
use std::{path::PathBuf, process::ExitCode, str::FromStr};

const DEFAULT_BASE_URL: &str = "https://api.openai.com/v1";
const DEFAULT_PRIORITY: i64 = 100;
const DEFAULT_WEIGHT: i64 = 1;

#[derive(Parser)]
#[command(name = "fluxgate", version, about = "本地优先的 API Key 管理器")]
struct Cli {
    #[arg(long, global = true)]
    database_path: Option<PathBuf>,
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    #[command(subcommand)]
    Project(ProjectCommand),
    #[command(subcommand)]
    Key(KeyCommand),
    Use(UseArgs),
    Current(CurrentArgs),
}

#[derive(Subcommand)]
enum ProjectCommand {
    List,
    Create(ProjectCreateArgs),
}

#[derive(Args)]
struct ProjectCreateArgs {
    name: String,
}

#[derive(Subcommand)]
enum KeyCommand {
    List(KeyListArgs),
    Add(KeyAddArgs),
}

#[derive(Args)]
struct KeyListArgs {
    #[arg(long)]
    project: String,
    #[arg(long, value_parser = parse_managed_app)]
    app: ManagedApp,
}

#[derive(Args)]
struct KeyAddArgs {
    #[arg(long)]
    project: String,
    #[arg(long, value_parser = parse_managed_app)]
    app: ManagedApp,
    #[arg(long)]
    name: String,
    #[arg(long, default_value = DEFAULT_BASE_URL)]
    base_url: String,
}

#[derive(Args)]
struct UseArgs {
    #[arg(long)]
    project: String,
    #[arg(long, value_parser = parse_managed_app)]
    app: ManagedApp,
    #[arg(long)]
    key: String,
}

#[derive(Args)]
struct CurrentArgs {
    #[arg(long, value_parser = parse_managed_app)]
    app: ManagedApp,
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("错误：{error}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> fluxgate_core::Result<()> {
    let cli = Cli::parse();
    let service = create_service(cli.database_path)?;

    match cli.command {
        Commands::Project(command) => handle_project_command(&service, command),
        Commands::Key(command) => handle_key_command(&service, command),
        Commands::Use(args) => handle_use_command(&service, args),
        Commands::Current(args) => handle_current_command(&service, args),
    }
}

fn create_service(database_path: Option<PathBuf>) -> fluxgate_core::Result<FluxGateService> {
    let store = match database_path {
        Some(path) => SqliteSecretStore::open(path)?,
        None => SqliteSecretStore::open_default()?,
    };
    Ok(FluxGateService::from_store(store))
}

fn handle_project_command(service: &FluxGateService, command: ProjectCommand) -> fluxgate_core::Result<()> {
    match command {
        ProjectCommand::List => {
            let projects = service.list_projects()?;
            if projects.is_empty() {
                println!("暂无项目");
                return Ok(());
            }

            println!("{:<24} {:<26} {}", "名称", "创建时间", "更新时间");
            for project in projects {
                println!(
                    "{:<24} {:<26} {}",
                    project.name,
                    project.created_at.to_rfc3339(),
                    project.updated_at.to_rfc3339()
                );
            }
            Ok(())
        }
        ProjectCommand::Create(args) => {
            let project = service.create_project(&args.name)?;
            println!("已创建项目：{}", project.name);
            Ok(())
        }
    }
}

fn handle_key_command(service: &FluxGateService, command: KeyCommand) -> fluxgate_core::Result<()> {
    match command {
        KeyCommand::List(args) => {
            let keys = service.list_keys(&args.project, args.app)?;
            if keys.is_empty() {
                println!("暂无密钥");
                return Ok(());
            }

            println!(
                "{:<16} {:<18} {:<34} {:<8} {:<8} {}",
                "名称", "Key", "Base URL", "优先级", "权重", "状态"
            );
            for key in keys {
                let status = if key.current {
                    "当前"
                } else if key.enabled {
                    "可用"
                } else {
                    "禁用"
                };
                println!(
                    "{:<16} {:<18} {:<34} {:<8} {:<8} {}",
                    key.name, key.masked_key, key.base_url, key.priority, key.weight, status
                );
            }
            Ok(())
        }
        KeyCommand::Add(args) => {
            // 明文 API Key 只通过隐藏输入进入内存，避免 shell history 泄露。
            let api_key = rpassword::prompt_password("API Key: ")?;
            let master_password = rpassword::prompt_password("主密码: ")?;
            let record = service.add_key(SecretKeyInput {
                project_name: args.project,
                app: args.app,
                name: args.name,
                api_key,
                base_url: args.base_url,
                master_password,
                enabled: true,
                priority: DEFAULT_PRIORITY,
                weight: DEFAULT_WEIGHT,
            })?;
            println!("已添加密钥：{} / {}", record.project_name, record.name);
            Ok(())
        }
    }
}

fn handle_use_command(service: &FluxGateService, args: UseArgs) -> fluxgate_core::Result<()> {
    let master_password = rpassword::prompt_password("主密码: ")?;
    let result = service.switch_key(SwitchKeyInput {
        project_name: args.project,
        app: args.app,
        key_name: args.key,
        master_password,
    })?;

    println!(
        "已切换：{} / {} -> {}",
        result.project_name, result.key_name, result.target_path
    );
    Ok(())
}

fn handle_current_command(service: &FluxGateService, args: CurrentArgs) -> fluxgate_core::Result<()> {
    let current = service.get_current_key(args.app)?;
    println!("应用：{}", current.app.display_name());
    println!("配置：{}", current.target_path);
    println!("存在：{}", if current.config_exists { "是" } else { "否" });
    println!("Key：{}", current.masked_key.unwrap_or_else(|| "未检测到".to_string()));
    println!(
        "Base URL：{}",
        current.base_url.unwrap_or_else(|| DEFAULT_BASE_URL.to_string())
    );
    Ok(())
}

fn parse_managed_app(value: &str) -> std::result::Result<ManagedApp, String> {
    ManagedApp::from_str(value).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_key_list_command() {
        let cli = Cli::try_parse_from([
            "fluxgate",
            "key",
            "list",
            "--project",
            "default",
            "--app",
            "codex",
        ])
        .unwrap();

        match cli.command {
            Commands::Key(KeyCommand::List(args)) => {
                assert_eq!(args.project, "default");
                assert_eq!(args.app, ManagedApp::Codex);
            }
            _ => panic!("命令解析结果不符合预期"),
        }
    }

    #[test]
    fn rejects_unknown_app() {
        let result = Cli::try_parse_from([
            "fluxgate",
            "current",
            "--app",
            "unknown",
        ]);

        assert!(result.is_err());
    }
}
