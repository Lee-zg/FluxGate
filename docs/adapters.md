# 应用适配器规范

## 目标

适配器负责把 FluxGate 中的当前密钥写入目标应用配置。首版只有 Codex 适配器会真实写文件，其余应用作为预设骨架存在。

## 预设应用

- `codex`
- `cursor`
- `vscode`
- `continue`
- `openwebui`
- `claude_code`
- `custom_openai_compatible`

## 统一行为

每个适配器需要提供：

- 应用标识和显示名称。
- 配置目标路径。
- 当前配置读取。
- 密钥切换写入。
- 配置路径校验和错误提示。

## 首版限制

非 Codex 适配器不会写真实配置文件。调用切换时会返回明确的未支持错误，避免误改其他工具配置。

## 新增适配器步骤

1. 在 `ManagedApp` 中确认应用枚举、显示名称和配置提示。
2. 实现 `AppAdapter`。
3. 在 `FluxGateService::adapter_for` 中接入。
4. 添加配置解析和写入测试，确认未知字段会被保留。
