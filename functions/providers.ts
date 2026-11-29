import type { KeyKind } from "./contract.ts";
import type { ModelConfig } from "./model.ts";
import type { ImageConfig } from "./image.ts";

export interface ProviderPreset {
  id: string;
  name: string;
  text?: { baseUrl: string; model: string };
  image?: {
    baseUrl: string;
    model: string;
    size: string;
    protocol?: "openai" | "dashscope";
  };
}

const PRESETS: ProviderPreset[] = [
  {
    id: "deepseek",
    name: "DeepSeek",
    text: { baseUrl: "https://api.deepseek.com", model: "deepseek-chat" },
  },
  {
    id: "openai",
    name: "OpenAI",
    text: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    image: { baseUrl: "https://api.openai.com/v1", model: "gpt-image-1", size: "1536x1024" },
  },
  {
    id: "qwen",
    name: "通义千问",
    text: { baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
    image: {
      baseUrl: "https://dashscope.aliyuncs.com",
      model: "wanx2.1-t2i-turbo",
      size: "1024*1024",
      protocol: "dashscope",
    },
  },
];

// Local mock provider is added only when dev/function-local.ts sets this flag.
const LOCAL_PRESET: ProviderPreset = {
  id: "local-mock",
  name: "本地模拟（仅开发）",
  text: { baseUrl: "http://127.0.0.1:8100", model: "mock" },
  image: { baseUrl: "http://127.0.0.1:8100", model: "mock", size: "1536x1024" },
};

export function providerList(getEnv: (name: string) => string | undefined): ProviderPreset[] {
  return getEnv("MENG_LOCAL_PROVIDER") === "1" ? [...PRESETS, LOCAL_PRESET] : PRESETS;
}

export function publicPresets(getEnv: (name: string) => string | undefined) {
  return providerList(getEnv).map((preset) => ({
    id: preset.id,
    name: preset.name,
    kinds: [
      ...(preset.text ? ["text" as const] : []),
      ...(preset.image ? ["image" as const] : []),
    ],
  }));
}

function presetFor(
  getEnv: (name: string) => string | undefined,
  provider: string,
): ProviderPreset | null {
  return providerList(getEnv).find((item) => item.id === provider) ?? null;
}

export function textConfigFor(
  getEnv: (name: string) => string | undefined,
  provider: string,
  apiKey: string,
): ModelConfig | null {
  const preset = presetFor(getEnv, provider);
  if (!preset?.text) return null;
  return { apiKey, baseUrl: preset.text.baseUrl, model: preset.text.model };
}

export function imageConfigFor(
  getEnv: (name: string) => string | undefined,
  provider: string,
  apiKey: string,
): ImageConfig | null {
  const preset = presetFor(getEnv, provider);
  if (!preset?.image) return null;
  return {
    apiKey,
    baseUrl: preset.image.baseUrl,
    model: preset.image.model,
    size: preset.image.size,
    protocol: preset.image.protocol ?? "openai",
  };
}

export function providerSupports(
  getEnv: (name: string) => string | undefined,
  provider: string,
  kind: KeyKind,
): boolean {
  const preset = presetFor(getEnv, provider);
  return Boolean(preset?.[kind]);
}

export function probeBaseFor(
  getEnv: (name: string) => string | undefined,
  provider: string,
  kind: KeyKind,
): string {
  const preset = presetFor(getEnv, provider);
  if (!preset) return "";
  if (kind === "image") return preset.image?.baseUrl ?? "";
  return preset.text?.baseUrl ?? "";
}

export interface ProbeResult {
  ok: boolean;
  message: string;
}

// Cheap connectivity check. Text providers use the OpenAI-compatible models
// endpoint. DashScope image keys are checked against a non-existent task id,
// which validates the native image API and the key without generating anything.
export async function probeProvider(
  baseUrl: string,
  apiKey: string,
  kind: KeyKind,
  protocol: "openai" | "dashscope" = "openai",
): Promise<ProbeResult> {
  const base = baseUrl.replace(/\/+$/, "");
  const isDashScopeImage = kind === "image" && protocol === "dashscope";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let response: Response;
  try {
    response = await fetch(
      isDashScopeImage ? `${base}/api/v1/tasks/meng-key-probe` : `${base}/models`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: controller.signal,
      },
    );
  } catch {
    return { ok: false, message: controller.signal.aborted ? "连接超时，服务没有响应。" : "没能连上这个服务，请检查网络后再试。" };
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 200) {
    return { ok: true, message: "连接正常，Key 已通过鉴权。" };
  }
  if (response.status === 401 || response.status === 403) {
    return { ok: false, message: "服务拒绝了这把 Key，请确认是否有效、是否还有额度。" };
  }
  if (response.status === 429) {
    return { ok: false, message: "服务可达，但这把 Key 当前的请求额度已经用完。" };
  }
  if (isDashScopeImage && (response.status === 400 || response.status === 404)) {
    return { ok: true, message: "生图接口连接正常，Key 已通过鉴权。" };
  }
  return {
    ok: false,
    message: kind === "image"
      ? `服务可达，但没能确认生图权限（返回 ${response.status}）。可以保存后直接试生成一张。`
      : `服务可达，但没能确认对话权限（返回 ${response.status}）。可以保存后直接试生成一次。`,
  };
}
