# FluxGate

FluxGate 是一个本地优先的 API Key 管理器桌面端和 CLI 工具。首版聚焦 Codex API Key 的加密存储、项目化管理和快速切换，同时为 Cursor、VS Code、Continue、Open WebUI、Claude Code、自定义 OpenAI 兼容服务预留适配器扩展点。

## 功能特性

- 按项目管理多个 API Key。
- API Key 使用主密码派生密钥后加密保存到 SQLite。
- CLI 和桌面端都只展示脱敏 Key。
- Codex 适配器会更新 `~/.codex/config.toml` 中的 `providers.openai.api_key` 和 `base_url`。
- 写入 Codex 配置前会创建 `.bak` 备份，失败时尝试回滚。

## 技术栈

- 桌面端：Tauri v2
- 前端：React、TypeScript、Vite、Tailwind CSS
- 后端核心：Rust、SQLite、AES-256-GCM、Argon2id
- CLI：Rust、clap、rpassword

## 命令示例

```powershell
fluxgate project list
fluxgate project create default
fluxgate key add --project default --app codex --name main --base-url https://api.openai.com/v1
fluxgate key list --project default --app codex
fluxgate use --project default --app codex --key main
fluxgate current --app codex
```

添加和切换密钥时，API Key 和主密码通过隐藏输入读取，不要写入命令参数。

## 开发环境

需要安装：

- Node.js
- pnpm
- Rust toolchain
- Tauri v2 系统依赖

常用命令：

```powershell
pnpm install
pnpm tauri:dev
cargo test
cargo run -p fluxgate-cli -- project list
```

## 项目文档

- [架构说明](docs/architecture.md)
- [应用适配器规范](docs/adapters.md)
- [Codex 配置写入说明](docs/codex.md)
- [贡献指南](CONTRIBUTING.md)
- [安全策略](SECURITY.md)

## 许可证

FluxGate 使用 [MIT License](LICENSE)。
