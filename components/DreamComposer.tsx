import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CircleAlert,
  FilePlus2,
  KeyRound,
  Lightbulb,
  LoaderCircle,
  Plus,
  WandSparkles,
  X,
} from "lucide-react";
import { fetchGenerationSettings, suggestFloorChoices } from "@/lib/api";
import { GenerationSettingsPanel } from "@/components/GenerationSettings";
import type { GenerationOptions, GenerationSettings } from "@/lib/types";

interface DreamComposerProps {
  slot: number;
  busy: boolean;
  error: string | null;
  onGenerate: (dream: string, options: GenerationOptions) => void;
  onBlank: () => void;
  onBack: () => void;
  onOpenSettings: () => void;
}

const LENGTHS: Array<{ value: GenerationOptions["length"]; label: string; note: string }> = [
  { value: "short", label: "短梦", note: "3–4 个场景" },
  { value: "medium", label: "中篇", note: "5–6 个场景" },
  { value: "long", label: "长梦", note: "7–8 个场景" },
];

const DENSITIES: Array<{ value: GenerationOptions["density"]; label: string; note: string }> = [
  { value: "few", label: "少量分岔", note: "每个分岔 2 个选择" },
  { value: "many", label: "较多分岔", note: "含 3 个选择的分岔" },
];

function providerName(settings: GenerationSettings | null, id: string | undefined) {
  if (!settings || !id) return "";
  return settings.providers.find((provider) => provider.id === id)?.name ?? id;
}

