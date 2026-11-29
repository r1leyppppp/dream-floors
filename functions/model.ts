export interface ModelConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export class ModelError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ModelError";
    this.code = code;
    this.status = status;
  }
}

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-chat";

export function readModelConfig(getEnv: (name: string) => string | undefined): ModelConfig | null {
  const apiKey = (getEnv("LLM_API_KEY") ?? "").trim();
  if (!apiKey) return null;
  const baseUrl = (getEnv("LLM_BASE_URL") ?? "").trim() || DEFAULT_BASE_URL;
  const model = (getEnv("LLM_MODEL") ?? "").trim() || DEFAULT_MODEL;
  return { apiKey, baseUrl: baseUrl.replace(/\/+$/, ""), model };
}

function extractJson(content: string): unknown {
  let value = content.trim();
  value = value.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = value.indexOf("{");
  const end = value.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new ModelError("bad_model_output", "模型这次没有给出可用的楼层结构，请再试一次。", 502);
  }
  try {
    return JSON.parse(value.slice(start, end + 1));
  } catch {
    throw new ModelError("bad_model_output", "模型这次没有给出可用的楼层结构，请再试一次。", 502);
  }
}

function contentOf(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const choices = (payload as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) return "";
  const message = (choices[0] as Record<string, unknown>)?.message;
  if (!message || typeof message !== "object") return "";
  const content = (message as Record<string, unknown>).content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && typeof (part as Record<string, unknown>).text === "string") {
          return (part as Record<string, unknown>).text as string;
        }
        return "";
      })
      .join("");
  }
  return "";
}

async function postCompletion(
  config: ModelConfig,
  messages: Array<{ role: string; content: string }>,
  useJsonMode: boolean,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.75,
        max_tokens: 4200,
        stream: false,
        ...(useJsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ModelError("model_timeout", "模型这次读得太久，先停在这里。可以再试一次。", 504);
    }
    throw new ModelError("model_unavailable", "模型服务暂时没有连上，请稍后再试。", 502);
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401 || response.status === 403) {
    throw new ModelError("model_auth_failed", "模型服务拒绝了自己的文字 Key，请到「API 设置」确认 Key 有效并且还有额度。", 502);
  }
  if (response.status === 429) {
    throw new ModelError("model_busy", "模型服务有点忙，请稍后再试。", 429);
  }
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    if (response.status === 400 && useJsonMode && /response_format|json/i.test(body)) {
      return postCompletion(config, messages, false);
    }
    throw new ModelError("model_unavailable", "模型服务这次没有完成请求，请稍后再试。", 502);
  }

  const payload = await response.json().catch(() => null);
  const content = contentOf(payload);
  if (!content.trim()) {
    throw new ModelError("bad_model_output", "模型这次没有返回内容，请再试一次。", 502);
  }
  return content;
}

export async function completeJson(
  config: ModelConfig,
  system: string,
  user: string,
): Promise<unknown> {
  const messages = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
  const content = await postCompletion(config, messages, true);
  return extractJson(content);
}
