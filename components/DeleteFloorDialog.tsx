import { useEffect, useRef } from "react";
import { Trash2, X } from "lucide-react";
import { slotLabel } from "@/lib/floors";

interface DeleteFloorDialogProps {
  open: boolean;
  busy: boolean;
  error: string | null;
  slot: number;
  title: string;
  linkageCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteFloorDialog({
  open,
  busy,
  error,
  slot,
  title,
  linkageCount,
  onCancel,
  onConfirm,
}: DeleteFloorDialogProps) {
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

  const floorLabel = `${slotLabel(slot)}F`;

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
        aria-labelledby="delete-floor-title"
        aria-describedby="delete-floor-body"
        className="panel w-full max-w-md p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="delete-floor-title" className="heading-6 flex items-start gap-2">
            <Trash2 className="mt-0.5 size-4 shrink-0 text-[#e0a991]" aria-hidden="true" />
            <span>
              删除 {floorLabel}《{title}》？
            </span>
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
        <p id="delete-floor-body" className="body-6 mt-3 text-[var(--site-muted)]">
          删除后，这场梦的原文、剧情、分支、插画和本层试玩记录将无法恢复。{floorLabel} 会恢复为空层，可以重新写一场梦。
        </p>
        {linkageCount > 0 ? (
          <p className="mt-3 rounded-lg border border-[#6d4238] bg-[var(--site-bg)] px-3 py-2 text-xs leading-5 text-[#e0a991]">
            本楼有 {linkageCount} 条同楼联动引用这一层，删除时会一并移除，避免留下无效入口。
          </p>
        ) : null}
        <p className="caption-5 mt-2 text-[var(--site-muted)]">其他楼层、其他玩家的存档和已获得的成就都不会被删除。</p>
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
            {busy ? "正在删除…" : "确认删除"}
          </button>
        </div>
      </div>
    </div>
  );
}