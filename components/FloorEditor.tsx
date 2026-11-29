import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Eye,
  LoaderCircle,
  LocateFixed,
  PenLine,
  Play,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { SceneArt } from "./SceneArt";
import { ChoiceOverlay } from "./ChoiceOverlay";
import { fetchGenerationSettings, generateImage, statusLabel } from "@/lib/api";
import { uniqueId } from "@/lib/ids";
import { moodTheme, moodVars } from "@/lib/mood";
import { validateFloorContent } from "@/lib/validation";
import type {
  AchievementDef,
  Choice,
  DreamFloor,
  FloorRecord,
  GenerationSettings,
  Scene,
} from "@/lib/types";

interface FloorEditorProps {
  floor: FloorRecord;
  onBack: () => void;
  onSave: (content: DreamFloor) => Promise<void>;
  onPlaytest: (content: DreamFloor) => Promise<void>;
  onSetStatus: (status: "open" | "submit", content: DreamFloor) => Promise<void>;
}

export function FloorEditor({ floor, onBack, onSave, onPlaytest, onSetStatus }: FloorEditorProps) {
  const [draft, setDraft] = useState<DreamFloor>(floor.content);
  const [selectedId, setSelectedId] = useState(floor.content.scenes[0]?.id ?? "");
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [retrying, setRetrying] = useState<Record<string, boolean>>({});
  const [retryErrors, setRetryErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageNotice, setImageNotice] = useState("");
  const [settings, setSettings] = useState<GenerationSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      setSettings(await fetchGenerationSettings());
    } catch {
      /* 读不到 Key 状态时不挡住编辑，生成时会再校验 */
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const imageKey = settings?.keys.image ?? null;
  const imageSourceLine = !settings
    ? settingsLoading
      ? "插画 Key：正在读取…"
      : "插画 Key：没有读到状态。"
    : imageKey
      ? `插画 Key：我的 API · ${settings.providers.find((provider) => provider.id === imageKey.provider)?.name ?? "已配置"}。`
      : "插画 Key：未配置。文字、分支和占位图会照常保存。";
  const imageRetryBlocked = !settings || !imageKey || !settings.keyStorageReady;
  const [confirmingSceneDelete, setConfirmingSceneDelete] = useState<string | null>(null);
  const [stageWidth, setStageWidth] = useState<"wide" | "phone">("wide");

  useEffect(() => {
    setDraft(floor.content);
    setSelectedId(floor.content.scenes[0]?.id ?? "");
  }, [floor]);

  const locked = !(floor.status === "draft" || floor.status === "open" || floor.status === "rejected");
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(floor.content), [draft, floor.content]);
  const issues = useMemo(() => validateFloorContent(draft), [draft]);
  const selected = draft.scenes.find((scene) => scene.id === selectedId) ?? draft.scenes[0];
  const imageKeys = Object.keys(draft.images);
  const moodPalette = moodTheme(draft.mood || draft.visualBible);
  const moodStyle = moodVars(moodPalette) as CSSProperties;

  function patch(patchValue: Partial<DreamFloor>) {
    setDraft((current) => ({ ...current, ...patchValue }));
    setNotice("");
  }

  function updateScene(sceneId: string, scenePatch: Partial<Scene>) {
    patch({
      scenes: draft.scenes.map((scene) => (scene.id === sceneId ? { ...scene, ...scenePatch } : scene)),
    });
  }

  function updateChoice(sceneId: string, choiceId: string, choicePatch: Partial<Choice>) {
    patch({
      scenes: draft.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              choices: scene.choices.map((choice) =>
                choice.id === choiceId ? { ...choice, ...choicePatch } : choice,
              ),
            }
          : scene,
      ),
    });
  }

  function updateImage(key: string, imagePatch: Partial<DreamFloor["images"][string]>) {
    const image = draft.images[key];
    if (!image) return;
    patch({ images: { ...draft.images, [key]: { ...image, ...imagePatch } } });
  }

  const achievements = draft.achievements ?? [];
  const endingScenes = draft.scenes.filter((scene) => scene.choices.length === 0);
  const achievementForEnding = (sceneId: string) =>
    achievements.find((item) => item.endingSceneId === sceneId);

  function updateAchievement(id: string, achievementPatch: Partial<AchievementDef>) {
    patch({
      achievements: achievements.map((item) =>
        item.id === id ? { ...item, ...achievementPatch } : item,
      ),
    });
  }

  function bindAchievement(sceneId: string) {
    if (achievements.length >= 12 || achievementForEnding(sceneId)) return;
    patch({
      achievements: [
        ...achievements,
        {
          id: uniqueId("ach"),
          endingSceneId: sceneId,
          name: "新的成就",
          icon: "✦",
          description: "",
        },
      ],
    });
  }

  function unbindAchievement(id: string) {
    patch({ achievements: achievements.filter((item) => item.id !== id) });
  }

  function addScene() {
    const scene: Scene = {
      id: uniqueId("s"),
      title: "新场景",
      text: "",
      imageKey: imageKeys.includes("inside") ? "inside" : imageKeys[0] ?? "door",
      adapted: true,
      sourceFacts: [],
      choices: [],
    };
    patch({ scenes: [...draft.scenes, scene] });
    setSelectedId(scene.id);
    setMode("edit");
  }

  function deleteScene(sceneId: string) {
    if (confirmingSceneDelete !== sceneId) {
      setConfirmingSceneDelete(sceneId);
      window.setTimeout(() => setConfirmingSceneDelete((current) => (current === sceneId ? null : current)), 3000);
      return;
    }
    const remaining = draft.scenes.filter((scene) => scene.id !== sceneId);
    if (remaining.length === 0) return;
    patch({ scenes: remaining });
    if (selectedId === sceneId) setSelectedId(remaining[0].id);
    setConfirmingSceneDelete(null);
  }

  function addChoice() {
    if (!selected) return;
    const target = draft.scenes.find((scene) => scene.id !== selected.id) ?? selected;
    updateScene(selected.id, {
      choices: [
        ...selected.choices,
        {
          id: uniqueId("c"),
          label: "继续往前走",
          consequence: "你往前一步，周围的声音变了。",
          next: target.id,
          adapted: true,
        },
      ],
    });
  }

  function deleteChoice(choiceId: string) {
    if (!selected) return;
    updateScene(selected.id, { choices: selected.choices.filter((choice) => choice.id !== choiceId) });
  }

  async function run(task: () => Promise<void>) {
    setError(null);
    try {
      await task();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "这次没有完成，请再试一次。");
    }
  }

  async function save() {
    setSaving(true);
    await run(async () => {
      await onSave(draft);
      setNotice("已保存到服务端");
    });
    setSaving(false);
  }

  async function saveAndPlay() {
    setSaving(true);
    await run(async () => {
      await onPlaytest(draft);
    });
    setSaving(false);
  }

  async function changeStatus(status: "open" | "submit") {
    if (issues.length > 0) {
      setError(`还不能${status === "open" ? "开放" : "投稿"}：${issues[0]}`);
      return;
    }
    setStatusBusy(true);
    await run(async () => {
      await onSetStatus(status, draft);
      setNotice(status === "open" ? "这一层已开放，下次整栋投稿时会一起送去审核" : "已投稿，等待管理员审核");
    });
    setStatusBusy(false);
  }

  async function retryImage(key: string) {
    const image = draft.images[key];
    if (!image?.prompt.trim()) {
      setImageError("这张图没有可用的画面提示，暂时无法生成。");
      return;
    }
    if (imageRetryBlocked) {
      setImageError(
        settings && !settings.keyStorageReady
          ? "站点还没有完成 Key 加密配置（缺少 MENG_KEY_SECRET），暂时生成不了插画；文字、分支和占位图已经保存。"
          : "还没有保存插画 Key。先在「我的梦楼 → API 设置」里配置插画 Key，再回来重画这一张；文字、分支和占位图已经保存。",
      );
      return;
    }
    setRetrying((current) => ({ ...current, [key]: true }));
    setRetryErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    setImageError(null);
    setImageNotice("");
    setError(null);
    try {
      if (dirty) {
        await onSave(draft);
        setNotice("已保存氛围与画面提示，正在生成插画");
      }
      const result = await generateImage(floor.id, key);
      const src = result.src;
      const tooLarge = src.length > 250_000;
      const nextImages = {
        ...draft.images,
        [key]: {
          ...draft.images[key],
          src: tooLarge ? undefined : src,
          label: tooLarge ? ("placeholder" as const) : ("generated" as const),
          note: tooLarge
            ? "画面已生成，但体积较大，只在这台设备上预览；保存时不写入服务端。"
            : result.provider?.mock
              ? "本地 mock 测试画面，不是真实模型。"
              : undefined,
        },
      };
      patch({ images: nextImages });
      if (!tooLarge) {
        try {
          await onSave({ ...draft, images: nextImages });
          setNotice("画面已生成并写入这一层");
        } catch (caught) {
          setRetryErrors((current) => ({
            ...current,
            [key]: `画面已生成，但保存失败：${caught instanceof Error ? caught.message : "请再试一次"}`,
          }));
        }
      }
      setImageNotice(result.provider?.mock ? "画面已更新（本地 mock 测试画面）。" : "画面已更新，用的是你自己的插画 Key。");
      void loadSettings();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "这张画面没有生成完成。";
      setImageError(message);
      setRetryErrors((current) => ({ ...current, [key]: message }));
      void loadSettings();
    } finally {
      setRetrying((current) => ({ ...current, [key]: false }));
    }
  }

  if (!selected) return null;

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-20 pt-6 sm:px-8 sm:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs text-[var(--site-muted)] transition hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          回到我的梦楼
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-[11px] ${dirty ? "text-[var(--site-accent)]" : "text-[var(--site-muted)]"}`}>
            {dirty ? "有未保存的修改" : notice || "已保存到服务端"}
          </span>
          {!locked ? (
            <button
              type="button"
              onClick={save}
              disabled={saving || !dirty}
              className="inline-flex items-center gap-2 rounded-[var(--site-radius)] border border-border px-4 py-2 text-xs text-foreground transition hover:border-[var(--site-accent)] disabled:opacity-50"
            >
              {saving ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <Save className="size-3.5" aria-hidden="true" />}
              保存
            </button>
          ) : null}
          <button
            type="button"
            onClick={saveAndPlay}
            disabled={saving || statusBusy || locked}
            className="inline-flex items-center gap-2 rounded-[var(--site-radius)] bg-[var(--site-accent)] px-4 py-2 text-xs font-medium text-[var(--site-on-accent)] transition hover:brightness-110 disabled:opacity-50"
          >
            <Play className="size-3.5" aria-hidden="true" />
            试玩这一层
          </button>
        </div>
      </div>

      <header className="mt-7 grid gap-6 border-b border-border pb-7 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-[11px] tracking-[0.3em] text-[var(--site-accent)]">
            <span>FLOOR {String(floor.slot).padStart(2, "0")}</span>
            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] tracking-[0.12em] ${
              floor.status === "approved"
                ? "border-[var(--site-accent)]/60 text-[var(--site-accent)]"
                : "border-border text-[var(--site-muted)]"
            }`}>
              {statusLabel(floor.status)}
            </span>
          </p>
          <input
            value={draft.title}
            onChange={(event) => patch({ title: event.target.value })}
            disabled={locked}
            aria-label="楼层标题"
            className="mt-3 w-full border-none bg-transparent font-serif text-4xl leading-tight text-foreground outline-none disabled:opacity-70 sm:text-5xl"
          />
          <input
            value={draft.subtitle}
            onChange={(event) => patch({ subtitle: event.target.value })}
            disabled={locked}
            aria-label="楼层副标题"
            className="mt-2 w-full border-none bg-transparent text-xs tracking-[0.16em] text-[var(--site-muted)] outline-none disabled:opacity-70"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px] tracking-[0.14em] text-[var(--site-muted)]">
          <span className="rounded-full border border-border px-3 py-1.5">{draft.facts.length} 条原梦事实</span>
          <span className="rounded-full border border-border px-3 py-1.5">{draft.scenes.length} 个场景</span>
          <span className={`rounded-full border px-3 py-1.5 ${issues.length === 0 ? "border-border" : "border-[#6d4238] text-[#e0a991]"}`}>
            {issues.length === 0 ? "没有断头路" : `${issues.length} 个待修问题`}
          </span>
        </div>
      </header>

      <section className="mt-5 grid gap-4 rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/35 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div>
          <label htmlFor="floor-mood" className="text-[10px] tracking-[0.2em] text-[var(--site-muted)]">
            楼层氛围 · 选填
          </label>
          <input
            id="floor-mood"
            value={draft.mood ?? ""}
            onChange={(event) => patch({ mood: event.target.value })}
            disabled={locked}
            maxLength={60}
            placeholder="例如：温暖但有点不真实"
            className="mt-2 w-full rounded-[var(--site-radius)] border border-border bg-background/40 px-3 py-2.5 font-serif text-sm text-foreground outline-none transition placeholder:text-[var(--site-muted)]/55 focus:border-[var(--site-accent)] disabled:opacity-60"
          />
          <p className="mt-2 text-[10px] leading-5 text-[var(--site-muted)]">
            留空时由模型按原梦建议。你改这一行时，下面的画面与「预览」会立即套用对应主题；保存后，试玩、梦醒和重新生成的插画都用这一版氛围。
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-[var(--site-radius)] border border-border px-3 py-2.5">
          <span className="flex gap-1" aria-hidden="true">
            {[moodPalette.bg, moodPalette.surface, moodPalette.accent, moodPalette.fg].map((color, index) => (
              <span
                key={`${color}-${index}`}
                className="size-4 rounded-full border border-white/15"
                style={{ backgroundColor: color }}
              />
            ))}
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] text-foreground">{moodPalette.name}</span>
            <span className="block text-[9px] tracking-[0.08em] text-[var(--site-muted)]">{moodPalette.cue}</span>
          </span>
        </div>
      </section>

      <section className="mt-5 flex flex-wrap items-center gap-3">
        {floor.status === "draft" || floor.status === "rejected" ? (
          <button
            type="button"
            onClick={() => changeStatus("open")}
            disabled={statusBusy}
            className="inline-flex items-center gap-2 rounded-[var(--site-radius)] border border-border px-4 py-2 text-xs text-foreground transition hover:border-[var(--site-accent)] disabled:opacity-50"
          >
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            设为开放
          </button>
        ) : null}
        <span className="inline-flex items-center gap-1.5 text-[10px] leading-5 text-[var(--site-muted)]">
          <Send className="size-3" aria-hidden="true" />
          开放表示愿意让这一层随整栋楼投稿；草稿不会随楼公开，但仍算未开放楼层。
        </span>
      </section>

      <section className="mt-3 text-[10px] leading-5 text-[var(--site-muted)]">
        整栋楼的投稿、撤回与同楼联动都在「我的梦楼」里处理：联动可以选另一层的一条选择作为触发，再选这一层的某一幕，替换画面、加一句、放一段声音或补一个额外选项。
      </section>

      {floor.reviewNote ? (
        <p className="mt-4 rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/40 px-4 py-3 text-xs leading-6 text-[var(--site-muted)]">
          审核意见：{floor.reviewNote}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 rounded-[var(--site-radius)] border border-[#7d4a3b] bg-[#2a1712] px-4 py-3 text-xs leading-6 text-[#f1d7c9]">
          {error}
        </p>
      ) : null}

      {issues.length > 0 ? (
        <div className="mt-4 rounded-[var(--site-radius)] border border-[#5a4a33] bg-[#231c12]/70 px-4 py-3">
          <p className="flex items-center gap-2 text-[11px] text-[#e0cf9a]">
            <AlertTriangle className="size-3.5" aria-hidden="true" />
            开放和投稿前需要先修好这些：
          </p>
          <ul className="mt-2 space-y-1 text-[11px] leading-5 text-[#d8c8ac]">
            {issues.slice(0, 5).map((issue) => (
              <li key={issue}>· {issue}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="mt-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">Illustrations · 画面</p>
          <p className="caption-5 text-[var(--site-muted)]">三格画面共用同一空间布局。改写提示后，可以单独重画其中一格。</p>
        </div>

        <div className="panel p-4">
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <p className="caption-3 text-[var(--site-muted)]">{imageSourceLine}</p>
            {settingsLoading ? (
              <span className="flex items-center gap-1.5 caption-5 text-[var(--site-muted)]">
                <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                正在读取
              </span>
            ) : null}
          </div>
          <p className="field-help mt-2">
            插画 Key 在「我的梦楼 → API 设置」里管理，只提交给服务端，不会出现在网页代码里。没有 Key 时，文字和占位图照常保留。
          </p>
          {imageError ? (
            <div role="alert" className="notice notice-error mt-3">
              <p className="body-6">{imageError}</p>
              {imageRetryBlocked ? (
                <p className="caption-5 mt-2">配好插画 Key 后，再点这张画面重试；已有的文字、分支与占位图不会丢。</p>
              ) : null}
            </div>
          ) : null}
          {imageNotice ? <p className="mt-2 text-xs leading-5 text-[var(--site-ok)]">{imageNotice}</p> : null}
        </div>

        <div className="grid gap-2 lg:grid-cols-3">
          {Object.values(draft.images).map((image) => (
            <details
              key={image.key}
              className="rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/35 p-3"
            >
              <summary className="cursor-pointer list-none">
                <span className="inline-flex flex-wrap items-center gap-2 text-[11px] text-[var(--site-muted)]">
                  {retrying[image.key] ? (
                    <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                  ) : image.src && image.label !== "placeholder" ? (
                    <Check className="size-3 text-[var(--site-accent)]" aria-hidden="true" />
                  ) : (
                    <RotateCcw className="size-3 text-[#d49b6a]" aria-hidden="true" />
                  )}
                  <span className="font-mono text-[10px]">{image.key}</span>
                  <span>
                    {retrying[image.key]
                      ? "生成中"
                      : image.src && image.label !== "placeholder"
                        ? image.label === "sample"
                          ? "内置画面"
                          : "已生成"
                        : "占位图"}
                  </span>
                </span>
              </summary>

              <div className="mt-3 space-y-2.5">
                <label className="block text-[10px] text-[var(--site-muted)]">
                  画面描述（读屏与审核用）
                  <input
                    value={image.alt}
                    onChange={(event) => updateImage(image.key, { alt: event.target.value })}
                    disabled={locked}
                    className="mt-1 w-full rounded-[calc(var(--site-radius)*0.7)] border border-border bg-background/40 px-2.5 py-1.5 text-[11px] text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                  />
                </label>
                <label className="block text-[10px] text-[var(--site-muted)]">
                  画面提示
                  <textarea
                    value={image.prompt}
                    onChange={(event) => updateImage(image.key, { prompt: event.target.value })}
                    disabled={locked}
                    rows={4}
                    className="mt-1 w-full resize-y rounded-[calc(var(--site-radius)*0.7)] border border-border bg-background/40 px-2.5 py-2 text-[11px] leading-5 text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                  />
                </label>
                {retryErrors[image.key] ? (
                  <p role="alert" className="rounded-[calc(var(--site-radius)*0.7)] border border-[#7d4a3b] bg-[#2a1712] px-2.5 py-2 text-[10px] leading-5 text-[#f1d7c9]">
                    {retryErrors[image.key]}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => retryImage(image.key)}
                  disabled={locked || retrying[image.key] || !image.prompt.trim() || imageRetryBlocked}
                  className="btn btn-secondary btn-xsm w-full"
                >
                  {retrying[image.key] ? (
                    <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <RotateCcw className="size-3" aria-hidden="true" />
                  )}
                  {retrying[image.key]
                    ? "这一张正在生成"
                    : image.src && image.label !== "placeholder"
                      ? "重新生成这张"
                      : retryErrors[image.key]
                        ? "只重试这一张"
                        : "生成这张画面"}
                </button>
              </div>
            </details>
          ))}
        </div>
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside>
          <div className="flex items-center justify-between">
            <p className="text-[11px] tracking-[0.22em] text-[var(--site-muted)]">SCENES · 场景</p>
            <button
              type="button"
              onClick={addScene}
              disabled={locked}
              className="inline-flex items-center gap-1 text-[10px] text-[var(--site-accent)] transition hover:brightness-110 disabled:opacity-40"
            >
              <Plus className="size-3" aria-hidden="true" />
              新增场景
            </button>
          </div>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
            {draft.scenes.map((scene, index) => {
              const active = scene.id === selected.id;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => setSelectedId(scene.id)}
                  className={`min-w-[200px] shrink-0 rounded-[var(--site-radius)] border p-3 text-left transition lg:min-w-0 ${
                    active
                      ? "border-[var(--site-accent)] bg-[var(--site-accent)]/10"
                      : "border-border bg-[var(--site-surface)]/30 hover:border-[var(--site-muted)]"
                  }`}
                >
                  <span className="text-[9px] tracking-[0.18em] text-[var(--site-muted)]">
                    {String(index + 1).padStart(2, "0")} · {scene.choices.length === 0 ? "结局" : `${scene.choices.length} 个选择`}
                  </span>
                  <span className="mt-1 block font-serif text-sm leading-5 text-foreground">{scene.title}</span>
                  <span
                    className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[9px] tracking-[0.12em] ${
                      scene.adapted ? "bg-[#3a2a1c] text-[#e0c294]" : "bg-[#1d2a28] text-[#a9c3b8]"
                    }`}
                  >
                    {scene.adapted ? "游戏改编" : "原梦场景"}
                  </span>
                </button>
              );
            })}
          </div>

          <details className="mt-5 rounded-[var(--site-radius)] border border-border p-4">
            <summary className="cursor-pointer text-xs text-[var(--site-muted)]">原梦全文</summary>
            <p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-[var(--site-muted)]">{draft.sourceDream}</p>
          </details>

          <div className="mt-5 rounded-[var(--site-radius)] border border-border p-4">
            <p className="text-[11px] tracking-[0.18em] text-[var(--site-accent)]">游戏改编说明</p>
            <ul className="mt-3 space-y-2 text-[11px] leading-5 text-[var(--site-muted)]">
              {draft.adaptationNotes.map((note) => (
                <li key={note} className="flex gap-2">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-[var(--site-accent)]" />
                  {note}
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => deleteScene(selected.id)}
            disabled={locked || draft.scenes.length <= 1}
            className="mt-5 inline-flex items-center gap-2 text-[11px] text-[var(--site-muted)] transition hover:text-[#e0a991] disabled:opacity-40"
          >
            <Trash2 className="size-3" aria-hidden="true" />
            {confirmingSceneDelete === selected.id ? "再点一次，确认删除这一场" : "删除这一场"}
          </button>
        </aside>

        <section className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-full border border-border p-1">
              <button
                type="button"
                onClick={() => setMode("edit")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition ${
                  mode === "edit" ? "bg-[var(--site-accent)] text-[var(--site-on-accent)]" : "text-[var(--site-muted)]"
                }`}
              >
                <PenLine className="size-3" aria-hidden="true" />
                编辑
              </button>
              <button
                type="button"
                onClick={() => setMode("preview")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition ${
                  mode === "preview" ? "bg-[var(--site-accent)] text-[var(--site-on-accent)]" : "text-[var(--site-muted)]"
                }`}
              >
                <Eye className="size-3" aria-hidden="true" />
                预览
              </button>
            </div>
            <div className="inline-flex rounded-full border border-border p-1">
              <button
                type="button"
                onClick={() => setStageWidth("wide")}
                className={`rounded-full px-3 py-1.5 text-[11px] transition ${
                  stageWidth === "wide" ? "bg-[var(--site-surface)] text-foreground" : "text-[var(--site-muted)]"
                }`}
              >
                宽画面
              </button>
              <button
                type="button"
                onClick={() => setStageWidth("phone")}
                className={`rounded-full px-3 py-1.5 text-[11px] transition ${
                  stageWidth === "phone" ? "bg-[var(--site-surface)] text-foreground" : "text-[var(--site-muted)]"
                }`}
              >
                手机 390px
              </button>
            </div>
            <span className="text-[10px] tracking-[0.14em] text-[var(--site-muted)]">
            {selected.choices.length === 0 ? "结局场景" : "分岔场景"}
          </span>
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-[10px] leading-5 text-[var(--site-muted)]">
          <LocateFixed className="size-3 shrink-0" aria-hidden="true" />
          摆选项：按住画面上的虚线选项，把它拖到想要的位置；没有摆过的选项会停在画面底部，照样可以点。
        </p>

        <div
          className="mt-4 grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"
          style={mode === "preview" ? moodStyle : undefined}
          data-mood={mode === "preview" ? moodPalette.key : undefined}
        >
          <div
            className={stageWidth === "phone" ? "mx-auto w-full max-w-[390px]" : ""}
            style={moodStyle}
            data-mood={moodPalette.key}
          >
            <SceneArt
              image={draft.images[selected.imageKey]}
              title={selected.title}
              overlay={
                <ChoiceOverlay
                  choices={selected.choices.map((choice) => ({
                    id: choice.id,
                    label: choice.label,
                    x: choice.x,
                    y: choice.y,
                  }))}
                  editable={mode === "edit" && !locked}
                  onMove={(choiceId, x, y) => updateChoice(selected.id, choiceId, { x, y })}
                />
              }
            />
            <p className="mt-2 text-[10px] leading-5 text-[var(--site-muted)]">
              手机预览时，选项和玩家在手机上看到的位置一致；拖动仍然有效。
            </p>
          </div>

          <div>
              {mode === "edit" ? (
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] tracking-[0.18em] text-[var(--site-muted)]" htmlFor="scene-title">
                      场景标题
                    </label>
                    <input
                      id="scene-title"
                      value={selected.title}
                      onChange={(event) => updateScene(selected.id, { title: event.target.value })}
                      disabled={locked}
                      className="mt-2 w-full rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/50 px-3 py-2.5 font-serif text-lg text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] tracking-[0.18em] text-[var(--site-muted)]" htmlFor="scene-text">
                      场景文字
                    </label>
                    <textarea
                      id="scene-text"
                      value={selected.text}
                      onChange={(event) => updateScene(selected.id, { text: event.target.value })}
                      disabled={locked}
                      rows={8}
                      className="mt-2 w-full resize-y rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/50 px-3 py-3 font-serif text-sm leading-7 text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-[10px] text-[var(--site-muted)]">
                      绑定画面
                      <select
                        value={selected.imageKey}
                        onChange={(event) => updateScene(selected.id, { imageKey: event.target.value })}
                        disabled={locked}
                        className="rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[11px] text-foreground outline-none focus:border-[var(--site-accent)]"
                      >
                        {imageKeys.map((key) => (
                          <option key={key} value={key}>
                            {key}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-2 text-[10px] text-[var(--site-muted)]">
                      <input
                        type="checkbox"
                        checked={selected.adapted}
                        onChange={(event) => updateScene(selected.id, { adapted: event.target.checked })}
                        disabled={locked}
                        className="accent-[var(--site-accent)]"
                      />
                      标记为游戏改编
                    </label>
                  </div>
                </div>
              ) : (
                <div className="rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/40 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-serif text-2xl leading-tight text-foreground">{selected.title}</h2>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[9px] tracking-[0.14em] ${
                        selected.adapted ? "bg-[#3a2a1c] text-[#e0c294]" : "bg-[#1d2a28] text-[#a9c3b8]"
                      }`}
                    >
                      {selected.adapted ? "游戏改编" : "原梦场景"}
                    </span>
                  </div>
                  <p className="mt-4 whitespace-pre-wrap font-serif text-sm leading-8 text-[var(--site-fg)]">{selected.text}</p>
                  {selected.sourceFacts.length > 0 ? (
                    <div className="mt-5 border-t border-border pt-4">
                      <p className="text-[10px] tracking-[0.18em] text-[var(--site-muted)]">对应原梦</p>
                      <ul className="mt-2 space-y-1.5 text-[11px] leading-5 text-[var(--site-muted)]">
                        {selected.sourceFacts.map((fact) => (
                          <li key={fact}>「{fact}」</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              )}

              <div className="mt-5 flex items-center justify-between">
                <p className="text-[10px] tracking-[0.18em] text-[var(--site-muted)]">
                  {selected.choices.length > 0 ? "CHOICES · 玩家选择" : "ENDING · 结局"}
                </p>
                {mode === "edit" && !locked ? (
                  <button
                    type="button"
                    onClick={addChoice}
                    className="inline-flex items-center gap-1 text-[10px] text-[var(--site-accent)] transition hover:brightness-110"
                  >
                    <Plus className="size-3" aria-hidden="true" />
                    添加选择
                  </button>
                ) : null}
              </div>

              <div className="mt-3 space-y-3">
                {selected.choices.map((choice, index) => (
                  <div key={choice.id} className="rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/30 p-4">
                    <div className="flex items-center gap-2">
                      <span className="grid size-6 place-items-center rounded-full border border-border text-[10px] text-[var(--site-accent)]">
                        {String.fromCharCode(65 + index)}
                      </span>
                      {choice.adapted ? (
                        <span className="rounded-full bg-[#3a2a1c] px-2 py-0.5 text-[9px] tracking-[0.12em] text-[#e0c294]">
                          游戏改编
                        </span>
                      ) : null}
                      {mode === "edit" && !locked ? (
                        <button
                          type="button"
                          onClick={() => deleteChoice(choice.id)}
                          className="ml-auto inline-flex items-center gap-1 text-[9px] text-[var(--site-muted)] transition hover:text-[#e0a991]"
                        >
                          <Trash2 className="size-3" aria-hidden="true" />
                          删除选择
                        </button>
                      ) : null}
                    </div>
                    {mode === "edit" ? (
                      <div className="mt-3 space-y-3">
                        <input
                          value={choice.label}
                          onChange={(event) => updateChoice(selected.id, choice.id, { label: event.target.value })}
                          disabled={locked}
                          aria-label="选择文字"
                          className="w-full rounded-[var(--site-radius)] border border-border bg-background/40 px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                        />
                        <textarea
                          value={choice.consequence}
                          onChange={(event) =>
                            updateChoice(selected.id, choice.id, { consequence: event.target.value })
                          }
                          disabled={locked}
                          aria-label="选择的后续"
                          rows={3}
                          className="w-full resize-y rounded-[var(--site-radius)] border border-border bg-background/40 px-3 py-2 font-serif text-xs leading-6 text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                        />
                        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                          <label className="flex items-center gap-2 text-[10px] text-[var(--site-muted)]">
                            带走线索（选填）
                            <input
                              value={choice.clue ?? ""}
                              onChange={(event) =>
                                updateChoice(selected.id, choice.id, { clue: event.target.value || undefined })
                              }
                              disabled={locked}
                              maxLength={80}
                              placeholder="例如：腕上的一道细缝"
                              className="min-w-0 flex-1 rounded-[calc(var(--site-radius)*0.7)] border border-border bg-background/40 px-2 py-1.5 text-[11px] text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              updateChoice(selected.id, choice.id, { x: undefined, y: undefined })
                            }
                            disabled={locked}
                            className="inline-flex items-center justify-center gap-1 rounded-[calc(var(--site-radius)*0.7)] border border-border px-2.5 py-1.5 text-[10px] text-[var(--site-muted)] transition hover:border-[var(--site-accent)] hover:text-foreground disabled:opacity-45"
                          >
                            <LocateFixed className="size-3" aria-hidden="true" />
                            {choice.x === undefined ? "停在底部" : "恢复默认位置"}
                          </button>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                          <label className="flex items-center gap-2 text-[10px] text-[var(--site-muted)]">
                            去向
                            <select
                              value={choice.next}
                              onChange={(event) => updateChoice(selected.id, choice.id, { next: event.target.value })}
                              disabled={locked}
                              className="min-w-0 flex-1 rounded-[calc(var(--site-radius)*0.7)] border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[11px] text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                            >
                              {draft.scenes.map((scene) => (
                                <option key={scene.id} value={scene.id}>
                                  {scene.title || scene.id}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="flex items-center gap-2 text-[10px] text-[var(--site-muted)]">
                            <input
                              type="checkbox"
                              checked={choice.adapted}
                              onChange={(event) =>
                                updateChoice(selected.id, choice.id, { adapted: event.target.checked })
                              }
                              disabled={locked}
                              className="accent-[var(--site-accent)]"
                            />
                            标记为游戏改编
                          </label>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2">
                        <p className="text-sm leading-6 text-foreground">{choice.label}</p>
                        <p className="mt-2 border-l border-[var(--site-accent)]/50 pl-3 font-serif text-xs leading-6 text-[var(--site-muted)]">
                          后续：{choice.consequence}
                        </p>
                        <p className="mt-2 text-[10px] text-[var(--site-muted)]">
                          去向：{draft.scenes.find((scene) => scene.id === choice.next)?.title ?? choice.next}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
                {selected.choices.length === 0 ? (
                  <p className="rounded-[var(--site-radius)] border border-dashed border-border p-4 text-xs leading-6 text-[var(--site-muted)]">
                    这里是这一支的结尾。结局应停在这场梦自己的内容上，不补写解释真相的部分。
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      </div>
      <section className="mt-8 space-y-3" aria-label="成就设置">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">Achievements · 成就设置</p>
          <span className="text-[10px] text-[var(--site-muted)]">每个隐藏结局最多绑定一项成就</span>
        </div>
        <p className="caption-5 text-[var(--site-muted)]">
          把成就绑定在结局场景上。玩家真正走到这个隐藏结局时，服务端会记录通关并发放；重复通关不会重复发放，已经获得的会一直保留。
        </p>

        {endingScenes.length === 0 ? (
          <p className="rounded-[var(--site-radius)] border border-dashed border-border p-4 text-xs leading-6 text-[var(--site-muted)]">
            这一层还没有结局场景。先在画面里写下至少一个结局，才能给它绑定成就。
          </p>
        ) : null}

        <div className="grid gap-3 lg:grid-cols-2">
          {endingScenes.map((scene) => {
            const achievement = achievementForEnding(scene.id);
            return (
              <article key={scene.id} className="panel space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] tracking-[0.18em] text-[var(--site-muted)]">
                      隐藏结局 · {scene.id}
                    </p>
                    <p className="mt-1 truncate font-serif text-sm text-foreground">{scene.title}</p>
                  </div>
                  {achievement ? (
                    <button
                      type="button"
                      onClick={() => unbindAchievement(achievement.id)}
                      disabled={locked}
                      className="shrink-0 text-[10px] text-[#d49b6a] transition hover:brightness-110 disabled:opacity-40"
                    >
                      解除绑定
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => bindAchievement(scene.id)}
                      disabled={locked || achievements.length >= 12}
                      className="shrink-0 text-[10px] text-[var(--site-accent)] transition hover:brightness-110 disabled:opacity-40"
                    >
                      绑定成就
                    </button>
                  )}
                </div>

                {achievement ? (
                  <>
                    <div className="grid gap-2 sm:grid-cols-[64px_1fr]">
                      <label className="block text-[10px] text-[var(--site-muted)]">
                        图标
                        <input
                          value={achievement.icon}
                          onChange={(event) => updateAchievement(achievement.id, { icon: event.target.value })}
                          disabled={locked}
                          maxLength={8}
                          className="mt-1 w-full rounded-[calc(var(--site-radius)*0.7)] border border-border bg-background/40 px-2 py-1.5 text-center text-base outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                        />
                      </label>
                      <label className="block text-[10px] text-[var(--site-muted)]">
                        名称
                        <input
                          value={achievement.name}
                          onChange={(event) => updateAchievement(achievement.id, { name: event.target.value })}
                          disabled={locked}
                          maxLength={24}
                          className="mt-1 w-full rounded-[calc(var(--site-radius)*0.7)] border border-border bg-background/40 px-2.5 py-1.5 text-[11px] text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                        />
                      </label>
                    </div>

                    <label className="block text-[10px] text-[var(--site-muted)]">
                      获得后的说明
                      <input
                        value={achievement.description}
                        onChange={(event) => updateAchievement(achievement.id, { description: event.target.value })}
                        disabled={locked}
                        maxLength={120}
                        className="mt-1 w-full rounded-[calc(var(--site-radius)*0.7)] border border-border bg-background/40 px-2.5 py-1.5 text-[11px] text-foreground outline-none focus:border-[var(--site-accent)] disabled:opacity-60"
                      />
                    </label>

                    <p className="text-[10px] leading-5 text-[var(--site-muted)]">
                      玩家走进「{scene.title}」时发放。重复通关不会重复发放，已获得的会一直保留。
                    </p>
                  </>
                ) : (
                  <p className="rounded-[calc(var(--site-radius)*0.7)] border border-dashed border-border p-3 text-[11px] leading-5 text-[var(--site-muted)]">
                    这个结局还没有成就。绑定后可以设置名称、图标和描述。
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
