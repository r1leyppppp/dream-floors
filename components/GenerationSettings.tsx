import { useState } from "react";
import {
  CheckCircle2,
  ImageIcon,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Type,
  XCircle,
} from "lucide-react";
import {
  deleteGenerationKey,
  saveGenerationKey,
  testGenerationKey,
} from "@/lib/api";
import type {
  GenerationSettings,
  KeyInfo,
  KeyKind,
  ProviderInfo,
} from "@/lib/types";

interface GenerationSettingsPanelProps {
  settings: GenerationSettings | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onBack?: () => void;
  backLabel?: string;
}

function providerName(providers: ProviderInfo[], id: string | undefined): string {
  if (!id) return "";
  return providers.find((provider) => provider.id === id)?.name ?? id;
}

export function GenerationSettingsPanel({
  settings,
  loading,
  error,
  onRefresh,
  onBack,
  backLabel = "进入我的梦楼",
}: GenerationSettingsPanelProps) {
  const textKey = settings?.keys.text ?? null;
  const imageKey = settings?.keys.image ?? null;

  return (
    <section className="panel p-5" aria-labelledby="generation-settings-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.22em] text-[var(--site-accent)]">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            GENERATION · 我的 API
          </p>
          <h2 id="generation-settings-title" className="heading-6 mt-2">
            文字与插画，都用你自己的 Key
          </h2>
        </div>
        <button type="button" onClick={onRefresh} disabled={loading} className="btn btn-secondary btn-sm">
          {loading ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
          刷新状态
        </button>
      </div>

      <p className="body-6 mt-3 text-[var(--site-muted)]">
        生成会把原梦发送到你自己选择的模型服务。Key 只提交给服务端，加密保存、不回显；浏览社区、试玩和手动编辑都不需要 Key，也不消耗任何额度。
      </p>

      {error ? (
        <p role="alert" className="notice notice-warn mt-4 text-xs">
          {error}
        </p>
      ) : null}

      {settings ? (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <KeyStatus kind="text" title="文字 Key · 剧情、分支与结局" settings={settings} keyInfo={textKey} />
            <KeyStatus kind="image" title="插画 Key · 每一格画面（可选）" settings={settings} keyInfo={imageKey} />
          </div>

          {!textKey ? (
            <div className="notice notice-warn mt-4">
              <p className="body-6">还没有保存文字 Key。建造新的梦楼前需要先完成这三步：</p>
              <ol className="body-6 mt-2 list-decimal space-y-1 pl-5">
                <li>在下面选择服务商。</li>
                <li>粘贴该服务商的 Key 并保存，Key 只提交给服务端。</li>
                <li>点「检测连接」，通过后才会用于生成。</li>
              </ol>
            </div>
          ) : null}

          <KeyManager settings={settings} onRefresh={onRefresh} />

          {!settings.keyStorageReady ? (
            <p className="notice notice-warn mt-4 text-xs">
              站点还没有完成 Key 加密配置（缺少 MENG_KEY_SECRET），暂时保存不了 Key。已有的梦和草稿不受影响，可以继续手写。
            </p>
          ) : null}

          {onBack ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--site-border)] bg-[var(--site-bg)] p-3">
              <p className="flex items-start gap-2 text-xs leading-5 text-[var(--site-muted)]">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[var(--site-ok)]" aria-hidden="true" />
                {textKey
                  ? "文字 Key 已保存在服务端，可以进入我的梦楼写第一层了。插画 Key 可以之后再补。"
                  : "也可以先去试玩别人的梦，不需要任何 Key。想写梦时再回来配置。"}
              </p>
              <button type="button" onClick={onBack} className="btn btn-primary btn-sm">
                {backLabel}
              </button>
            </div>
          ) : null}
        </>
      ) : !loading ? (
        <p className="notice notice-info mt-4 text-xs">没有读到 Key 状态。请刷新后再试；已有的梦和草稿不受影响。</p>
      ) : (
        <p className="mt-4 flex items-center gap-2 text-xs text-[var(--site-muted)]">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          正在读取我的 API 状态…
        </p>
      )}
    </section>
  );
}

function KeyStatus({
  kind,
  title,
  settings,
  keyInfo,
}: {
  kind: KeyKind;
  title: string;
  settings: GenerationSettings;
  keyInfo: KeyInfo | null;
}) {
  const Icon = kind === "text" ? Type : ImageIcon;
  return (
    <div className="rounded-xl border border-[var(--site-border)] bg-[var(--site-bg)] p-3">
      <p className="flex items-center gap-2 text-xs font-semibold text-[var(--site-muted)]">
        <Icon className="size-3.5" aria-hidden="true" />
        {title}
      </p>
      <p className={`mt-2 text-sm font-semibold ${keyInfo ? "text-[var(--site-ok)]" : "text-[#e0c294]"}`}>
        {keyInfo ? `已配置 · ${providerName(settings.providers, keyInfo.provider)}` : "未配置"}
      </p>
      <p className="caption-5 mt-1 text-[var(--site-muted)]">
        {keyInfo ? `${keyInfo.masked} · ${new Date(keyInfo.updatedAt).toLocaleDateString("zh-CN")}` : kind === "text" ? "写梦生成前需要" : "文字生成不依赖它"}
      </p>
    </div>
  );
}

