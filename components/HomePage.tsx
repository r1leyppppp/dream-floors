import { ArrowRight, Building2, Compass, MoonStar, PenLine, ShieldCheck, Sparkles, Trophy } from "lucide-react";
import { TaglineReveal } from "./TaglineReveal";
import { Reveal } from "./Reveal";
import { moodTheme } from "@/lib/mood";
import { draftFloorCount, openedFloorCount, slotLabel, vacantSlots } from "@/lib/floors";
import type { AchievementEntry, CommunityBuilding, FloorRecord, User } from "@/lib/types";

interface HomePageProps {
  user: User;
  floors: FloorRecord[];
  community: CommunityBuilding[];
  featured: CommunityBuilding | null;
  achievements: AchievementEntry[];
  onCommunity: () => void;
  onBuilding: () => void;
  onFeatured: (buildingId: string) => void;
  onAchievements: () => void;
}

const PRINCIPLES = [
  {
    icon: MoonStar,
    title: "原梦不被改写",
    body: "物件、人数、先后顺序和最后的感受都会留下来；补写的动作与选择标成「游戏改编」。",
  },
  {
    icon: PenLine,
    title: "整栋楼投稿",
    body: "每个人只编辑自己的楼。整栋投稿、整栋审核，草稿不随楼公开。",
  },
  {
    icon: Compass,
    title: "游玩互不打扰",
    body: "走进别人的梦只记录你自己的选择，作者也看不到你的记录。",
  },
];

