import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import Typography from "@mui/material/Typography";
import type { OperationNotice } from "../types";
import { getNoticeSeverity } from "../utils";

type FeedbackCenterProps = {
  notice: OperationNotice | null;
  onClose: () => void;
  open: boolean;
};

export const FeedbackCenter = ({ notice, onClose, open }: FeedbackCenterProps) => {
  if (!notice) {
    return null;
  }

  const severity = getNoticeSeverity(notice.kind);
  const role = notice.kind === "error" ? "alert" : "status";
  const ariaLive = notice.kind === "error" ? "assertive" : "polite";

  return (
    <Snackbar
      anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
      autoHideDuration={notice.autoHideMs ?? null}
      key={notice.id}
      onClose={(_event, reason) => {
        if (reason !== "clickaway") {
          onClose();
        }
      }}
      open={open}
    >
      <Alert
        action={
          notice.action ? (
            <Button color="inherit" onClick={notice.action.onClick} size="small">
              {notice.action.label}
            </Button>
          ) : undefined
        }
        aria-live={ariaLive}
        onClose={onClose}
        role={role}
        severity={severity}
        sx={{ alignItems: "center", maxWidth: 520, width: "100%" }}
        variant="filled"
      >
        {notice.title ? (
          <Typography component="span" sx={{ display: "block", fontWeight: 900 }}>
            {notice.title}
          </Typography>
        ) : null}
        <Typography component="span" sx={{ overflowWrap: "anywhere" }}>
          {notice.text}
        </Typography>
      </Alert>
    </Snackbar>
  );
};