export function DreamComposer({ slot, busy, error, onGenerate, onBlank, onBack, onOpenSettings }: DreamComposerProps) {
  const [dream, setDream] = useState("");
  const [mood, setMood] = useState("");
  const [choiceText, setChoiceText] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestBusy, setSuggestBusy] = useState(false);
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [suggestNotice, setSuggestNotice] = useState("");
  const [length, setLength] = useState<GenerationOptions["length"]>("medium");
  const [density, setDensity] = useState<GenerationOptions["density"]>("few");
  const [settings, setSettings] = useState<GenerationSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    setSettingsError(null);
    try {
      setSettings(await fetchGenerationSettings());
    } catch (caught) {
      setSettingsError(caught instanceof Error ? caught.message : "没有读到生成设置。");
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const clean = dream.trim();
  const requestedChoices = choiceText
    .split(/\n|；|;/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);
  const textKey = settings?.keys.text ?? null;
  const imageKey = settings?.keys.image ?? null;
  const keyStorageReady = Boolean(settings?.keyStorageReady);
  const canGenerate = clean.length >= 20 && !busy && Boolean(textKey) && keyStorageReady;

  const sourceLine = textKey
    ? `将使用：我的 API · ${providerName(settings, textKey.provider)}。`
    : settingsLoading
      ? "正在读取我的 API 状态…"
      : "还没有可用的文字 Key。";

  const imageWarning = imageKey
    ? null
    : "还没有填写插画 Key。文字和分支会正常保存，三张画面先保留占位图，之后可以在编辑页补上 Key 再逐张生成。";

  function addChoices(items: string[]) {
    const current = choiceText
      .split(/\n|；|;/)
      .map((item) => item.trim())
      .filter(Boolean);
    const merged = [...current, ...items.map((item) => item.trim()).filter(Boolean)];
    const unique = merged.filter((item, index) => merged.findIndex((entry) => entry === item) === index);
    setChoiceText(unique.slice(0, 6).join("\n"));
  }

  function removeChoice(index: number) {
    setChoiceText(requestedChoices.filter((_, itemIndex) => itemIndex !== index).join("\n"));
  }

  async function askForChoices() {
    if (clean.length < 10) {
      setSuggestError("先写几句原梦，建议才有地方落。");
      return;
    }
    if (!textKey) {
      setSuggestError("还没有保存文字 Key。先去「API 设置」完成配置，再回来让 AI 想选项。");
      return;
    }
    setSuggestBusy(true);
    setSuggestError(null);
    setSuggestNotice("");
    try {
      const result = await suggestFloorChoices(clean, mood.trim());
      setSuggestions(result.suggestions);
      setSuggestNotice(`给出 ${result.suggestions.length} 条建议，用的是你自己的文字 Key。`);
    } catch (caught) {
      setSuggestError(caught instanceof Error ? caught.message : "这次没有生成建议，请再试一次。");
    } finally {
      setSuggestBusy(false);
    }
  }

  function focusKeyManager() {
    const panel = document.getElementById("meng-key-manager") as HTMLDetailsElement | null;
    if (!panel) return;
    panel.open = true;
    panel.scrollIntoView({ behavior: "smooth", block: "center" });
    panel.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
  }

  const siteTextMissing = !settingsLoading && !textKey;

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 pb-16 pt-6 sm:px-8 sm:pt-10">
      <button type="button" onClick={onBack} className="btn btn-ghost btn-sm -ml-2">
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        回到我的梦楼
      </button>

      <header className="mt-6 max-w-[680px]">
        <p className="eyebrow">New dream · 第 {String(slot).padStart(2, "0")} 层</p>
        <h1 className="heading-2 hero-title mt-3">把原梦写下来，让它变成一层楼。</h1>
        <p className="body-3 mt-4 text-[var(--site-muted)]">
          尽量保留你记得的物、顺序和最后的感受。楼层会以它们为骨架，只补写可以亲手选择的交互。
        </p>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <section aria-labelledby="dream-text-label">
          <div className="field">
            <label id="dream-text-label" htmlFor="dream-text" className="field-label">
              我的原梦
            </label>
            <textarea
              id="dream-text"
              value={dream}
              onChange={(event) => setDream(event.target.value)}
              maxLength={6000}
              rows={12}
              disabled={busy}
              placeholder="例如：我梦见一间很阴森的木房，像古代的房子……"
              className="field-control field-control-lg mt-3 min-h-[260px] resize-y font-serif text-base leading-8"
            />
            <div className="field-help mt-2 flex items-center justify-between">
              <span>至少 20 字。越具体，楼层越贴近你的梦。</span>
              <span>{dream.length} / 6000</span>
            </div>
          </div>

          <div className="field mt-6">
            <label htmlFor="dream-mood" className="field-label">
              氛围（选填）
            </label>
            <input
              id="dream-mood"
              value={mood}
              onChange={(event) => setMood(event.target.value)}
              maxLength={60}
              disabled={busy}
              placeholder="例如：温暖但有点不真实"
              className="field-control mt-3"
            />
            <p className="field-help mt-2">
              留空时，生成后会由模型按原梦建议一个，你可以在编辑页修改。插画、光线与楼层配色都会使用你确认的版本。
            </p>
          </div>

          <div className="field mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="dream-choices" className="field-label">
                我想要的选择（选填）
              </label>
              <button
                type="button"
                onClick={() => void askForChoices()}
                disabled={suggestBusy || busy || clean.length < 10}
                className="btn btn-secondary btn-xsm"
              >
                {suggestBusy ? (
                  <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Lightbulb className="size-3" aria-hidden="true" />
                )}
                {suggestBusy ? "正在想选项" : "帮我想选项"}
              </button>
            </div>
            <textarea
              id="dream-choices"
              value={choiceText}
              onChange={(event) => setChoiceText(event.target.value)}
              maxLength={500}
              rows={3}
              disabled={busy}
              placeholder={"一行一条，例如：\n揭开邮票取出种子\n把信投进写着「明天」的投递口"}
              className="field-control mt-3 resize-y font-serif text-sm leading-7"
            />
            <p className="field-help mt-2">
              留空时由 AI 按原梦生成。填写后，AI 会优先把你写的动作放进合适的分岔点，并补写各自的后果和去向；生成后仍可在编辑器里改。
            </p>

            {requestedChoices.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {requestedChoices.map((item, index) => (
                  <span key={`${item}-${index}`} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] text-[var(--site-muted)]">
                    {item}
                    <button
                      type="button"
                      onClick={() => removeChoice(index)}
                      disabled={busy}
                      aria-label={`删除选择：${item}`}
                      className="text-[var(--site-muted)] transition hover:text-[var(--site-accent)] disabled:opacity-40"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            {suggestNotice ? <p className="field-help mt-2 text-[var(--site-accent)]">{suggestNotice}</p> : null}
            {suggestError ? <p className="field-help mt-2 text-[#e0a991]">{suggestError}</p> : null}

            {suggestions.length > 0 ? (
              <div className="panel-inset mt-3 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="caption-4 text-[var(--site-muted)]">挑几条加进去，之后再改或删</p>
                  <button
                    type="button"
                    onClick={() => addChoices(suggestions)}
                    disabled={busy}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--site-accent)]"
                  >
                    <Plus className="size-3" aria-hidden="true" />
                    全加入
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {suggestions.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => addChoices([item])}
                      disabled={busy || requestedChoices.includes(item)}
                      className="rounded-full border border-border px-2.5 py-1 text-left text-[11px] text-[var(--site-muted)] transition hover:border-[var(--site-accent)] hover:text-foreground disabled:opacity-40"
                    >
                      + {item}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div>
              <p className="caption-3 tracking-[0.2em] text-[var(--site-muted)]">篇幅</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {LENGTHS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setLength(option.value)}
                    disabled={busy}
                    aria-pressed={length === option.value}
                    className={`chip ${length === option.value ? "chip-accent" : ""}`}
                    title={option.note}
                  >
                    {option.label} · {option.note}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="caption-3 tracking-[0.2em] text-[var(--site-muted)]">分岔</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {DENSITIES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDensity(option.value)}
                    disabled={busy}
                    aria-pressed={density === option.value}
                    className={`chip ${density === option.value ? "chip-accent" : ""}`}
                    title={option.note}
                  >
                    {option.label} · {option.note}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-7 border-t border-border pt-5">
            <p className="caption-4 text-[var(--site-muted)]">{sourceLine}</p>
            <p className="caption-4 mt-1 text-[var(--site-muted)]">
              插画：{imageKey ? "我的 API" : "尚未配置"}
              。故事生成后会自动接着画三张关键画面。
            </p>
            {siteTextMissing ? (
              <div role="alert" className="notice notice-warn mt-3">
                <p className="body-6">
                  还没有保存文字 Key。写梦生成前，先完成一次配置：
                </p>
                <ol className="body-6 mt-2 list-decimal space-y-1 pl-5">
                  <li>点「去配置」，打开 API 设置。</li>
                  <li>选择服务商，粘贴 Key 并保存；Key 只提交给服务端，不回显。</li>
                  <li>点「检测连接」，通过后回来就能生成。</li>
                </ol>
                {!settings?.keyStorageReady ? (
                  <p className="body-6 mt-2 text-[#e0a991]">
                    站点还没有开启 Key 加密配置（缺少 MENG_KEY_SECRET），保存暂时会失败；可以先从空白层手写。
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={onOpenSettings} className="btn btn-secondary btn-xsm">
                    <KeyRound className="size-3" aria-hidden="true" />
                    去配置
                  </button>
                  <button type="button" onClick={focusKeyManager} className="btn btn-ghost btn-xsm">
                    在这里展开填写
                  </button>
                  <button type="button" onClick={onBack} className="btn btn-ghost btn-xsm">
                    返回我的梦楼
                  </button>
                </div>
              </div>
            ) : null}
            {imageWarning ? (
              <div role="status" className="notice mt-3 border-[#5a4a33] bg-[#231c12]/70">
                <p className="body-6 text-[#e0cf9a]">{imageWarning}</p>
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  onGenerate(clean, {
                    length,
                    density,
                    ...(mood.trim() ? { mood: mood.trim() } : {}),
                    ...(requestedChoices.length > 0 ? { requestedChoices } : {}),
                  })
                }
                disabled={!canGenerate}
                className="btn btn-primary btn-md"
              >
                {busy ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <WandSparkles className="size-4" aria-hidden="true" />
                )}
                {busy ? "正在生成楼层" : "用我的 API 生成"}
              </button>
              <button type="button" onClick={onBlank} disabled={busy} className="btn btn-secondary btn-md">
                <FilePlus2 className="size-4" aria-hidden="true" />
                从空白层手写
              </button>
            </div>
            <p className="field-help mt-2">
              打开这一页、写草稿、浏览社区都不需要 Key；生成和失败重试会消耗你自己 API 的额度。
            </p>
          </div>

          {busy ? (
            <div className="panel-inset mt-6 p-4" role="status">
              <p className="flex items-center gap-2 text-xs text-[var(--site-accent)]">
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                正在读原梦、搭楼层、接分岔…
              </p>
              <p className="body-6 mt-2 text-[var(--site-muted)]">
                先搭好故事与分支并保存成草稿，再自动画三张关键画面。某张失败会保留原梦和其他画面，可以只重试那一张。
              </p>
            </div>
          ) : null}

          {error ? (
            <div role="alert" className="notice notice-error mt-6">
              <p className="flex items-start gap-2 body-6">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </p>
              {!textKey ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={onOpenSettings} className="btn btn-secondary btn-xsm">
                    去配置
                  </button>
                  <span className="caption-5">配置并检测通过后，可以再点一次生成。</span>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        <aside className="space-y-5">
          <GenerationSettingsPanel
            settings={settings}
            loading={settingsLoading}
            error={settingsError}
            onRefresh={() => void loadSettings()}
            onBack={onBack}
            backLabel="回到我的梦楼"
          />

          <div className="panel-quiet p-5">
            <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">生成时保留什么</p>
            <ul className="body-6 mt-4 space-y-3 text-[var(--site-muted)]">
              <li>原梦里的物件、人数、先后顺序与最后的感受。</li>
              <li>所有补写的动作、选择与后果都会标成「游戏改编」。</li>
              <li>每个分岔都能走到一个结局；保存和公开前会检查断头路。</li>
              <li>结局按这场梦自身的内容收尾，不替梦解释真相。</li>
            </ul>
          </div>

          <div className="panel-quiet p-5">
            <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">生成之后</p>
            <ol className="body-6 mt-3 space-y-2 text-[var(--site-muted)]">
              <li>1. 先看三张画面的生成状态，失败的可以单独重试。</li>
              <li>2. 在编辑页补场景、加选择、改去向。</li>
              <li>3. 试玩每一条分岔，确认没有死路。</li>
              <li>4. 开放这一层，或投稿到社区等待审核。</li>
            </ol>
          </div>
        </aside>
      </div>
    </main>
  );
}
