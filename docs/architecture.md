# FluxGate 架构说明

## 总览

FluxGate 采用本地优先架构，桌面 UI、CLI 和核心库共用同一套 Rust 服务层。首版不启动本地代理，只实现 Codex 配置切换能力，后续可以在 `fluxgate-core` 中继续接入代理、健康检查、统计和轮换策略。

```text
React UI / CLI
      |
Tauri commands / clap commands
      |
FluxGateService
      |
SqliteSecretStore + AppAdapter
      |
encrypted SQLite + ~/.codex/config.toml
```

## 模块边界

- `src/`：桌面端管理界面，负责项目、应用、密钥列表和切换操作。
- `src-tauri/`：Tauri 宿主，暴露命令并持有 `FluxGateService`。
- `crates/fluxgate-core/`：核心模型、加密、SQLite、Codex 适配器和服务编排。
- `crates/fluxgate-cli/`：CLI 命令入口。
- `docs/`：架构、适配器和 Codex 行为说明。

## 安全策略

- 明文 API Key 不入库，不写日志，不在 UI 展示。
- SQLite 中只保存 `encrypted_key`、`nonce` 和脱敏后的 `key_preview`。
- 主密码不保存，使用 Argon2id 派生 AES-256-GCM 密钥。
- Codex 配置写入失败时尝试恢复备份文件。

## 后续扩展点

- 本地 OpenAI 兼容代理：新增 proxy 模块并接入 `FluxGateService`。
- 自动轮换：在核心库中加入 Round Robin、Priority、Weight、Least Used 策略。
- 健康检查：适配器层提供 `/models` 或应用专属探测。
- 统计：新增调用日志表，记录模型、token、费用和耗时。
