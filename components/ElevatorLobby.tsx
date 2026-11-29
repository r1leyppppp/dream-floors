import {
  ArrowUp,
  ChevronRight,
  DoorOpen,
  LockKeyhole,
  PenLine,
  Play,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { DreamFloor } from "@/lib/types";

interface ElevatorLobbyProps {
  floor: DreamFloor;
  choiceCount: number;
  onEnterFloor: () => void;
  onPlay: () => void;
  onNewDream: () => void;
  onRestoreSample: () => void;
  onOpenSample: () => void;
  hasCustomFloor: boolean;
  onOpenCustom: () => void;
}

export function ElevatorLobby({
  floor,
  choiceCount,
  onEnterFloor,
  onPlay,
  onNewDream,
  onRestoreSample,
  onOpenSample,
  hasCustomFloor,
  onOpenCustom,
}: ElevatorLobbyProps) {
  const doorImage = floor.images.door?.src ?? "/images/door.jpg";

  return (
    <main className="relative mx-auto w-full max-w-[1180px] px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
      <header className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-7">
        <div>
          <p className="text-[11px] tracking-[0.42em] text-[var(--site-muted)]">MY BUILDING · 主楼</p>
          <h1 className="mt-2 font-serif text-6xl leading-none tracking-[0.12em] text-foreground sm:text-7xl">
            梦
          </h1>
        </div>
        <div className="max-w-xs text-right text-xs leading-6 text-[var(--site-muted)]">
          <p>每个创作者拥有自己的一栋楼。</p>
          <p>每场梦，是一层。</p>
        </div>
      </header>

      <section className="mt-10 grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
        <div className="flex flex-col">
          <p className="text-[11px] tracking-[0.3em] text-[var(--site-accent)]">FIRST FLOOR · 真实梦境</p>
          <h2 className="mt-4 max-w-xl font-serif text-4xl leading-[1.25] text-foreground sm:text-5xl">
            每场梦，<br />是一层。
          </h2>
          <p className="mt-5 max-w-lg text-sm leading-7 text-[var(--site-muted)] sm:text-base">
            把你的原梦写成文字。它为你在主楼里搭起一层可以走进去的空间：保留梦里的事实与顺序，只补写可以亲手选择的瞬间。
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onEnterFloor}
              className="inline-flex items-center gap-2 rounded-[var(--site-radius)] bg-[var(--site-accent)] px-5 py-3 text-sm font-medium text-[var(--site-on-accent)] transition hover:brightness-110"
            >
              <DoorOpen className="size-4" aria-hidden="true" />
              进入 01 层
            </button>
            <button
              type="button"
              onClick={onPlay}
              className="inline-flex items-center gap-2 rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/60 px-5 py-3 text-sm text-foreground transition hover:border-[var(--site-accent)]"
            >
              <Play className="size-4" aria-hidden="true" />
              直接试玩
            </button>
            <button
              type="button"
              onClick={onNewDream}
              className="inline-flex items-center gap-2 rounded-[var(--site-radius)] px-4 py-3 text-sm text-[var(--site-muted)] transition hover:text-foreground"
            >
              <PenLine className="size-4" aria-hidden="true" />
              写下新梦
            </button>
          </div>

          <div className="mt-10 overflow-hidden rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/55">
            <div className="relative aspect-[16/9] overflow-hidden">
              <img
                src={doorImage}
                alt="主楼 01 层的木屋门口"
                className="h-full w-full object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b0907] via-[#0b0907]/10 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 flex flex-wrap items-end justify-between gap-3 p-5">
                <div>
                  <p className="text-[10px] tracking-[0.24em] text-[#e1c99e]">
                    FLOOR 01 · {floor.sample ? "内置样例" : "我的生成"}
                  </p>
                  <h3 className="mt-1 font-serif text-2xl text-[#f4e9d5]">{floor.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={onEnterFloor}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-xs text-[#f4e9d5] backdrop-blur transition hover:border-[#e1c99e]"
                >
                  进入这一层
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 divide-x divide-border border-t border-border text-center">
              <div className="px-3 py-4">
                <p className="text-lg text-foreground">{floor.facts.length}</p>
                <p className="mt-1 text-[10px] tracking-[0.16em] text-[var(--site-muted)]">原梦事实</p>
              </div>
              <div className="px-3 py-4">
                <p className="text-lg text-foreground">{floor.scenes.length}</p>
                <p className="mt-1 text-[10px] tracking-[0.16em] text-[var(--site-muted)]">场景</p>
              </div>
              <div className="px-3 py-4">
                <p className="text-lg text-foreground">{choiceCount}</p>
                <p className="mt-1 text-[10px] tracking-[0.16em] text-[var(--site-muted)]">已记录选择</p>
              </div>
            </div>
          </div>

          {!floor.sample ? (
            <button
              type="button"
              onClick={onRestoreSample}
              className="mt-5 inline-flex w-fit items-center gap-2 text-xs text-[var(--site-muted)] transition hover:text-foreground"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              换回内置样例《木偶屋》
            </button>
          ) : (
            <div className="mt-5 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={onOpenSample}
                className="inline-flex w-fit items-center gap-2 text-xs text-[var(--site-muted)] transition hover:text-foreground"
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                样例可直接试玩，不需要模型
              </button>
              {hasCustomFloor ? (
                <button
                  type="button"
                  onClick={onOpenCustom}
                  className="inline-flex w-fit items-center gap-2 text-xs text-[var(--site-muted)] transition hover:text-foreground"
                >
                  <DoorOpen className="size-3.5" aria-hidden="true" />
                  回到我生成的楼层
                </button>
              ) : null}
            </div>
          )}
        </div>

        <div className="relative">
          <div className="elevator-shell mx-auto w-full max-w-[360px] rounded-[calc(var(--site-radius)*1.5)] p-3 sm:p-4">
            <div className="elevator-face rounded-[var(--site-radius)] px-5 pb-5 pt-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-[10px] tracking-[0.24em] text-[#d9c6a4]/70">ELEVATOR</span>
                <span className="inline-flex items-center gap-1 text-[10px] tracking-[0.14em] text-[#d9c6a4]/70">
                  <ArrowUp className="size-3" aria-hidden="true" />
                  上行
                </span>
              </div>

              <div className="mt-5 flex items-baseline justify-between">
                <div>
                  <p className="text-[10px] tracking-[0.22em] text-[#d9c6a4]/55">CURRENT</p>
                  <p className="mt-1 font-mono text-5xl leading-none text-[#f2dfbd]">01</p>
                </div>
                <div className="text-right text-[10px] leading-5 text-[#d9c6a4]/55">
                  <p>我的主楼</p>
                  <p>共 1 层开放</p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-2">
                {[3, 2].map((number) => (
                  <button
                    key={number}
                    type="button"
                    disabled
                    aria-label={`${String(number).padStart(2, "0")} 层未开放`}
                    className="floor-button cursor-not-allowed opacity-45"
                  >
                    <LockKeyhole className="size-3" aria-hidden="true" />
                    <span>{String(number).padStart(2, "0")}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onEnterFloor}
                  aria-label="进入 01 层"
                  className="floor-button floor-button-active"
                >
                  <span>01</span>
                  <span className="text-[8px] tracking-[0.14em]">OPEN</span>
                </button>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-[10px] tracking-[0.14em] text-[#d9c6a4]/60">
                <span>仅首层开放</span>
                <span>FLOOR 01</span>
              </div>

              <div className="elevator-doors mt-5" aria-hidden="true">
                <span />
                <span />
              </div>
            </div>
          </div>

          <div className="mx-auto mt-5 max-w-[360px] space-y-3 text-xs leading-6 text-[var(--site-muted)]">
            <p className="flex gap-2">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-[var(--site-accent)]" />
              同一栋楼里的梦会互相影响；不同创作者的楼彼此独立。
            </p>
            <p className="flex gap-2">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-[var(--site-accent)]" />
              这一层已经能记录你做过的选择，留给以后同楼的梦。
            </p>
          </div>
        </div>
      </section>

      <footer className="mt-14 border-t border-border pt-5 text-[11px] leading-6 text-[var(--site-muted)]">
        原梦与试玩记录只留在这台设备的浏览器里。生成新楼层时，梦的文字会发送到服务端配置的模型；插画提示会发送到图片服务。
      </footer>
    </main>
  );
}
