# Codex 配置写入说明

## 默认路径

FluxGate 默认写入 Codex 用户目录下的两个文件：

```text
~/.codex/config.toml
~/.codex/auth.json
```

Windows 下 `~` 对应当前用户主目录。

## 写入范围

FluxGate 会把 API Key 写入 `auth.json`：

```json
{
  "OPENAI_API_KEY": "sk-..."
}
```

FluxGate 会把 Base URL 写入 `config.toml` 顶层：

```toml
base_url = "https://api.openai.com/v1"
```

为兼容旧版本和既有配置，FluxGate 也会同步更新：

```toml
[providers.openai]
api_key = "sk-..."
base_url = "https://api.openai.com/v1"
```

其他字段会尽量原样保留，例如 `model`、审批策略、功能开关、`auth.json` 中的账号信息等。

## 备份与回滚

如果目标配置文件已存在，FluxGate 会先创建：

```text
config.toml.bak
auth.json.bak
```

写入失败时会尝试把备份复制回原路径。若原文件 TOML 无法解析，FluxGate 会中止写入并返回错误。

## 安全注意

- CLI 添加密钥时不要通过命令参数传 API Key。
- 桌面端和 CLI 都只展示脱敏 Key。
- 错误信息不会包含明文密钥。
