import { ArrowRight, Compass, KeyRound, MoonStar, Sparkles } from "lucide-react";
import type { CommunityBuilding } from "@/lib/types";

interface OnboardingPageProps {
  featured: CommunityBuilding | null;
  onPlay: () => void;
  onBuild: () => void;
  onSkip: () => void;
}

export function OnboardingPage({ featured, onPlay, onBuild, onSkip }: OnboardingPageProps) {
  return (
    <main className="mx-auto w-full max-w-[980px] px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
      <header className="max-w-[680px]">
        <p className="eyebrow flex items-center gap-2">
          <Sparkles className="size-3.5 text-[var(--site-accent)]" aria-hidden="true" />
          WELCOME · 第一次来
        </p>
        <h1 className="heading-2 hero-title mt-3">今晚，想做点什么？</h1>
        <p className="body-3 mt-4 text-[var(--site-muted)]">
          这个页面只出现一次。先去别人的梦里走一走，或者直接开始建自己的楼，都可以；之后也能从「我的梦楼 → API 设置」回来。
        </p>
      </header>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={onPlay}
          className="group panel flex flex-col p-6 text-left transition duration-500 hover:-translate-y-0.5 hover:border-[var(--site-accent)]"
        >
          <span className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-[var(--site-muted)]">
              <MoonStar className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
              PLAY · 去玩别人的梦
            </span>
            <span className="chip">不需要 Key</span>
          </span>
          <span className="heading-4 mt-8 block">先走进《醒来之前》</span>
          <span className="body-6 mt-2 block max-w-[34em] text-[var(--site-muted)]">
            {featured
              ? `${featured.floorCount} 层主创梦楼，从木偶屋走到天亮之前。剧情、插画和隐藏结局都已经写好，不调用模型。`
              : "十层主创梦楼，从木偶屋走到天亮之前。剧情、插画和隐藏结局都已经写好，不调用模型。"}
          </span>
          <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--site-accent)]">
            进入这栋楼的电梯
            <ArrowRight className="size-4 transition duration-500 group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          onClick={onBuild}
          className="group panel flex flex-col p-6 text-left transition duration-500 hover:-translate-y-0.5 hover:border-[var(--site-accent)]"
        >
          <span className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-[var(--site-muted)]">
              <KeyRound className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
              BUILD · 建造我的梦楼
            </span>
            <span className="chip">先配置 API</span>
          </span>
          <span className="heading-4 mt-8 block">写下第一场梦</span>
          <span className="body-6 mt-2 block max-w-[34em] text-[var(--site-muted)]">
            官方版本只使用你自己的 API。先填写并检测文字 Key，才能生成剧情和分支；插画 Key 可以之后再补。
          </span>
          <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--site-accent)]">
            去配置我的 API
            <ArrowRight className="size-4 transition duration-500 group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </button>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--site-border)] px-5 py-4">
        <p className="flex items-center gap-2 text-xs text-[var(--site-muted)]">
          <Compass className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
          也可以先随便看看；已有的内容不会因为跳过而消失。
        </p>
        <button type="button" onClick={onSkip} className="btn btn-secondary btn-sm">
          先随便看看
        </button>
      </div>
    </main>
  );
}