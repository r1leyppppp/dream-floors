import { Award, LoaderCircle, RefreshCw, Sparkles } from "lucide-react";
import type { AchievementEntry } from "@/lib/types";

interface AchievementsPageProps {
  achievements: AchievementEntry[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function dateLabel(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function AchievementsPage({ achievements, loading, error, onRefresh }: AchievementsPageProps) {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <Award className="size-3.5 text-[var(--site-accent)]" aria-hidden="true" />
            Achievements · 我的成就
          </p>
          <h1 className="heading-2 mt-3">从梦里带走的东西</h1>
          <p className="body-3 mt-3 max-w-[680px] text-[var(--site-muted)]">
            成就只记在你自己名下。只有真的走进某个隐藏结局，对应的那一张才会出现在这里。
          </p>
        </div>
        <button type="button" onClick={onRefresh} className="btn btn-secondary btn-sm" disabled={loading}>
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          刷新
        </button>
      </header>

      {error ? (
        <p role="alert" className="notice notice-error mt-6">
          {error}
        </p>
      ) : null}

      {loading && achievements.length === 0 ? (
        <p className="mt-10 flex items-center gap-2 text-sm text-[var(--site-muted)]">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          正在翻阅你的成就册…
        </p>
      ) : achievements.length === 0 ? (
        <section className="panel-quiet mt-8 p-8 text-center">
          <Sparkles className="mx-auto size-5 text-[var(--site-accent)]" aria-hidden="true" />
          <p className="heading-6 mt-4">成就册还是空的</p>
          <p className="body-6 mx-auto mt-2 max-w-[32em] text-[var(--site-muted)]">
            走进社区梦楼，在分岔处做出不一样的选择。走到只有少数人才会到达的那个结局，这里就会多一张卡片。
          </p>
        </section>
      ) : (
        <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {achievements.map((item) => (
            <li key={item.key} className="panel p-4">
              <div className="flex items-start justify-between gap-3">
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-full border border-[var(--site-accent)] text-lg text-[var(--site-accent)]"
                  aria-hidden="true"
                >
                  {item.icon || "✦"}
                </span>
                <span className="chip">已获得</span>
              </div>
              <p className="heading-6 mt-3">{item.name}</p>
              <p className="body-6 mt-1 min-h-[2.5em] text-[var(--site-muted)]">
                {item.description || "这一段路你已经走过了。"}
              </p>
              <p className="mt-3 border-t border-[var(--site-border)] pt-3 text-[11px] leading-5 text-[var(--site-muted)]">
                来自《{item.buildingName}》· F{String(item.floorSlot).padStart(2, "0")} {item.floorTitle}
                {item.unlockedAt ? ` · ${dateLabel(item.unlockedAt)}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}