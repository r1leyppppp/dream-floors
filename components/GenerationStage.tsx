import {
  ArrowLeft,
  Check,
  CircleAlert,
  Image as ImageIcon,
  LoaderCircle,
  PenLine,
  RotateCcw,
  SkipForward,
} from "lucide-react";
import type { FloorRecord, ProviderView } from "@/lib/types";

export type GenerationJobState = "pending" | "running" | "done" | "unpersisted" | "error" | "skipped";

export interface GenerationJob {
  key: string;
  alt: string;
  state: GenerationJobState;
  message?: string;
  src?: string;
}

export interface GenerationStageState {
  floor: FloorRecord;
  jobs: GenerationJob[];
  provider: ProviderView | null;
  running: boolean;
  warning: string | null;
}

interface GenerationStageProps {
  stage: GenerationStageState;
  onEnterEditor: () => void;
  onRetry: (key: string) => void;
  onSkipRemaining: () => void;
  onBack: () => void;
}

const IMAGE_NAMES: Record<string, string> = {
  door: "入口",
  inside: "核心空间",
  after: "收尾",
};

function providerLabel(provider: ProviderView | null) {
  if (!provider) return "我的 API";
  const mock = provider.mock ? " · 本地 mock" : "";
  return `我的 API · ${provider.model || "未标注模型"}${mock}`;
}

function jobLabel(job: GenerationJob) {
  switch (job.state) {
    case "running":
      return "生成中";
    case "done":
      return "生成成功";
    case "unpersisted":
      return "生成成功，未写入";
    case "error":
      return "生成失败";
    case "skipped":
      return "已跳过";
    default:
      return "等待生成";
  }
}

function JobIcon({ state }: { state: GenerationJobState }) {
  if (state === "running") return <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />;
  if (state === "done") return <Check className="size-3.5 text-[var(--site-ok)]" aria-hidden="true" />;
  if (state === "unpersisted") return <CircleAlert className="size-3.5 text-[#e0cf9a]" aria-hidden="true" />;
  if (state === "error") return <CircleAlert className="size-3.5 text-[#e0a991]" aria-hidden="true" />;
  if (state === "skipped") return <SkipForward className="size-3.5 text-[var(--site-muted)]" aria-hidden="true" />;
  return <ImageIcon className="size-3.5 text-[var(--site-muted)]" aria-hidden="true" />;
}

export function GenerationStage({ stage, onEnterEditor, onRetry, onSkipRemaining, onBack }: GenerationStageProps) {
  const { floor, jobs, running, warning } = stage;
  const content = floor.content;
  const done = jobs.filter((job) => job.state === "done" || job.state === "unpersisted").length;
  const failed = jobs.filter((job) => job.state === "error").length;
  const decisions = content.scenes.filter((scene) => scene.choices.length > 0).length;
  const endings = content.scenes.filter((scene) => scene.choices.length === 0).length;

  return (
    <main className="mx-auto w-full max-w-[980px] px-5 pb-20 pt-6 sm:px-8 sm:pt-10">
      <button type="button" onClick={onBack} className="btn btn-ghost btn-sm -ml-2">
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        回到我的梦楼
      </button>

      <header className="mt-6 max-w-[680px]">
        <p className="eyebrow">Story ready · 第 {String(floor.slot).padStart(2, "0")} 层</p>
        <h1 className="heading-3 hero-title mt-3">{content.title || "新的梦"}</h1>
        <p className="body-3 mt-3 text-[var(--site-muted)]">
          故事和分支已经保存成草稿，正在按这一层的氛围接着画关键画面。
        </p>
      </header>

      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="panel-quiet p-4">
          <p className="caption-4 tracking-[0.18em] text-[var(--site-muted)]">文字来源</p>
          <p className="body-4 mt-2 text-foreground">{providerLabel(stage.provider)}</p>
        </div>
        <div className="panel-quiet p-4">
          <p className="caption-4 tracking-[0.18em] text-[var(--site-muted)]">故事</p>
          <p className="body-4 mt-2 text-foreground">
            {content.scenes.length} 个场景 · {decisions} 个分岔 · {endings} 个结局
          </p>
        </div>
        <div className="panel-quiet p-4">
          <p className="caption-4 tracking-[0.18em] text-[var(--site-muted)]">氛围</p>
          <p className="body-5 mt-2 text-foreground">{content.mood || "由模型建议"}</p>
        </div>
      </section>

      {warning ? (
        <div role="status" className="notice mt-4 border-[#5a4a33] bg-[#231c12]/70">
          <p className="body-6 text-[#e0cf9a]">{warning}</p>
        </div>
      ) : null}

      <section className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">Illustrations · 画面</p>
          <p className="caption-4 text-[var(--site-muted)]">
            {running ? `已完成 ${done} / ${jobs.length} 张` : failed > 0 ? `${failed} 张需要重试` : "画面处理完成"}
          </p>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {jobs.map((job) => (
            <article key={job.key} className="panel overflow-hidden">
              <div className="relative aspect-[3/2] bg-[var(--site-surface)]/60">
                {job.src ? (
                  <img src={job.src} alt={job.alt} className="size-full object-cover" />
                ) : (
                  <div className="grid size-full place-items-center px-4 text-center">
                    {job.state === "running" ? (
                      <span className="flex flex-col items-center gap-2 text-xs text-[var(--site-accent)]">
                        <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
                        正在画这一张，通常需要几十秒
                      </span>
                    ) : (
                      <span className="text-xs leading-6 text-[var(--site-muted)]">
                        {job.state === "error" ? "这一张没有完成，其他内容已保留" : "还没有画面"}
                      </span>
                    )}
                  </div>
                )}
                <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] tracking-[0.12em] text-white">
                  {IMAGE_NAMES[job.key] ?? job.key}
                </span>
              </div>
              <div className="p-4">
                <p className="flex items-center gap-2 text-xs text-foreground">
                  <JobIcon state={job.state} />
                  {jobLabel(job)}
                </p>
                {job.message ? (
                  <p className={`mt-2 text-[11px] leading-5 ${job.state === "error" ? "text-[#e0a991]" : "text-[var(--site-muted)]"}`}>
                    {job.message}
                  </p>
                ) : null}
                {job.state === "error" || job.state === "skipped" ? (
                  <button
                    type="button"
                    onClick={() => onRetry(job.key)}
                    disabled={running}
                    className="btn btn-secondary btn-xsm mt-3"
                  >
                    <RotateCcw className="size-3" aria-hidden="true" />
                    只重试这一张
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="mt-7 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onEnterEditor} className="btn btn-primary btn-md">
          <PenLine className="size-4" aria-hidden="true" />
          {running ? "先进入编辑器" : "进入编辑器"}
        </button>
        {running ? (
          <button type="button" onClick={onSkipRemaining} className="btn btn-secondary btn-md">
            <SkipForward className="size-4" aria-hidden="true" />
            跳过剩下的画面
          </button>
        ) : null}
        <p className="caption-4 text-[var(--site-muted)]">
          画面用的是你自己的插画 Key，失败和重试都记在你自己的服务商额度里。
        </p>
      </div>

      <p className="mt-3 body-6 text-[var(--site-muted)]">
        原梦、已经生成的剧情和其他画面都不会因为某张失败而丢失。进入编辑器后，仍可以改写画面提示，或只重画失败的那一张。
        {running ? " 先进入编辑器会停下还没开始的画面，之后可以在编辑器里逐张生成。" : ""}
      </p>
    </main>
  );
}
