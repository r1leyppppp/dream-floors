import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { GripVertical } from "lucide-react";

export interface OverlayChoiceItem {
  id: string;
  label: string;
  x?: number;
  y?: number;
}

interface ChoiceOverlayProps {
  choices: OverlayChoiceItem[];
  onPick?: (id: string) => void;
  editable?: boolean;
  onMove?: (id: string, x: number, y: number) => void;
  className?: string;
}

function clamp(value: number): number {
  return Math.min(96, Math.max(4, value));
}

function flyOffsets(x: number | undefined, index: number): { x: string; y: string } {
  if (x !== undefined) {
    return { x: x < 50 ? "-46vw" : "46vw", y: `${index % 2 === 0 ? "-12vh" : "10vh"}` };
  }
  return { x: "0vw", y: "18vh" };
}

export function useNarrowViewport(): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width: 639px)");
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return narrow;
}

export function ChoiceList({ choices, onPick }: { choices: OverlayChoiceItem[]; onPick?: (id: string) => void }) {
  if (choices.length === 0) return null;
  return (
    <div className="mt-4 flex flex-col gap-2">
      {choices.map((choice, index) => (
        <button
          key={choice.id}
          type="button"
          onClick={() => onPick?.(choice.id)}
          style={{ "--choice-delay": `${index * 90}ms` } as CSSProperties}
          className="dream-choice dream-choice-stack dream-choice-stack-mobile"
          aria-label={choice.label}
        >
          <span className="dream-choice-dot" aria-hidden="true" />
          <span className="text-balance">{choice.label}</span>
        </button>
      ))}
    </div>
  );
}

function AnchoredChoice({
  rootRef,
  choice,
  index,
  editable,
  onPick,
  onDragStart,
}: {
  rootRef: RefObject<HTMLDivElement | null>;
  choice: OverlayChoiceItem;
  index: number;
  editable: boolean;
  onPick?: (id: string) => void;
  onDragStart: (event: React.PointerEvent<HTMLButtonElement>, id: string) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const el = ref.current;
    if (!root || !el) return;
    const update = () => {
      const width = root.clientWidth;
      const height = root.clientHeight;
      if (!width || !height) return;
      const pad = 6;
      const halfW = el.offsetWidth / 2;
      const halfH = el.offsetHeight / 2;
      const left = Math.min(
        Math.max(((choice.x ?? 50) / 100) * width, halfW + pad),
        Math.max(halfW + pad, width - halfW - pad),
      );
      const top = Math.min(
        Math.max(((choice.y ?? 50) / 100) * height, halfH + pad),
        Math.max(halfH + pad, height - halfH - pad),
      );
      setPos((current) =>
        current && Math.abs(current.left - left) < 0.5 && Math.abs(current.top - top) < 0.5
          ? current
          : { left, top },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    observer.observe(el);
    return () => observer.disconnect();
  }, [rootRef, choice.x, choice.y]);

  const flight = flyOffsets(choice.x, index);
  const style = {
    left: pos ? `${pos.left}px` : `${choice.x}%`,
    top: pos ? `${pos.top}px` : `${choice.y}%`,
    "--fly-x": flight.x,
    "--fly-y": flight.y,
    "--choice-delay": `${index * 90}ms`,
  } as CSSProperties;

  return (
    <button
      ref={ref}
      type="button"
      onPointerDown={(event) => onDragStart(event, choice.id)}
      onClick={() => {
        if (!editable) onPick?.(choice.id);
      }}
      style={style}
      className={`dream-choice dream-choice-anchored ${editable ? "dream-choice-edit" : ""}`}
      aria-label={editable ? `拖动选项：${choice.label}` : choice.label}
    >
      {editable ? <GripVertical className="size-3 shrink-0 opacity-60" aria-hidden="true" /> : null}
      <span className="dream-choice-dot" aria-hidden="true" />
      <span className="text-balance">{choice.label}</span>
    </button>
  );
}

export function ChoiceOverlay({ choices, onPick, editable = false, onMove, className = "" }: ChoiceOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  function beginDrag(event: React.PointerEvent<HTMLButtonElement>, id: string) {
    if (!editable || !onMove) return;
    const root = rootRef.current;
    if (!root) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = root.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const move = (pointer: PointerEvent) => {
      const x = clamp(((pointer.clientX - rect.left) / rect.width) * 100);
      const y = clamp(((pointer.clientY - rect.top) / rect.height) * 100);
      onMove(id, Math.round(x * 10) / 10, Math.round(y * 10) / 10);
    };
    const finish = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  if (choices.length === 0) return null;

  const anchored = choices.filter((choice) => choice.x !== undefined && choice.y !== undefined);
  const floating = choices.filter((choice) => choice.x === undefined || choice.y === undefined);

  return (
    <div ref={rootRef} className={`absolute inset-0 z-10 ${className}`}>
      {anchored.map((choice, index) => (
        <AnchoredChoice
          key={choice.id}
          rootRef={rootRef}
          choice={choice}
          index={index}
          editable={editable}
          onPick={onPick}
          onDragStart={beginDrag}
        />
      ))}

      {floating.length > 0 ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-2 sm:bottom-4">
          {floating.map((choice, index) => (
            <button
              key={choice.id}
              type="button"
              onPointerDown={(event) => beginDrag(event, choice.id)}
              onClick={() => {
                if (!editable) onPick?.(choice.id);
              }}
              style={{ "--choice-delay": `${(anchored.length + index) * 90}ms` } as CSSProperties}
              className={`dream-choice dream-choice-stack pointer-events-auto ${editable ? "dream-choice-edit" : ""}`}
              aria-label={editable ? `拖动选项：${choice.label}` : choice.label}
            >
              {editable ? <GripVertical className="size-3 shrink-0 opacity-60" aria-hidden="true" /> : null}
              <span className="dream-choice-dot" aria-hidden="true" />
              <span className="text-balance">{choice.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}