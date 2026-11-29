import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Compass, KeyRound, LoaderCircle, MoonStar, Sparkles } from "lucide-react";
import { GenerationSettingsPanel } from "@/components/GenerationSettings";
import { fetchGenerationSettings } from "@/lib/api";
import type { GenerationSettings } from "@/lib/types";

interface ApiSettingsPageProps {
  onBack: () => void;
  onPlay: () => void;
}

export function ApiSettingsPage({ onBack, onPlay }: ApiSettingsPageProps) {
  const [settings, setSettings] = useState<GenerationSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSettings(await fetchGenerationSettings());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有读到 API 状态。");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const textReady = Boolean(settings?.keys.text);

  return (
    <main className="mx-auto w-full max-w-[980px] px-5 pb-16 pt-6 sm:px-8 sm:pt-10">
      <button type="button" onClick={onBack} className="btn btn-ghost btn-sm -ml-2">
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        回到我的梦楼
      </button>

      <header className="mt-6 max-w-[680px]">
        <p className="eyebrow flex items-center gap-2">
          <KeyRound className="size-3.5 text-[var(--site-accent)]" aria-hidden="true" />
          API SETTINGS · 我的 API
        </p>
        <h1 className="heading-2 hero-title mt-3">先配置自己的 API，再开始建楼。</h1>
        <p className="body-3 mt-4 text-[var(--site-muted)]">
          官方版本只使用你自己的模型服务，不提供站点体验额度。文字 Key 是写梦的前提；插画 Key 可以之后再补。已有的楼、草稿和游玩进度都不受影响。
        </p>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]">
        <GenerationSettingsPanel
          settings={settings}
          loading={loading}
          error={error}
          onRefresh={() => void load()}
          onBack={textReady ? onBack : onPlay}
          backLabel={textReady ? "进入我的梦楼" : "先去试玩别人的梦"}
        />

        <aside className="space-y-4">
          <div className="panel-quiet p-5">
            <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">两种 Key 分别做什么</p>
            <ul className="body-6 mt-4 space-y-3 text-[var(--site-muted)]">
              <li>
                <span className="text-foreground">文字 Key（必需）</span>：生成剧情、分支、结局，以及「帮我想选项」。
              </li>
              <li>
                <span className="text-foreground">插画 Key（可选）</span>：生成每一层的三格画面。没有它也能写出完整的文字和分支。
              </li>
              <li>Key 加密保存在服务端，不回显、不写进网页代码，也不会出现在任何页面源码里。</li>
            </ul>
          </div>

          <div className="panel-quiet p-5">
            <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">检测通过之后</p>
            <ol className="body-6 mt-3 space-y-2 text-[var(--site-muted)]">
              <li>1. 点「检测连接」，确认 Key 能连上你选的服务商。</li>
              <li>2. 进入我的梦楼，从 01 层写下第一场梦。</li>
              <li>3. 生成会直接使用这个账号自己的 Key。</li>
            </ol>
          </div>

          <div className="panel-quiet p-5">
            <p className="flex items-center gap-2 text-xs text-[var(--site-muted)]">
              <Sparkles className="size-3.5 text-[var(--site-accent)]" aria-hidden="true" />
              还没准备好 Key？
            </p>
            <p className="body-6 mt-2 text-[var(--site-muted)]">
              可以先去试玩《醒来之前》的十层主创梦楼，不需要任何 Key，也不调用模型。
            </p>
            <button type="button" onClick={onPlay} className="btn btn-secondary btn-sm mt-3">
              <MoonStar className="size-3.5" aria-hidden="true" />
              回到主页，从社区进入
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
            <p className="caption-5 mt-3 flex items-center gap-1.5 text-[var(--site-muted)]">
              <Compass className="size-3" aria-hidden="true" />
              也可以随时从「我的梦楼 → API 设置」回到这一页。
            </p>
          </div>
        </aside>
      </div>

      {loading && !settings ? (
        <p className="mt-6 flex items-center gap-2 text-xs text-[var(--site-muted)]">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          正在读取我的 API 状态…
        </p>
      ) : null}
    </main>
  );
}