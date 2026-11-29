import { useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  LoaderCircle,
  Play,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { moodTheme } from "@/lib/mood";
import type { CommunityBuilding } from "@/lib/types";

interface CommunityBuildingPageProps {
  building: CommunityBuilding;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onPlay: (floorId: string) => void;
  onRefresh: () => void;
}

const PAGE_SIZE = 12;

export function CommunityBuildingPage({
  building,
  loading,
  error,
  onBack,
  onPlay,
  onRefresh,
}: CommunityBuildingPageProps) {
  const [page, setPage] = useState(0);
  const buildingTheme = moodTheme(building.mood);
  const floors = [...building.floors].sort((a, b) => a.slot - b.slot);
  const featured = building.featured === true;
  const pages = Math.max(1, Math.ceil(floors.length / PAGE_SIZE));
  const index = page % pages;

  return (
    <main className="mx-auto w-full max-w-[1180px] px-5 pb-20 pt-8 sm:px-8 sm:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="btn btn-ghost btn-sm">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          回到社区梦楼
        </button>
        <div className="flex items-center gap-3">
          <span className="chip">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            整栋楼已通过审核
          </span>
          <button type="button" onClick={onRefresh} disabled={loading} className="btn btn-secondary btn-sm">
            {loading ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
            刷新
          </button>
        </div>
      </div>

      <header className="mt-7 border-b border-[var(--site-border)] pb-6">
        <p className="eyebrow">COMMUNITY BUILDING · 别人的梦楼</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="heading-3">{building.displayName}</h1>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="chip">作者 · {building.author}</span>
              <span className="chip">{floors.length} 层公开</span>
              <span className="chip">
                <span className="size-1.5 rounded-full" style={{ backgroundColor: buildingTheme.accent }} aria-hidden="true" />
                {buildingTheme.name}
              </span>
            </div>
          </div>
          <p className="body-6 max-w-[36em] text-[var(--site-muted)]">
            这栋楼只公开作者开放并通过审核的楼层。从右边的电梯挑一层进去，你的选择与线索只记在你自己的名下。
          </p>
        </div>
      </header>

      {featured ? (
        <section className="panel mt-6 border-[var(--site-accent)]/35 p-5" aria-label="主创试玩路线">
          <p className="eyebrow">FEATURED · 十层主创梦楼《醒来之前》</p>
          <p className="body-6 mt-2 max-w-[52em] text-[var(--site-muted)]">
            从 01F 木偶屋走到 10F 天亮之前。前面的选择会改变后面某一层的画面、句子，或在分岔处多出一个本来不会出现的选项；有些楼层需要带着别处的线索回去。
            十层都用作者预先存好的剧情和插画，试玩不调用模型，也不消耗生成额度。
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {floors.map((floor) => (
              <button
                key={floor.id}
                type="button"
                onClick={() => onPlay(floor.id)}
                className="btn btn-secondary btn-sm"
              >
                <Play className="size-3.5" aria-hidden="true" />
                F{String(floor.slot).padStart(2, "0")} · {floor.title}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="notice notice-error mt-6">
          {error}
        </p>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 space-y-3" aria-label="公开楼层">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold tracking-[0.22em] text-[var(--site-muted)]">PUBLIC FLOORS · 公开楼层</p>
            <span className="text-xs text-[var(--site-muted)]">电梯在右侧，或直接点一层试玩</span>
          </div>

          {loading && floors.length === 0 ? (
            <div className="space-y-3" aria-hidden="true">
              {[0, 1].map((item) => (
                <div key={item} className="panel h-36 animate-pulse" />
              ))}
            </div>
          ) : null}

          {floors.map((floor) => {
            const theme = moodTheme(floor.mood);
            return (
              <article
                key={floor.id}
                className="panel grid overflow-hidden sm:grid-cols-[200px_minmax(0,1fr)]"
              >
                <div className="relative aspect-[4/3] overflow-hidden border-b border-[var(--site-border)] sm:aspect-auto sm:h-full sm:border-b-0 sm:border-r">
                  <img src={floor.cover} alt={`${floor.title}的封面`} className="h-full w-full object-cover" />
                  <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-xs text-[#f2ecdf] backdrop-blur">
                    {String(floor.slot).padStart(2, "0")}
                  </span>
                </div>
                <div className="p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip">
                      <span className="size-1.5 rounded-full" style={{ backgroundColor: theme.accent }} aria-hidden="true" />
                      氛围 · {theme.name}
                    </span>
                    {featured ? (
                      <span className="chip">
                        F{String(floor.slot).padStart(2, "0")}
                      </span>
                    ) : null}
                    <span className="text-xs text-[var(--site-muted)]">{floor.scenes} 个场景</span>
                  </div>
                  <h2 className="heading-6 mt-3">{floor.title}</h2>
                  <p className="caption-2 mt-1 text-[var(--site-muted)]">{floor.subtitle}</p>
                  <p className="body-6 mt-3 flex items-start gap-2 text-[var(--site-muted)]">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: theme.accent }} aria-hidden="true" />
                    {floor.mood || theme.cue}
                  </p>
                  <button type="button" onClick={() => onPlay(floor.id)} className="btn btn-primary btn-sm mt-4">
                    <Play className="size-3.5" aria-hidden="true" />
                    试玩这一层
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="这栋楼的电梯">
          <div className="elevator-shell mx-auto w-full max-w-[320px]">
            <div className="elevator-face px-4 pb-4 pt-4">
              <div className="flex items-center justify-between border-b border-[var(--site-border)] pb-3">
                <span className="text-xs tracking-[0.24em] text-[var(--site-muted)]">ELEVATOR</span>
                <span className="inline-flex items-center gap-1 text-xs text-[var(--site-muted)]">
                  <ArrowUp className="size-3" aria-hidden="true" />
                  上行
                </span>
              </div>
              <div className="mt-4 flex items-baseline justify-between">
                <div>
                  <p className="text-xs tracking-[0.22em] text-[var(--site-muted)]">PUBLIC</p>
                  <p className="mt-1 font-mono text-4xl leading-none text-foreground">{String(floors.length).padStart(2, "0")}</p>
                </div>
                <p className="text-right text-xs leading-5 text-[var(--site-muted)]">
                  整栋楼
                  <br />
                  已公开
                </p>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">
                {floors.slice(index * PAGE_SIZE, index * PAGE_SIZE + PAGE_SIZE).map((floor) => {
                  const theme = moodTheme(floor.mood);
                  return (
                    <button
                      key={floor.id}
                      type="button"
                      onClick={() => onPlay(floor.id)}
                      aria-label={`进入 ${String(floor.slot).padStart(2, "0")} 层 ${floor.title}`}
                      title={floor.title}
                      className="floor-button floor-button-active"
                    >
                      <span>{String(floor.slot).padStart(2, "0")}</span>
                      <span className="text-[0.625rem] tracking-[0.14em] text-[var(--site-muted)]">PLAY</span>
                      <span className="mt-0.5 size-1 rounded-full" style={{ backgroundColor: theme.accent }} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>

              {pages > 1 ? (
                <div className="mt-3 flex items-center justify-between text-xs text-[var(--site-muted)]">
                  <button
                    type="button"
                    onClick={() => setPage((current) => (current - 1 + pages) % pages)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--site-border)] px-2 py-1 transition hover:border-[var(--site-accent)]"
                  >
                    <ChevronLeft className="size-3" aria-hidden="true" />
                    上一批
                  </button>
                  <span className="font-mono">
                    {index + 1} / {pages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((current) => (current + 1) % pages)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--site-border)] px-2 py-1 transition hover:border-[var(--site-accent)]"
                  >
                    下一批
                    <ChevronRight className="size-3" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              <div className="elevator-doors mt-4" aria-hidden="true">
                <span />
                <span />
              </div>
            </div>
          </div>

          <div className="mx-auto mt-5 max-w-[320px] space-y-3 text-xs leading-5 text-[var(--site-muted)]">
            <p className="flex gap-2">
              <DoorOpen className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              私密草稿和其他未公开楼层不会出现在这栋楼的电梯里。
            </p>
            <p className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              不同访客的存档互相独立；作者也看不到你的选择记录。
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
