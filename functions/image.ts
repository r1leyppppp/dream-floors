export interface ImageConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  size: string;
  protocol?: "openai" | "dashscope";
}

export class ImageError extends Error {
  code: string;
  status: number;
  phase: "submit" | "poll" | "task";
  vendorCode: string;

  constructor(code: string, message: string, status: number, phase: "submit" | "poll" | "task" = "submit", vendorCode = "") {
    super(message);
    this.name = "ImageError";
    this.code = code;
    this.status = status;
    this.phase = phase;
    this.vendorCode = vendorCode;
  }
}

export function readImageConfig(getEnv: (name: string) => string | undefined): ImageConfig | null {
  const apiKey = (getEnv("IMAGE_API_KEY") ?? "").trim();
  if (!apiKey) return null;
  const baseUrl = (getEnv("IMAGE_BASE_URL") ?? "").trim() || "https://api.openai.com/v1";
  const model = (getEnv("IMAGE_MODEL") ?? "").trim() || "gpt-image-1";
  const size = (getEnv("IMAGE_SIZE") ?? "").trim() || "1536x1024";
  return { apiKey, baseUrl: baseUrl.replace(/\/+$/, ""), model, size, protocol: "openai" };
}

function firstImage(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const data = (payload as Record<string, unknown>).data;
  if (!Array.isArray(data) || data.length === 0) return "";
  const entry = data[0];
  if (!entry || typeof entry !== "object") return "";
  const record = entry as Record<string, unknown>;
  if (typeof record.b64_json === "string" && record.b64_json.trim()) {
    return `data:image/png;base64,${record.b64_json.trim()}`;
  }
  if (typeof record.url === "string" && record.url.trim()) {
    return record.url.trim();
  }
  return "";
}

function buildPrompt(prompt: string, visualBible: string, mood: string): string {
  return `${visualBible}\n\n这一层的氛围：${mood || "安静，光线跟着梦走"}。画面必须服从这个氛围的光线、温度与色调。\n\n本张画面：${prompt}\n\n统一要求：三张画面保持同一空间布局和主要物件位置；手绘电影插画；画面中不要出现任何文字、水印、签名；不要现代物品；不要血腥。`;
}

function checkImageSrc(src: string): string {
  if (!src) throw new ImageError("bad_image", "图片服务没有返回可显示的图片。", 502);
  if (!src.startsWith("data:image/") && !/^https?:\/\//i.test(src)) {
    throw new ImageError("bad_image", "图片服务返回了无法显示的地址。", 502);
  }
  return src;
}

async function readVendorError(response: Response): Promise<{ message: string; code: string }> {
  const text = await response.text().catch(() => "");
  try {
    const payload = JSON.parse(text) as Record<string, unknown>;
    const output = payload.output && typeof payload.output === "object" ? (payload.output as Record<string, unknown>) : {};
    const message = payload.message ?? output.message;
    const code = payload.code ?? output.code;
    return {
      message: typeof message === "string" ? message.trim().slice(0, 160) : "",
      code: typeof code === "string" ? code.trim().slice(0, 64) : "",
    };
  } catch {
    return { message: text.replace(/\s+/g, " ").trim().slice(0, 160), code: "" };
  }
}

function statusError(
  status: number,
  phase: "submit" | "poll",
  detail: string,
  vendorCode = "",
): ImageError | null {
  if (status === 401 || status === 403) {
    return new ImageError(
      "image_auth_failed",
      "图片服务拒绝了自己的插画 Key，请到「API 设置」确认 Key 有效并且还有额度。",
      502,
      phase,
      vendorCode,
    );
  }
  if (status === 429) {
    return new ImageError("image_busy", "图片服务有点忙，这张先留作占位图，稍后再试。", 429, phase, vendorCode);
  }
  if (status === 404) {
    return new ImageError(
      "image_api_incompatible",
      `图片接口不兼容（HTTP 404），这家服务商的生图地址或模型可能已经变了。${detail ? `供应商说明：${detail}` : ""}`,
      502,
      phase,
      vendorCode,
    );
  }
  if (status === 400) {
    return new ImageError(
      "image_request_rejected",
      `图片服务没有接受这次请求（HTTP 400）${detail ? `：${detail}` : "，请确认模型名和尺寸。"}${vendorCode ? `（${vendorCode}）` : ""}`,
      502,
      phase,
      vendorCode,
    );
  }
  if (!status) return null;
  return new ImageError(
    "image_unavailable",
    `图片服务这次没有完成这一张（${phase === "submit" ? "提交" : "查询"}返回 HTTP ${status}）${detail ? `：${detail}` : ""}`,
    502,
    phase,
    vendorCode,
  );
}