function KeyManager({ settings, onRefresh }: { settings: GenerationSettings; onRefresh: () => void }) {
  return (
    <details id="meng-key-manager" className="mt-5 rounded-xl border border-[var(--site-border)] bg-[var(--site-bg)]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-xs font-semibold text-[var(--site-muted)]">
        <span className="inline-flex items-center gap-2">
          <KeyRound className="size-3.5" aria-hidden="true" />
          管理我的 API Keys
        </span>
        <span className="caption-5">只保存在服务端，加密后不回显</span>
      </summary>
      <div className="grid gap-4 border-t border-[var(--site-border)] p-4 sm:grid-cols-2">
        <KeyEditor kind="text" title="文字 Key" settings={settings} onRefresh={onRefresh} />
        <KeyEditor kind="image" title="插画 Key" settings={settings} onRefresh={onRefresh} />
      </div>
    </details>
  );
}

function KeyEditor({
  kind,
  title,
  settings,
  onRefresh,
}: {
  kind: KeyKind;
  title: string;
  settings: GenerationSettings;
  onRefresh: () => void;
}) {
  const providers = settings.providers.filter((provider) => provider.kinds.includes(kind));
  const existing = settings.keys[kind];
  const [provider, setProvider] = useState(existing?.provider ?? providers[0]?.id ?? "");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function run(action: "save" | "test" | "delete", task: () => Promise<void>) {
    setBusy(action);
    setError(null);
    setNotice(null);
    try {
      await task();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "这次操作没有完成。");
    } finally {
      setBusy(null);
    }
  }

  function save() {
    if (!provider || apiKey.trim().length < 8) {
      setError("先选择服务商，再粘贴完整的 Key。");
      return;
    }
    void run("save", async () => {
      await saveGenerationKey(kind, provider, apiKey.trim());
      setApiKey("");
      setNotice("已加密保存。之后检测或生成只会在服务端使用。");
      onRefresh();
    });
  }

  function test() {
    void run("test", async () => {
      const result = await testGenerationKey(kind);
      if (result.ok) setNotice(result.message);
      else setError(result.message);
    });
  }

  function remove() {
    void run("delete", async () => {
      await deleteGenerationKey(kind);
      setNotice("已删除，这把 Key 不再用于任何请求。");
      onRefresh();
    });
  }

  return (
    <div className="rounded-xl border border-[var(--site-border)] p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">{title}</p>
        <span className={`text-xs ${existing ? "text-[var(--site-ok)]" : "text-[var(--site-muted)]"}`}>
          {existing ? providerName(settings.providers, existing.provider) : "未配置"}
        </span>
      </div>
      {existing ? (
        <p className="caption-5 mt-1 text-[var(--site-muted)]">
          已保存 · {existing.masked} · {new Date(existing.updatedAt).toLocaleDateString("zh-CN")}
        </p>
      ) : null}

      <div className="mt-3 space-y-2">
        <select
          value={provider}
          onChange={(event) => setProvider(event.target.value)}
          className="field-control"
          aria-label={`${title}服务商`}
        >
          {providers.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <input
          type="password"
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          maxLength={300}
          placeholder={existing ? "粘贴新 Key 可以替换旧的" : "粘贴 Key，只提交给服务端"}
          className="field-control"
          aria-label={`${title}内容`}
        />
      </div>

      {error ? <p role="alert" className="mt-2 text-xs leading-5 text-[#e0a991]">{error}</p> : null}
      {notice ? <p className="mt-2 text-xs leading-5 text-[var(--site-ok)]">{notice}</p> : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={save} disabled={busy !== null} className="btn btn-primary btn-xsm">
          {busy === "save" ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="size-3" aria-hidden="true" />}
          保存
        </button>
        <button type="button" onClick={test} disabled={busy !== null || !existing} className="btn btn-secondary btn-xsm">
          {busy === "test" ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <XCircle className="size-3" aria-hidden="true" />}
          检测连接
        </button>
        <button type="button" onClick={remove} disabled={busy !== null || !existing} className="btn btn-ghost btn-xsm text-[#e0a991]">
          {busy === "delete" ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <Trash2 className="size-3" aria-hidden="true" />}
          删除
        </button>
      </div>
    </div>
  );
}