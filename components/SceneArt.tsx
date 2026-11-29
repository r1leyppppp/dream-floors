import { useEffect, useState, type ReactNode } from "react";
import { ImageOff, LoaderCircle, RotateCcw, Sparkles } from "lucide-react";
import type { FloorImage } from "@/lib/types";

interface SceneArtProps {
  image?: FloorImage;
  title: string;
  onRetry?: () => void;
  retrying?: boolean;
  compact?: boolean;
  overlay?: ReactNode;
}

const labelText: Record<FloorImage["label"], string> = {
  sample: "内置插画",
  generated: "AI 生成",
  placeholder: "占位图",
};

const EMPTY_IMAGE: FloorImage = { key: "empty", alt: "梦的画面还没有绑定", prompt: "", label: "placeholder" };

export function SceneArt({ image = EMPTY_IMAGE, title, onRetry, retrying = false, compact = false, overlay }: SceneArtProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [image.src]);

  const isPlaceholder = !image.src || failed || image.label === "placeholder";
  const note = retrying ? "正在冲洗这一格画面…" : image.note;

  return (
    <div
      className={`relative overflow-hidden border border-border bg-[#0c0a08] ${
        compact ? "aspect-[3/2] rounded-[calc(var(--site-radius)*0.75)]" : "aspect-[3/2] rounded-[var(--site-radius)]"
      }`}
    >
      {!isPlaceholder ? (
        <img
          src={image.src}
          alt={image.alt}
          className="h-full w-full object-cover"
          style={{ filter: "var(--floor-art-filter, none)" }}
          loading={compact ? "lazy" : "eager"}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="placeholder-art flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
          <div className="mirror-mark" aria-hidden="true" />
          <ImageOff className="size-5 text-[var(--site-accent)]" aria-hidden="true" />
          <div>
            <p className="text-sm tracking-[0.18em] text-[var(--site-fg)]">占位图</p>
            <p className="mt-1 text-xs leading-5 text-[var(--site-muted)]">
              {note || "画面还没有生成。场景文字仍然可以阅读和试玩。"}
            </p>
          </div>
        </div>
      )}

      {overlay}

      <div className="absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[10px] tracking-[0.16em] text-[#e9ddc9] backdrop-blur">
        {image.label === "generated" ? (
          <Sparkles className="size-3" aria-hidden="true" />
        ) : null}
        {retrying ? "生成中" : labelText[image.label]}
      </div>

      {!compact ? (
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 flex items-end justify-between gap-4 p-4 sm:p-5">
          <p
            className="max-w-[75%] rounded-lg bg-black/45 px-2 py-1 font-serif text-sm leading-5 text-[#f1e6d2] sm:text-base"
            style={{ textShadow: "0 1px 10px rgba(0,0,0,0.7)" }}
          >
            {title}
          </p>
          {isPlaceholder && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              disabled={retrying}
              className="pointer-events-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-xs text-[#f1e6d2] transition hover:border-[var(--site-accent)] disabled:cursor-wait disabled:opacity-60"
            >
              {retrying ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="size-3.5" aria-hidden="true" />
              )}
              {retrying ? "重试中" : "重试生成"}
            </button>
          ) : null}
        </div>
      ) : null}

      {retrying ? (
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/35 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-2 text-xs text-[#f1e6d2]">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            正在生成插画
          </div>
        </div>
      ) : null}
    </div>
  );
}