async function generateOpenAIImage(config: ImageConfig, prompt: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/images/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({ model: config.model, prompt, size: config.size, n: 1 }),
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) {
      throw new ImageError("image_timeout", "这张画面生成得太久，先留作占位图。可以再试一次。", 504);
    }
    throw new ImageError("image_unavailable", "图片服务暂时没有连上，这张先留作占位图。", 502);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const detail = await readVendorError(response);
    throw statusError(response.status, "submit", detail.message, detail.code) ??
      new ImageError("image_unavailable", "图片服务这次没有完成这一张，请稍后再试。", 502, "submit", detail.code);
  }

  const payload = await response.json().catch(() => null);
  return checkImageSrc(firstImage(payload));
}

interface DashScopeTask {
  output?: {
    task_id?: string;
    task_status?: string;
    message?: string;
    code?: string;
    results?: Array<{ url?: string }>;
  };
  code?: string;
  message?: string;
}

async function generateDashScopeImage(config: ImageConfig, prompt: string): Promise<string> {
  const base = config.baseUrl.replace(/\/+$/, "");
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 120_000);

  try {
    let submit: Response;
    try {
      submit = await fetch(`${base}/api/v1/services/aigc/text2image/image-synthesis`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
          "X-DashScope-Async": "enable",
        },
        body: JSON.stringify({
          model: config.model,
          input: { prompt },
          parameters: { size: config.size, n: 1, prompt_extend: true },
        }),
        signal: controller.signal,
      });
    } catch {
      if (controller.signal.aborted) {
        throw new ImageError("image_timeout", "这张画面生成得太久，先留作占位图。可以再试一次。", 504);
      }
      throw new ImageError("image_unavailable", "图片服务暂时没有连上，这张先留作占位图。", 502);
    }

    if (!submit.ok) {
      const detail = await readVendorError(submit);
      throw statusError(submit.status, "submit", detail.message, detail.code) ??
        new ImageError("image_unavailable", "图片服务这次没有完成这一张，请稍后再试。", 502, "submit", detail.code);
    }
    const submitted = (await submit.json().catch(() => null)) as DashScopeTask | null;
    const taskId = submitted?.output?.task_id ?? "";
    if (!taskId) {
      throw new ImageError(
        "image_api_incompatible",
        `图片接口不兼容：没有返回任务编号${submitted?.message ? `（${String(submitted.message).slice(0, 120)}）` : ""}。`,
        502,
        "submit",
        submitted?.code ?? "",
      );
    }

    for (let attempt = 0; attempt < 55; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      let poll: Response;
      try {
        poll = await fetch(`${base}/api/v1/tasks/${encodeURIComponent(taskId)}`, {
          method: "GET",
          headers: { Authorization: `Bearer ${config.apiKey}` },
          signal: controller.signal,
        });
      } catch {
        if (controller.signal.aborted) {
          throw new ImageError("image_timeout", "这张画面生成得太久，先留作占位图。可以再试一次。", 504, "poll");
        }
        continue;
      }
      if (!poll.ok) {
        const detail = await readVendorError(poll);
        throw statusError(poll.status, "poll", detail.message, detail.code) ??
          new ImageError("image_unavailable", "图片服务这次没有完成这一张，请稍后再试。", 502, "poll", detail.code);
      }
      const task = (await poll.json().catch(() => null)) as DashScopeTask | null;
      const status = String(task?.output?.task_status ?? "").toUpperCase();
      if (status === "SUCCEEDED") {
        return checkImageSrc(task?.output?.results?.[0]?.url ?? "");
      }
      if (status === "FAILED" || status === "CANCELED") {
        const reason = (task?.output?.message ?? task?.message ?? "").trim().slice(0, 160);
        const vendorCode = (task?.output?.code ?? task?.code ?? "").trim().slice(0, 64);
        throw new ImageError(
          "image_rejected",
          `图片服务没有生成这一张${reason ? `：${reason}` : "，请确认模型和尺寸。"}${vendorCode ? `（${vendorCode}）` : ""}`,
          502,
          "task",
          vendorCode,
        );
      }
      if (status === "UNKNOWN") {
        throw new ImageError("image_api_incompatible", "图片接口不兼容：任务状态无法识别，请换用受支持的模型。", 502, "poll");
      }
    }
    throw new ImageError("image_timeout", "这张画面生成得太久，先留作占位图。可以再试一次。", 504, "task");
  } finally {
    clearTimeout(deadline);
  }
}

export async function generateSceneImage(
  config: ImageConfig,
  prompt: string,
  visualBible: string,
  mood = "",
): Promise<string> {
  const fullPrompt = buildPrompt(prompt, visualBible, mood);
  return config.protocol === "dashscope"
    ? generateDashScopeImage(config, fullPrompt)
    : generateOpenAIImage(config, fullPrompt);
}