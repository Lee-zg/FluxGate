import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Power } from "lucide-react";
import { appLabels } from "../../appCatalog";
import type { AppCatalogEntry } from "../../appCatalog";
import type { SwitchConfirmationState } from "../types";

type SwitchConfirmDialogProps = {
  confirmation: SwitchConfirmationState;
  onCancel: () => void;
  onConfirm: (appEntry?: AppCatalogEntry) => Promise<void>;
  selectedAppEntry?: AppCatalogEntry;
};

export const SwitchConfirmDialog = ({
  confirmation,
  onCancel,
  onConfirm,
  selectedAppEntry,
}: SwitchConfirmDialogProps) => {
  const processNames = confirmation.processState?.process_names.join(", ") ?? "未知进程";
  const appLabel = confirmation.record ? appLabels[confirmation.record.app] : selectedAppEntry?.displayName ?? "目标应用";

  return (
    <Dialog
      aria-describedby="switch-confirm-description"
      fullWidth
      maxWidth="xs"
      onClose={confirmation.closing ? undefined : onCancel}
      open={confirmation.open}
    >
      <DialogTitle sx={{ fontWeight: 900 }}>关闭目标应用后切换？</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ pt: 0.5 }}>
          <Alert severity="warning" variant="outlined">
            {confirmation.processState?.message ?? "检测到目标应用正在运行"}
          </Alert>
          <Box>
            <Typography sx={{ fontWeight: 900 }}>{appLabel}</Typography>
            <Typography color="text.secondary" sx={{ fontSize: 13, overflowWrap: "anywhere" }}>
              进程: {processNames}
            </Typography>
          </Box>
          <Typography color="text.secondary" id="switch-confirm-description" sx={{ fontSize: 13 }}>
            请确认目标应用中的工作已保存。FluxGate 会先请求关闭目标应用，关闭成功后再写入新节点配置。
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button disabled={confirmation.closing} onClick={onCancel} variant="outlined">
          取消
        </Button>
        <Button
          color="warning"
          disabled={confirmation.closing || !confirmation.processState?.can_close}
          onClick={() => {
            void onConfirm(selectedAppEntry);
          }}
          startIcon={confirmation.closing ? <CircularProgress color="inherit" size={16} /> : <Power size={17} />}
          variant="contained"
        >
          {confirmation.closing ? "正在关闭" : "关闭并切换"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
