import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";

type ProjectDialogProps = {
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
  open: boolean;
};

export const ProjectDialog = ({ onClose, onCreate, open }: ProjectDialogProps) => {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft("");
      setError("");
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedName = draft.trim();
    if (!normalizedName) {
      setError("项目名称不能为空");
      return;
    }

    setSubmitting(true);
    try {
      await onCreate(normalizedName);
      onClose();
    } catch {
      // 项目创建失败由全局反馈中心展示。
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog fullWidth maxWidth="xs" onClose={submitting ? undefined : onClose} open={open}>
      <Box component="form" noValidate onSubmit={handleSubmit}>
        <DialogTitle sx={{ fontWeight: 900 }}>新建项目</DialogTitle>
        <DialogContent>
          <TextField
            autoComplete="off"
            autoFocus
            error={Boolean(error)}
            fullWidth
            helperText={error || "用于隔离不同项目或客户的密钥"}
            label="项目名称"
            onChange={(event) => {
              setDraft(event.target.value);
              setError("");
            }}
            required
            sx={{ mt: 1 }}
            value={draft}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button disabled={submitting} onClick={onClose} variant="outlined">
            取消
          </Button>
          <Button disabled={submitting} startIcon={submitting ? <CircularProgress color="inherit" size={16} /> : <Plus size={18} />} type="submit" variant="contained">
            创建
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
