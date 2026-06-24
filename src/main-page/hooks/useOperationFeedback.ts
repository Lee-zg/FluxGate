import { useCallback, useRef, useState } from "react";
import type { OperationNotice } from "../types";
import { FEEDBACK_INFO_AUTO_HIDE_MS, FEEDBACK_SUCCESS_AUTO_HIDE_MS } from "../utils";

export type NotifyOperationInput = Omit<OperationNotice, "id">;

const resolveAutoHideMs = (notice: NotifyOperationInput) => {
  if (notice.autoHideMs !== undefined) {
    return notice.autoHideMs;
  }

  if (notice.kind === "error") {
    return null;
  }

  return notice.kind === "success" ? FEEDBACK_SUCCESS_AUTO_HIDE_MS : FEEDBACK_INFO_AUTO_HIDE_MS;
};

export const useOperationFeedback = () => {
  const noticeIdRef = useRef(0);
  const [notice, setNotice] = useState<OperationNotice | null>(null);
  const [open, setOpen] = useState(false);

  const notify = useCallback((input: NotifyOperationInput) => {
    noticeIdRef.current += 1;
    setNotice({
      ...input,
      autoHideMs: resolveAutoHideMs(input),
      id: noticeIdRef.current,
    });
    setOpen(true);
  }, []);

  const closeNotice = useCallback(() => {
    setOpen(false);
  }, []);

  const clearNotice = useCallback(() => {
    setNotice(null);
    setOpen(false);
  }, []);

  return {
    clearNotice,
    closeNotice,
    notice,
    notify,
    open,
  };
};