export function HomePage({
  user,
  floors,
  community,
  featured,
  achievements,
  onCommunity,
  onBuilding,
  onFeatured,
  onAchievements,
}: HomePageProps) {
  const opened = openedFloorCount(floors);
  const drafts = draftFloorCount(floors);
  const vacancies = vacantSlots(floors).length;
  const unopened = opened + 6;
  const recentOwn = [...floors].sort((a, b) => a.slot - b.slot).slice(0, 3);
  const recentCommunity = community.slice(0, 3);
  const featuredFloors = featured ? [...featured.floors].sort((a, b) => a.slot - b.slot) : [];
  const recentAchievements = achievements.slice(0, 3);

  return (
    <main className="mx-auto w-full max-w-[1180px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <header>
        <p className="eyebrow">梦 · 梦楼社区</p>
        <h1 className="heading-1 hero-title mt-4 max-w-[680px]">
          今晚，电梯停在
          <br />
          哪一层？
        </h1>
        <p className="body-3 mt-5 max-w-[680px] text-[var(--site-muted)]">
          {user.name}，回到自己的楼继续写梦，或走进别人的梦。每一层门的颜色、光线和画面，都由那一场梦决定。
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <span className="chip">{opened} 层已开放</span>
          <span className="chip">未开放 {Math.max(unopened, vacancies + drafts)} 层</span>
          <span className="chip">{community.length} 栋社区梦楼公开</span>
        </div>
      </header>

      {featured ? (
        <Reveal className="mt-8">
          <section
            className="panel border-[var(--site-accent)]/35 p-6 sm:p-7"
            aria-label="主创试玩路线"
          >
            <p className="eyebrow flex items-center gap-2">
              <Sparkles className="size-3.5 text-[var(--site-accent)]" aria-hidden="true" />
              FEATURED · 十层主创梦楼
            </p>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
              <div className="min-w-0">
                <h2 className="heading-4">《醒来之前》 · 从木偶屋走到天亮之前</h2>
                <p className="body-6 mt-2 max-w-[46em] text-[var(--site-muted)]">
                  十层用预先存好的剧情和插画，不调用模型，也不消耗生成额度。木偶屋和操场保留原梦，新增的分岔与路线标成「游戏改编」。前一层留下的线索，会让后面某一层多出一个本来不会出现的选项。
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {featuredFloors.map((floor) => (
                    <span key={floor.id} className="chip">
                      F{String(floor.slot).padStart(2, "0")} · {floor.title}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onFeatured(featured.id)}
                className="btn btn-primary btn-sm shrink-0"
              >
                试玩主创梦楼
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </section>
        </Reveal>
      ) : null}

      <Reveal className="mt-8">
        <section className="grid gap-4 md:grid-cols-2" aria-label="两个入口">
          <button
            type="button"
            onClick={onBuilding}
            className="group panel flex flex-col p-6 text-left transition duration-500 hover:-translate-y-0.5 hover:border-[var(--site-accent)]"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-[var(--site-muted)]">
                <Building2 className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
                MY BUILDING · 我的梦楼
              </span>
              <span className="chip">{floors.length} 层有梦</span>
            </span>

            <span className="heading-4 mt-8 block">回到自己的楼</span>
            <span className="body-6 mt-2 block max-w-[34em] text-[var(--site-muted)]">
              {floors.length > 0
                ? `电梯里有 ${opened} 层已开放、${drafts} 层草稿。写梦、摆放选项、试玩，或把整栋楼送去审核。`
                : "你的楼还空着。01 层的灯，会亮在第一场梦写完之后。"}
            </span>

            <span className="mt-6 block border-t border-[var(--site-border)] pt-4">
              {recentOwn.length > 0 ? (
                <span className="space-y-2">
                  {recentOwn.map((floor) => {
                    const theme = moodTheme(floor.content.mood || floor.content.visualBible);
                    return (
                      <span key={floor.id} className="flex items-center justify-between gap-3 text-xs">
                        <span className="truncate text-[var(--site-muted)]">
                          {slotLabel(floor.slot)} · {floor.content.title}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5" style={{ color: theme.accent }}>
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: theme.accent }} aria-hidden="true" />
                          {theme.name}
                        </span>
                      </span>
                    );
                  })}
                </span>
              ) : (
                <span className="text-xs text-[var(--site-muted)]">还没有梦。第一层可以从 20 字的原梦开始。</span>
              )}
            </span>

            <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--site-accent)]">
              打开我的电梯
              <ArrowRight className="size-4 transition duration-500 group-hover:translate-x-1" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={onCommunity}
            className="group panel flex flex-col p-6 text-left transition duration-500 hover:-translate-y-0.5 hover:border-[var(--site-accent)]"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-[var(--site-muted)]">
                <Compass className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
                COMMUNITY · 社区梦楼
              </span>
              <span className="chip">{community.length} 栋公开</span>
            </span>

            <span className="heading-4 mt-8 block">走进别人的梦</span>
            <span className="body-6 mt-2 block max-w-[34em] text-[var(--site-muted)]">
              每一扇门后是别人整栋的梦。进入那栋楼的电梯，挑一层公开的楼层试玩，选择只记在你自己名下。
            </span>

            <span className="mt-6 block border-t border-[var(--site-border)] pt-4">
              {recentCommunity.length > 0 ? (
                <span className="space-y-2">
                  {recentCommunity.map((building) => (
                    <span key={building.id} className="flex items-center justify-between gap-3 text-xs">
                      <span className="truncate text-[var(--site-muted)]">
                        {building.displayName} · {building.author}
                      </span>
                      <span className="shrink-0 text-[var(--site-muted)]">{building.floorCount} 层</span>
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-xs text-[var(--site-muted)]">还没有公开的楼。整栋楼通过审核后，门牌就会亮起来。</span>
              )}
            </span>

            <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--site-accent)]">
              进入社区大厅
              <ArrowRight className="size-4 transition duration-500 group-hover:translate-x-1" aria-hidden="true" />
            </span>
          </button>
        </section>
      </Reveal>

      <Reveal className="mt-4">
        <section className="panel-quiet p-5" aria-label="我的成就">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow flex items-center gap-2">
                <Trophy className="size-3.5 text-[var(--site-accent)]" aria-hidden="true" />
                MY ACHIEVEMENTS · 我的成就
              </p>
              <p className="body-6 mt-2 max-w-[44em] text-[var(--site-muted)]">
                {recentAchievements.length > 0
                  ? "已经获得的成就会一直留在你的册子里，换设备或重新选择都不会失去。"
                  : "成就只记在你自己名下。走进某个隐藏结局，对应的卡片才会出现。"}
              </p>
            </div>
            <button type="button" onClick={onAchievements} className="btn btn-secondary btn-sm shrink-0">
              打开成就册
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentAchievements.length > 0 ? (
            <ul className="mt-4 grid gap-2 sm:grid-cols-3">
              {recentAchievements.map((item) => (
                <li key={item.key} className="rounded-xl border border-[var(--site-border)] px-3 py-2">
                  <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <span aria-hidden="true">{item.icon || "✦"}</span>
                    <span className="truncate">{item.name}</span>
                  </p>
                  <p className="mt-1 truncate text-[11px] text-[var(--site-muted)]">
                    《{item.buildingName}》· F{String(item.floorSlot).padStart(2, "0")} {item.floorTitle}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </Reveal>

      <TaglineReveal />

      <Reveal>
        <section aria-label="这里的规矩" className="grid gap-4 md:grid-cols-3">
          {PRINCIPLES.map((item) => {
            const Icon = item.icon;
            return (
              <article key={item.title} className="panel-quiet p-5">
                <Icon className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
                <h2 className="heading-6 mt-4">{item.title}</h2>
                <p className="body-6 mt-2 text-[var(--site-muted)]">{item.body}</p>
              </article>
            );
          })}
        </section>
      </Reveal>

      <Reveal>
        <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--site-border)] px-5 py-4">
          <p className="flex items-center gap-2 text-xs text-[var(--site-muted)]">
            <ShieldCheck className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
            只有作者和审核员能看到未公开的楼层；社区里展示的是整栋通过审核的梦楼。
          </p>
          <button type="button" onClick={onBuilding} className="btn btn-secondary btn-sm">
            写下一场梦
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </section>
      </Reveal>
    </main>
  );
}
