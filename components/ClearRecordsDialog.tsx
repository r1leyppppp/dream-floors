import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

interface ClearRecordsDialogProps {
  open: boolean;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ClearRecordsDialog({ open, busy, error, onCancel, onConfirm }: ClearRecordsDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 px-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-records-title"
        aria-describedby="clear-records-body"
        className="panel w-full max-w-md p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="clear-records-title" className="heading-6">
            清空这一层的选择记录？
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="关闭"
            className="btn btn-ghost btn-xsm -mr-2 -mt-1"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <p id="clear-records-body" className="body-6 mt-3 text-[var(--site-muted)]">
          清空后，这一层的游玩选择会被删除。你可以重新试玩。
        </p>
        <p className="caption-5 mt-2 text-[var(--site-muted)]">原梦、文字、插画和其他楼层都不会被删除。</p>
        {error ? (
          <p role="alert" className="notice notice-error mt-3 text-xs">
            {error}
          </p>
        ) : null}
        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={busy} className="btn btn-secondary btn-sm">
            取消
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className="btn btn-danger btn-sm">
            {busy ? "正在清空" : "清空记录"}
          </button>
        </div>
      </div>
    </div>
  );
}
