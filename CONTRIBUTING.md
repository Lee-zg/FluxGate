# 贡献指南

感谢你关注 FluxGate。提交改动前请先确认问题范围，避免把无关格式化和功能改动混在同一个 PR 中。

## 开发流程

1. Fork 仓库并创建功能分支。
2. 安装 Node.js、pnpm、Rust toolchain 和 Tauri v2 系统依赖。
3. 运行 `pnpm install` 安装前端依赖。
4. 修改代码并补充测试。
5. 提交 PR，说明问题、方案、验证结果和安全影响。

## 本地验证

```powershell
pnpm typecheck
cargo test --workspace
```

涉及 Codex 配置写入的改动，需要覆盖以下场景：

- 配置文件不存在。
- 配置文件包含未知字段。
- 配置文件 TOML 损坏。
- 写入失败时备份可恢复。

## 代码要求

- TypeScript 新函数使用箭头函数。
- Rust 代码保持清晰错误类型，不泄露 API Key 或主密码。
- 变量名使用描述性命名，硬编码值提取为命名常量。
- 必要时添加中文注释，尤其是加密、配置写入和回滚逻辑。
