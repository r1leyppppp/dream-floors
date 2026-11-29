import { ArrowRight, Building2, LoaderCircle, RefreshCw, Users } from "lucide-react";
import { moodTheme } from "@/lib/mood";
import type { CommunityBuilding } from "@/lib/types";

interface CommunityPageProps {
  buildings: CommunityBuilding[];
  loading: boolean;
  error: string | null;
  onOpen: (buildingId: string) => void;
  onRefresh: () => void;
}

export function CommunityPage({ buildings, loading, error, onOpen, onRefresh }: CommunityPageProps) {
  const floorTotal = buildings.reduce((sum, building) => sum + building.floorCount, 0);

  return (
    <main className="mx-auto w-full max-w-[1180px] px-5 pb-20 pt-10 sm:px-8 sm:pt-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--site-border)] pb-6">
        <div>
          <p className="eyebrow">COMMUNITY · 社区梦楼</p>
          <h1 className="heading-3 mt-3">走进别人的楼</h1>
          <p className="body-6 mt-3 max-w-[36em] text-[var(--site-muted)]">
            整栋楼通过审核后才会出现在这里。进入一栋楼，再从它自己的电梯里挑公开的楼层试玩；选择记录只属于你自己。
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="chip">
            {buildings.length} 栋楼 · {floorTotal} 层公开
          </span>
          <button type="button" onClick={onRefresh} disabled={loading} className="btn btn-secondary btn-sm">
            {loading ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
            刷新
          </button>
        </div>
      </header>

      {error ? (
        <p role="alert" className="notice notice-error mt-6">
          {error}
        </p>
      ) : null}

      {loading && buildings.length === 0 ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((item) => (
            <div key={item} className="panel overflow-hidden">
              <div className="aspect-[16/10] animate-pulse bg-[var(--site-surface-2)]" />
              <div className="space-y-3 p-5">
                <div className="h-3 w-24 animate-pulse rounded-full bg-[var(--site-surface-2)]" />
                <div className="h-5 w-2/3 animate-pulse rounded-full bg-[var(--site-surface-2)]" />
                <div className="h-3 w-1/2 animate-pulse rounded-full bg-[var(--site-surface-2)]" />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {!loading && buildings.length === 0 && !error ? (
        <div className="mt-10 rounded-2xl border border-dashed border-[var(--site-border)] p-10 text-center">
          <Users className="mx-auto size-5 text-[var(--site-muted)]" aria-hidden="true" />
          <h2 className="heading-6 mt-4">还没有公开的楼</h2>
          <p className="body-6 mx-auto mt-2 max-w-[30em] text-[var(--site-muted)]">
            在自己的楼里开放几层梦里，整栋投稿；管理员通过后，这栋楼就会出现在这里。
          </p>
        </div>
      ) : null}

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {buildings.map((building) => {
          const theme = moodTheme(building.mood);
          return (
            <button
              key={building.id}
              type="button"
              onClick={() => onOpen(building.id)}
              className="group panel flex flex-col overflow-hidden text-left transition duration-500 hover:-translate-y-0.5 hover:border-[var(--site-accent)]"
            >
              <div className="relative aspect-[16/10] overflow-hidden border-b border-[var(--site-border)]">
                <img
                  src={building.cover}
                  alt={`${building.displayName}的封面`}
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                />
                <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-[#f2ecdf] backdrop-blur">
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: theme.accent }} aria-hidden="true" />
                  {theme.name}
                </span>
                <span className="absolute right-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-[#f2ecdf] backdrop-blur">
                  {building.floorCount} 层公开
                </span>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <p className="inline-flex items-center gap-1.5 text-xs text-[var(--site-muted)]">
                  <Building2 className="size-3.5" aria-hidden="true" />
                  作者 · {building.author}
                </p>
                <h2 className="heading-6 mt-2">{building.displayName}</h2>

                <div className="mt-4 flex flex-1 flex-col gap-2 border-t border-[var(--site-border)] pt-4">
                  {building.floors.slice(0, 3).map((floor) => (
                    <span key={floor.id} className="flex items-center justify-between gap-3 text-xs">
                      <span className="truncate text-[var(--site-muted)]">
                        {String(floor.slot).padStart(2, "0")} · {floor.title}
                      </span>
                      <span className="shrink-0 text-[var(--site-muted)]">{floor.scenes} 幕</span>
                    </span>
                  ))}
                  {building.floors.length > 3 ? (
                    <span className="text-xs text-[var(--site-muted)]">还有 {building.floors.length - 3} 层公开</span>
                  ) : null}
                </div>

                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--site-accent)]">
                  进入这栋楼的电梯
                  <ArrowRight className="size-4 transition duration-500 group-hover:translate-x-1" aria-hidden="true" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </main>
  );
}
