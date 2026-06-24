import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Edit3, Eye, EyeOff, Plus } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { appLabels } from "../../appCatalog";
import type { AppCatalogEntry } from "../../appCatalog";
import type { ManagedApp, SecretKeyRecord } from "../../types";
import type { KeyDialogMode, KeyFormErrors, KeyFormState } from "../types";
import { emptyKeyForm, hasKeyFormErrors, validateKeyForm } from "../utils";

type KeyEditorDialogProps = {
  onClose: () => void;
  onSave: (form: KeyFormState, record?: SecretKeyRecord) => Promise<void>;
  open: boolean;
  record?: SecretKeyRecord;
  selectedApp: ManagedApp;
  selectedAppEntry?: AppCatalogEntry;
  selectedProject: string;
};

const createFormFromRecord = (record?: SecretKeyRecord): KeyFormState => {
  if (!record) {
    return emptyKeyForm();
  }

  return {
    apiKey: "",
    baseUrl: record.base_url,
    enabled: record.enabled,
    name: record.name,
    priority: record.priority,
    weight: record.weight,
  };
};

export const KeyEditorDialog = ({
  onClose,
  onSave,
  open,
  record,
  selectedApp,
  selectedAppEntry,
  selectedProject,
}: KeyEditorDialogProps) => {
  const mode: KeyDialogMode = record ? "edit" : "create";
  const [form, setForm] = useState<KeyFormState>(() => createFormFromRecord(record));
  const [formErrors, setFormErrors] = useState<KeyFormErrors>({});
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const appName = selectedAppEntry?.displayName ?? appLabels[record?.app ?? selectedApp] ?? appLabels[selectedApp];

  useEffect(() => {
    if (open) {
      setForm(createFormFromRecord(record));
      setFormErrors({});
      setShowApiKeyInput(false);
      setSubmitting(false);
    }
  }, [open, record]);

  const dialogTitle = mode === "edit" ? "编辑密钥" : "添加新密钥";
  const submitLabel = mode === "edit" ? "保存修改" : "添加密钥";

  const keyInputAdornment = useMemo(
    () => (
      <InputAdornment position="end">
        <Tooltip title={showApiKeyInput ? "隐藏 API Key" : "显示 API Key"}>
          <IconButton
            aria-label={showApiKeyInput ? "隐藏 API Key" : "显示 API Key"}
            edge="end"
            onClick={() => setShowApiKeyInput((currentValue) => !currentValue)}
          >
            {showApiKeyInput ? <EyeOff size={18} /> : <Eye size={18} />}
          </IconButton>
        </Tooltip>
      </InputAdornment>
    ),
    [showApiKeyInput],
  );

  const updateForm = <Key extends keyof KeyFormState>(field: Key, value: KeyFormState[Key]) => {
    setForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
    setFormErrors((currentErrors) => ({
      ...currentErrors,
      [field]: undefined,
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateKeyForm(form, mode);
    setFormErrors(nextErrors);

    if (hasKeyFormErrors(nextErrors)) {
      return;
    }

    setSubmitting(true);
    try {
      await onSave(form, record);
      onClose();
    } catch {
      // 保存失败已经由工作区反馈中心展示，这里保留弹窗方便用户修正输入。
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      aria-describedby="key-editor-description"
      fullWidth
      maxWidth="sm"
      onClose={submitting ? undefined : onClose}
      open={open}
    >
      <Box component="form" noValidate onSubmit={handleSubmit}>
        <DialogTitle sx={{ fontWeight: 900 }}>{dialogTitle}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography color="text.secondary" id="key-editor-description" sx={{ fontSize: 13 }}>
              {mode === "edit" ? "只填写需要变更的字段，API Key 留空会保留原值。" : "密钥会加密保存，本界面只展示脱敏结果。"}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 0.75 }}>
              <Chip label={record?.project_name ?? selectedProject} size="small" />
              <Chip label={appName} size="small" variant="outlined" />
            </Stack>
            <TextField
              autoComplete="off"
              error={Boolean(formErrors.name)}
              helperText={formErrors.name}
              label="密钥名称"
              onChange={(event) => updateForm("name", event.target.value)}
              placeholder="main"
              required
              value={form.name}
            />
            <TextField
              error={Boolean(formErrors.baseUrl)}
              helperText={formErrors.baseUrl ?? "支持 OpenAI 兼容的 http/https 端点"}
              label="Base URL"
              onChange={(event) => updateForm("baseUrl", event.target.value)}
              required
              value={form.baseUrl}
            />
            <TextField
              autoComplete="off"
              error={Boolean(formErrors.apiKey)}
              helperText={formErrors.apiKey ?? (mode === "edit" ? "留空表示保持原 API Key" : undefined)}
              label="API Key"
              onChange={(event) => updateForm("apiKey", event.target.value)}
              placeholder="sk-..."
              required={mode === "create"}
              slotProps={{ input: { endAdornment: keyInputAdornment } }}
              type={showApiKeyInput ? "text" : "password"}
              value={form.apiKey}
            />
            <Stack direction={{ sm: "row", xs: "column" }} spacing={1.5} sx={{ alignItems: { sm: "center", xs: "stretch" } }}>
              <TextField
                error={Boolean(formErrors.priority)}
                helperText={formErrors.priority}
                label="优先级"
                onChange={(event) => updateForm("priority", Number.parseInt(event.target.value, 10))}
                slotProps={{ htmlInput: { min: 1 } }}
                type="number"
                value={Number.isNaN(form.priority) ? "" : form.priority}
              />
              <TextField
                error={Boolean(formErrors.weight)}
                helperText={formErrors.weight}
                label="权重"
                onChange={(event) => updateForm("weight", Number.parseInt(event.target.value, 10))}
                slotProps={{ htmlInput: { min: 1 } }}
                type="number"
                value={Number.isNaN(form.weight) ? "" : form.weight}
              />
              <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 118 }}>
                <Switch
                  checked={form.enabled}
                  onChange={(event) => updateForm("enabled", event.target.checked)}
                  slotProps={{ input: { "aria-label": "是否启用该密钥" } }}
                />
                <Typography sx={{ fontWeight: 800 }}>启用</Typography>
              </Stack>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button disabled={submitting} onClick={onClose} variant="outlined">
            取消
          </Button>
          <Button
            disabled={submitting}
            startIcon={submitting ? <CircularProgress color="inherit" size={16} /> : mode === "edit" ? <Edit3 size={18} /> : <Plus size={18} />}
            type="submit"
            variant="contained"
          >
            {submitLabel}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
