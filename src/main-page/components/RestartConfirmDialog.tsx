import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Power } from "lucide-react";
import { useState } from "react";

type RestartConfirmDialogProps = {
  onClose: () => void;
  onConfirm: () => Promise<void>;
  open: boolean;
};

export const RestartConfirmDialog = ({ onClose, onConfirm, open }: RestartConfirmDialogProps) => {
  const [restarting, setRestarting] = useState(false);

  const handleConfirm = async () => {
    setRestarting(true);
    try {
      await onConfirm();
    } finally {
      setRestarting(false);
    }
  };

  return (
    <Dialog aria-describedby="restart-confirm-description" fullWidth maxWidth="xs" onClose={restarting ? undefined : onClose} open={open}>
      <DialogTitle sx={{ fontWeight: 900 }}>重启 FluxGate？</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ pt: 0.5 }}>
          <Alert severity="warning" variant="outlined">
            重启会关闭当前窗口并重新启动程序。
          </Alert>
          <Typography color="text.secondary" id="restart-confirm-description" sx={{ fontSize: 13 }}>
            请确认当前正在编辑的内容已经保存。此操作通常只在配置变更或程序状态异常时使用。
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button disabled={restarting} onClick={onClose} variant="outlined">
          取消
        </Button>
        <Button color="warning" disabled={restarting} onClick={handleConfirm} startIcon={restarting ? <CircularProgress color="inherit" size={16} /> : <Power size={17} />} variant="contained">
          重启
        </Button>
      </DialogActions>
    </Dialog>
  );
};
