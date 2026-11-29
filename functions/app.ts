import type {
  AchievementDef,
  BuildingRecord,
  Choice,
  FloorContent,
  FloorRecord,
  FloorStatus,
  GenerationOptions,
  ImageSpec,
  KeyKind,
  Linkage,
  LinkageEffect,
  LinkageRequirement,
  Scene,
  Store,
  UserRecord,
} from "./contract.ts";
import { createBlankFloor } from "./seed.ts";
import { evaluateBuildingAchievements, recordFloorEndings } from "./achievements.ts";
import {
  AuthError,
  SESSION_COOKIE,
  checkPassword,
  checkUsername,
  createSessionToken,
  hashPassword,
  hashToken,
  isAdminUser,
  publicUser,
  readCookie,
  sessionCookie,
  verifyPassword,
} from "./auth.ts";
import { missingRequestedChoices, normalizeGeneratedFloor } from "./normalize.ts";
import { completeJson, ModelError, readModelConfig, type ModelConfig } from "./model.ts";
import {
  buildChoiceSuggestMessage,
  buildFloorUserMessage,
  choiceRepairSystemPrompt,
  choiceSuggestSystemPrompt,
  floorSystemPrompt,
} from "./prompts.ts";
import { generateSceneImage, ImageError, readImageConfig, type ImageConfig } from "./image.ts";
import { validateFloor } from "./validate.ts";
import { decryptSecret, encryptSecret, keyStorageSecret, maskSecret } from "./keys.ts";
import {
  imageConfigFor,
  probeBaseFor,
  probeProvider,
  providerSupports,
  publicPresets,
  textConfigFor,
} from "./providers.ts";

export interface AppDeps {
  store: Store;
  getEnv: (name: string) => string | undefined;
}

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

const MAX_BODY_CHARS = 400_000;
const MAX_DREAM = 6000;
const MAX_CONTENT_CHARS = 350_000;
const SLOT_MIN = 1;
const SLOT_MAX = 400;
const RELEASE_BUILDING_ID = "8a7955b5-d7fb-41c2-b903-8f0327a8c925";
const SOUND_KEYS = ["bell", "steps", "wood", "whisper", "wind", "clock"];
const RATE_LIMIT = { max: 24, windowMs: 10 * 60 * 1000 };

const REVIEWER_BLOCKED_ACTIONS = new Set([
  "floor.blank",
  "floor.generate",
  "floor.choices.suggest",
  "floor.update",
  "floor.status",
  "floor.delete",
  "building.rename",
  "building.submit",
  "building.withdraw",
  "building.linkage.save",
  "generation.key.save",
  "generation.key.delete",
  "generation.key.test",
]);

const buckets = new Map<string, { count: number; reset: number }>();

function fail(code: string, message: string, status: number): Response {
  return Response.json({ ok: false, error: { code, message } }, { status, headers: HEADERS });
}

export function getEnv(name: string): string | undefined {
  const scope = globalThis as unknown as {
    Deno?: { env?: { get: (key: string) => string | undefined } };
    process?: { env?: Record<string, string | undefined> };
  };
  if (scope.Deno?.env?.get) return scope.Deno.env.get(name);
  return scope.process?.env?.[name];
}

export function adminIds(env: (name: string) => string | undefined): string[] {
  return (env("MENG_ADMIN_IDS") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function rateLimited(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  const now = Date.now();
  const bucket = buckets.get(ip);
  if (!bucket || bucket.reset <= now) {
    buckets.set(ip, { count: 1, reset: now + RATE_LIMIT.windowMs });
    if (buckets.size > 800) {
      for (const [key, value] of buckets) {
        if (value.reset <= now) buckets.delete(key);
      }
    }
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT.max;
}

function readText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function readBodyText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function readRequestedChoices(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value.slice(0, 6)) {
    const text = readText(item, 60);
    if (!text) continue;
    const key = text.replace(/\s+/g, "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

function readOptions(value: unknown): GenerationOptions {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const length = record.length === "short" || record.length === "long" ? record.length : "medium";
  const density = record.density === "many" ? "many" : "few";
  const mood = readText(record.mood, 60);
  const requestedChoices = readRequestedChoices(record.requestedChoices);
  return {
    length,
    density,
    ...(mood ? { mood } : {}),
    ...(requestedChoices.length > 0 ? { requestedChoices } : {}),
  };
}

function providerView(source: "site" | "own", config: { model: string; baseUrl: string }) {
  return {
    mode: source,
    model: config.model,
    mock: /127\.0\.0\.1|localhost/.test(config.baseUrl),
  };
}

function readKeyKind(value: unknown): KeyKind | null {
  return value === "text" || value === "image" ? value : null;
}

function readImages(value: unknown): FloorContent["images"] {
  const out: FloorContent["images"] = {};
  if (!value || typeof value !== "object") return out;
  for (const [rawKey, rawImage] of Object.entries(value as Record<string, unknown>).slice(0, 12)) {
    const key = readText(rawKey, 20);
    if (!key) continue;
    const image = rawImage && typeof rawImage === "object" ? (rawImage as Record<string, unknown>) : {};
    const src = readBodyText(image.src, 300_000);
    out[key] = {
      key,
      alt: readText(image.alt, 120),
      prompt: readBodyText(image.prompt, 1800),
      ...(src && /^(data:image\/|https?:\/\/|\/)/i.test(src) ? { src } : {}),
      label:
        typeof image.label === "string" && ["sample", "generated", "placeholder"].includes(image.label)
          ? (image.label as "sample" | "generated" | "placeholder")
          : "placeholder",
      ...(typeof image.note === "string" ? { note: readText(image.note, 200) } : {}),
    };
  }
  return out;
}

function readScenes(value: unknown): Scene[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 40).map((rawScene, index) => {
    const scene = rawScene && typeof rawScene === "object" ? (rawScene as Record<string, unknown>) : {};
    const choices: Choice[] = Array.isArray(scene.choices)
      ? scene.choices.slice(0, 8).map((rawChoice, choiceIndex) => {
          const choice = rawChoice && typeof rawChoice === "object" ? (rawChoice as Record<string, unknown>) : {};
          const x = typeof choice.x === "number" && Number.isFinite(choice.x) ? Math.min(98, Math.max(2, choice.x)) : undefined;
          const y = typeof choice.y === "number" && Number.isFinite(choice.y) ? Math.min(98, Math.max(2, choice.y)) : undefined;
          const clue = readText(choice.clue, 80);
          return {
            id: readText(choice.id, 40) || `c${choiceIndex + 1}`,
            label: readText(choice.label, 40),
            consequence: readText(choice.consequence, 180),
            next: readText(choice.next, 40),
            adapted: choice.adapted !== false,
            ...(x !== undefined && y !== undefined ? { x, y } : {}),
            ...(clue ? { clue } : {}),
          };
        })
      : [];
    return {
      id: readText(scene.id, 40) || `s${index + 1}`,
      title: readText(scene.title, 40),
      text: readBodyText(scene.text, 700),
      imageKey: readText(scene.imageKey, 20),
      adapted: Boolean(scene.adapted),
      sourceFacts: Array.isArray(scene.sourceFacts)
        ? scene.sourceFacts.slice(0, 3).map((item) => readText(item, 120)).filter(Boolean)
        : [],
      choices,
    };
  });
}

function readAchievements(value: unknown, scenes: Scene[]): AchievementDef[] {
  if (!Array.isArray(value)) return [];
  const endings = new Set(scenes.filter((scene) => scene.choices.length === 0).map((scene) => scene.id));
  const hasChoice = (sceneId: string, choiceId: string) =>
    scenes.some((scene) => scene.id === sceneId && scene.choices.some((choice) => choice.id === choiceId));
  const out: AchievementDef[] = [];
  const seenIds = new Set<string>();
  const seenTargets = new Set<string>();
  for (const raw of value.slice(0, 12)) {
    const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const name = readText(record.name, 24);
    const icon = readText(record.icon, 8).replace(/\s+/g, "");
    const description = readText(record.description, 120);
    const rawCondition =
      record.condition && typeof record.condition === "object" ? (record.condition as Record<string, unknown>) : null;
    let endingSceneId = readText(record.endingSceneId, 40);
    let condition: AchievementDef["condition"];
    let targetKey = "";
    if (rawCondition) {
      const sceneId = readText(rawCondition.sceneId, 40);
      if (rawCondition.type === "choice") {
        const choiceId = readText(rawCondition.choiceId, 40);
        if (!hasChoice(sceneId, choiceId)) continue;
        condition = { type: "choice", sceneId, choiceId };
        targetKey = `c:${sceneId}:${choiceId}`;
      } else if (rawCondition.type === "ending" && endings.has(sceneId)) {
        condition = { type: "ending", sceneId };
        targetKey = `e:${sceneId}`;
        endingSceneId = endingSceneId || sceneId;
      } else {
        continue;
      }
    } else if (endingSceneId && endings.has(endingSceneId)) {
      condition = { type: "ending", sceneId: endingSceneId };
      targetKey = `e:${endingSceneId}`;
    } else {
      continue;
    }
    if (!name || seenTargets.has(targetKey)) continue;
    let id = readText(record.id, 40) || `ach${out.length + 1}`;
    if (seenIds.has(id)) id = `${id}_${out.length + 1}`;
    seenIds.add(id);
    seenTargets.add(targetKey);
    out.push({
      id,
      name,
      icon: icon || "✦",
      description,
      ...(endingSceneId ? { endingSceneId } : {}),
      hidden: record.hidden !== false,
      condition,
    });
  }
  return out;
}

function readRequirement(value: unknown): LinkageRequirement | null {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  if (record.type === "choice") {
    const floorId = readText(record.floorId, 64);
    const sceneId = readText(record.sceneId, 40);
    const choiceId = readText(record.choiceId, 40);
    return floorId && sceneId && choiceId ? { type: "choice", floorId, sceneId, choiceId } : null;
  }
  if (record.type === "achievement") {
    const achievementId = readText(record.achievementId, 40);
    return achievementId ? { type: "achievement", achievementId } : null;
  }
  return null;
}

function sanitizeContent(raw: unknown, floorId: string): FloorContent {
  const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const scenes = readScenes(record.scenes);
  const content: FloorContent = {
    id: floorId,
    title: readText(record.title, 24) || "未命名的梦",
    subtitle: readText(record.subtitle, 40) || "主楼 · 新的一层",
    sourceDream: readBodyText(record.sourceDream, MAX_DREAM),
    mood: readText(record.mood, 60),
    facts: Array.isArray(record.facts) ? record.facts.slice(0, 8).map((item) => readText(item, 160)).filter(Boolean) : [],
    adaptationNotes: Array.isArray(record.adaptationNotes)
      ? record.adaptationNotes.slice(0, 6).map((item) => readText(item, 220)).filter(Boolean)
      : [],
    visualBible: readBodyText(record.visualBible, 500),
    images: readImages(record.images),
    scenes,
    achievements: readAchievements(record.achievements, scenes),
    createdAt: readBodyText(record.createdAt, 40) || new Date().toISOString(),
    sample: false,
  };
  if (JSON.stringify(content).length > MAX_CONTENT_CHARS) {
    throw new ContentError("content_too_large", "这一层的内容太大了，请删减后再保存。");
  }
  return content;
}

class ContentError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function coverFor(content: FloorContent): string | null {
  const door = content.images?.door?.src ?? Object.values(content.images ?? {})[0]?.src;
  if (typeof door === "string" && /^(\/|https?:\/\/)/i.test(door)) return door;
  return null;
}

function readLinkages(value: unknown): Linkage[] {
  if (!Array.isArray(value)) return [];
  const out: Linkage[] = [];
  for (const raw of value.slice(0, 40)) {
    const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const rawEffect = record.effect && typeof record.effect === "object" ? (record.effect as Record<string, unknown>) : {};
    const type = rawEffect.type;
    if (type !== "image" && type !== "line" && type !== "sound" && type !== "choice") continue;
    const triggerFloorId = readText(record.triggerFloorId, 64);
    const triggerSceneId = readText(record.triggerSceneId, 40);
    const triggerChoiceId = readText(record.triggerChoiceId, 40);
    const targetFloorId = readText(record.targetFloorId, 64);
    const targetSceneId = readText(record.targetSceneId, 40);
    if (!triggerFloorId || !triggerSceneId || !triggerChoiceId || !targetFloorId || !targetSceneId) continue;
    const effect: LinkageEffect = { type };
    if (type === "image") effect.imageKey = readText(rawEffect.imageKey, 20);
    if (type === "line") effect.text = readText(rawEffect.text, 220);
    if (type === "sound") {
      const sound = readText(rawEffect.sound, 20);
      effect.sound = SOUND_KEYS.includes(sound) ? sound : "bell";
    }
    if (type === "choice") {
      effect.choiceLabel = readText(rawEffect.choiceLabel, 40);
      effect.choiceConsequence = readText(rawEffect.choiceConsequence, 180);
      effect.choiceNext = readText(rawEffect.choiceNext, 40);
      effect.choiceClue = readText(rawEffect.choiceClue, 80);
      const choiceX =
        typeof rawEffect.choiceX === "number" && Number.isFinite(rawEffect.choiceX)
          ? Math.min(98, Math.max(2, rawEffect.choiceX))
          : undefined;
      const choiceY =
        typeof rawEffect.choiceY === "number" && Number.isFinite(rawEffect.choiceY)
          ? Math.min(98, Math.max(2, rawEffect.choiceY))
          : undefined;
      if (choiceX !== undefined && choiceY !== undefined) {
        effect.choiceX = choiceX;
        effect.choiceY = choiceY;
      }
    }
    const note = readText(record.note, 120);
    const requires = Array.isArray(record.requires)
      ? record.requires.slice(0, 8).map(readRequirement).filter((item): item is LinkageRequirement => item !== null)
      : [];
    out.push({
      id: readText(record.id, 40) || `l${out.length + 1}`,
      triggerFloorId,
      triggerSceneId,
      triggerChoiceId,
      targetFloorId,
      targetSceneId,
      effect,
      ...(requires.length > 0 ? { requires } : {}),
      ...(note ? { note } : {}),
    });
  }
  return out;
}

function linkedSceneIdsFor(floorId: string, linkages: Linkage[]): string[] {
  return linkages
    .filter((link) => link.targetFloorId === floorId && link.effect.type === "choice" && link.effect.choiceNext)
    .map((link) => link.effect.choiceNext as string);
}

function linkageIssues(linkages: Linkage[], floors: FloorRecord[]): string[] {
  const issues: string[] = [];
  const byId = new Map(floors.map((floor) => [floor.id, floor]));
  const seen = new Set<string>();
  for (const link of linkages) {
    const name = link.note || link.id;
    if (seen.has(link.id)) {
      issues.push(`联动「${name}」的编号重复了。`);
      continue;
    }
    seen.add(link.id);
    const trigger = byId.get(link.triggerFloorId);
    const target = byId.get(link.targetFloorId);
    if (!trigger || !target) {
      issues.push(`联动「${name}」指向了不在这栋楼里的楼层。`);
      continue;
    }
    const triggerScene = trigger.content.scenes.find((scene) => scene.id === link.triggerSceneId);
    if (!triggerScene) {
      issues.push(`联动「${name}」的触发场景不存在。`);
      continue;
    }
    if (!triggerScene.choices.some((choice) => choice.id === link.triggerChoiceId)) {
      issues.push(`联动「${name}」的触发选项不存在。`);
    }
    const targetScene = target.content.scenes.find((scene) => scene.id === link.targetSceneId);
    if (!targetScene) {
      issues.push(`联动「${name}」的目标场景不存在。`);
      continue;
    }
    for (const requirement of link.requires ?? []) {
      if (requirement.type === "choice") {
        const floor = byId.get(requirement.floorId);
        const scene = floor?.content.scenes.find((item) => item.id === requirement.sceneId);
        if (!scene || !scene.choices.some((choice) => choice.id === requirement.choiceId)) {
          issues.push(`联动「${name}」的前置选择不存在。`);
        }
      } else if (
        !floors.some((floor) =>
          (floor.content.achievements ?? []).some((achievement) => achievement.id === requirement.achievementId),
        )
      ) {
        issues.push(`联动「${name}」的前置成就不存在。`);
      }
    }
    if (link.effect.type === "image") {
      if (!link.effect.imageKey || !target.content.images?.[link.effect.imageKey]) {
        issues.push(`联动「${name}」要替换的画面不存在。`);
      }
    } else if (link.effect.type === "line") {
      if (!link.effect.text?.trim()) issues.push(`联动「${name}」还没有写要出现的句子。`);
    } else if (link.effect.type === "choice") {
      if (!link.effect.choiceLabel?.trim()) issues.push(`联动「${name}」追加的选项没有文字。`);
      if (!link.effect.choiceNext || !target.content.scenes.some((scene) => scene.id === link.effect.choiceNext)) {
        issues.push(`联动「${name}」追加的选项没有指向有效场景。`);
      }
    }
  }
  return issues;
}

function buildingStatus(floors: FloorRecord[]): FloorStatus {
  if (floors.some((floor) => floor.status === "submitted")) return "submitted";
  if (floors.some((floor) => floor.status === "approved")) return "approved";
  if (floors.some((floor) => floor.status === "rejected")) return "rejected";
  if (floors.some((floor) => floor.status === "open")) return "open";
  return "draft";
}

function floorSummary(floor: FloorRecord) {
  return {
    id: floor.id,
    slot: floor.slot,
    title: floor.content.title,
    subtitle: floor.content.subtitle,
    mood: floor.content.mood ?? "",
    cover: floor.cover ?? "/images/door.jpg",
    scenes: floor.content.scenes?.length ?? 0,
  };
}

function toCommunityBuilding(building: BuildingRecord, floors: FloorRecord[]) {
  const approved = floors.filter((floor) => floor.status === "approved");
  const lead = approved[0];
  return {
    id: building.id,
    ownerId: building.ownerId,
    displayName: building.displayName,
    author: lead?.authorName ?? building.displayName,
    cover: lead?.cover ?? "/images/door.jpg",
    mood: lead?.content.mood ?? "",
    floorCount: approved.length,
    floors: approved.map(floorSummary),
    updatedAt: approved.reduce((latest, floor) => (floor.updatedAt > latest ? floor.updatedAt : latest), building.createdAt),
  };
}

function canEditStatus(status: FloorStatus): boolean {
  return status === "draft" || status === "open" || status === "rejected";
}

export function createApp(deps: AppDeps) {
  const { store, getEnv: env } = deps;

  async function sessionUser(request: Request): Promise<UserRecord | null> {
    const token = readCookie(request, SESSION_COOKIE);
    if (!token) return null;
    const tokenHash = await hashToken(token);
    const session = await store.findSession(tokenHash);
    if (!session || session.expiresAt <= new Date().toISOString()) return null;
    return store.findUserById(session.userId);
  }

  async function startSession(request: Request, user: UserRecord) {
    const token = createSessionToken();
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    await store.insertSession({
      tokenHash: await hashToken(token),
      userId: user.id,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    });
    return {
      "Set-Cookie": sessionCookie(request, token),
    };
  }

  function adminFor(user: UserRecord | null): boolean {
    return isAdminUser(user, env);
  }

  function userPayload(user: UserRecord) {
    return publicUser(user, adminFor(user));
  }

  function modelConfig(): ModelConfig | null {
    return readModelConfig(env);
  }

  function imageConfig(): ImageConfig | null {
    return readImageConfig(env);
  }

  function encryptionSecret(): string | null {
    return keyStorageSecret(env);
  }

  async function savedKey(userId: string, kind: KeyKind) {
    const bundle = await store.getKeys(userId);
    return bundle[kind] ?? null;
  }

  async function decryptedKey(userId: string, kind: KeyKind): Promise<string | null> {
    const secret = encryptionSecret();
    if (!secret) return null;
    const stored = await savedKey(userId, kind);
    if (!stored) return null;
    return decryptSecret(secret, stored.cipher);
  }

  function releaseBuildingId(): string {
    return (env("MENG_FEATURED_BUILDING_ID") ?? "").trim() || RELEASE_BUILDING_ID;
  }

  function isReleaseBuilding(buildingId: string): boolean {
    return buildingId === releaseBuildingId();
  }

  async function personalTextConfig(userId: string): Promise<ModelConfig> {
    if (!encryptionSecret()) {
      throw new ModelError(
        "key_storage_unavailable",
        "服务器还没有开启 Key 加密，暂时不能保存自己的 API。请稍后再试，或先从空白层手写。",
        503,
      );
    }
    const stored = await savedKey(userId, "text");
    if (!stored) {
      throw new ModelError(
        "personal_key_missing",
        "还没有配置自己的文字 API。先去「API 设置」填写并检测连接，再回来生成。",
        409,
      );
    }
    const apiKey = await decryptSecret(encryptionSecret() as string, stored.cipher);
    if (!apiKey) {
      throw new ModelError("key_unreadable", "保存的 Key 读不出来了，请在生成设置里重新填写一次。", 503);
    }
    const config = textConfigFor(env, stored.provider, apiKey);
    if (!config) {
      throw new ModelError("provider_unsupported", "这组配置不支持文字生成，请换一个服务商。", 400);
    }
    return config;
  }

  async function personalImageConfig(userId: string): Promise<ImageConfig> {
    if (!encryptionSecret()) {
      throw new ModelError(
        "key_storage_unavailable",
        "服务器还没有开启 Key 加密，暂时不能保存自己的 API。插画可以先保留占位图。",
        503,
      );
    }
    const stored = await savedKey(userId, "image");
    if (!stored) {
      throw new ModelError(
        "personal_image_key_missing",
        "还没有配置自己的插画 API。先去「API 设置」填写并检测连接，画面会先保留占位图。",
        409,
      );
    }
    const apiKey = await decryptSecret(encryptionSecret() as string, stored.cipher);
    if (!apiKey) {
      throw new ModelError("key_unreadable", "保存的 Key 读不出来了，请在生成设置里重新填写一次。", 503);
    }
    const config = imageConfigFor(env, stored.provider, apiKey);
    if (!config) {
      throw new ModelError("provider_unsupported", "这组配置不支持插画生成，请换一个服务商。", 400);
    }
    return config;
  }

  async function textConfigForSource(userId: string): Promise<ModelConfig> {
    return personalTextConfig(userId);
  }

  async function imageConfigForSource(userId: string): Promise<ImageConfig> {
    return personalImageConfig(userId);
  }

  async function textKeyReady(userId: string): Promise<boolean> {
    return Boolean(await savedKey(userId, "text"));
  }

  async function keyView(userId: string, kind: KeyKind) {
    const stored = await savedKey(userId, kind);
    if (!stored) return null;
    const plain = await decryptedKey(userId, kind);
    return {
      kind,
      provider: stored.provider,
      masked: plain ? maskSecret(plain) : "••••",
      updatedAt: stored.updatedAt,
    };
  }

  async function generateContent(
    config: ModelConfig,
    dream: string,
    options: GenerationOptions,
  ): Promise<FloorContent> {
    const raw = await completeJson(config, floorSystemPrompt(options), buildFloorUserMessage(dream, options));
    let generated = normalizeGeneratedFloor(raw, dream, options);
    const requested = options.requestedChoices ?? [];
    if (requested.length > 0) {
      const missing = missingRequestedChoices(generated, requested);
      if (missing.length > 0) {
        const repairedRaw = await completeJson(
          config,
          choiceRepairSystemPrompt(),
          JSON.stringify(
            {
              dream,
              mood: generated.mood,
              requestedChoices: requested,
              missingChoices: missing,
              floor: generated,
            },
            null,
            2,
          ),
        );
        generated = normalizeGeneratedFloor(repairedRaw, dream, options);
        const stillMissing = missingRequestedChoices(generated, requested);
        if (stillMissing.length > 0) {
          throw new ModelError(
            "requested_choices_missing",
            `模型没有把这几条选择放进楼层：${stillMissing.join("、")}。可以再试一次，或把动作写得更简短具体。`,
            502,
          );
        }
      }
    }
    const id = "pending";
    const content: FloorContent = {
      ...generated,
      id,
      sourceDream: dream,
      createdAt: new Date().toISOString(),
      sample: false,
      images: Object.fromEntries(
        Object.entries(generated.images).map(([key, image]) => [
          key,
          { key, alt: image.alt, prompt: image.prompt, label: "placeholder" as const },
        ]),
      ),
    };
    return content;
  }

  async function requireFloor(floorId: string): Promise<FloorRecord | null> {
    if (!floorId) return null;
    return store.getFloor(floorId);
  }

  function visibleFloors(floors: FloorRecord[], viewerId: string, admin: boolean): FloorRecord[] {
    return floors.filter((floor) => floor.ownerId === viewerId || floor.status === "approved" || admin);
  }

  async function playContextFor(
    building: BuildingRecord,
    floors: FloorRecord[],
    viewerId: string,
    admin: boolean,
  ) {
    const visible = visibleFloors(floors, viewerId, admin);
    const ids = new Set(visible.map((floor) => floor.id));
    const progressByFloor: Record<string, unknown[]> = {};
    for (const floor of visible) {
      progressByFloor[floor.id] = await store.getProgress(floor.id, viewerId);
    }
    const unlocked = await store.listAchievements(viewerId, building.id);
    const unlockedIds = new Set(unlocked.map((row) => row.achievementId));
    function choiceMade(floorId: string, sceneId: string, choiceId: string): boolean {
      const records = progressByFloor[floorId];
      if (!Array.isArray(records)) return false;
      return records.some((raw) => {
        const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
        return record.sceneId === sceneId && record.choiceId === choiceId;
      });
    }
    function requirementsMet(link: Linkage): boolean {
      if (!link.requires || link.requires.length === 0) return true;
      return link.requires.every((requirement) =>
        requirement.type === "choice"
          ? choiceMade(requirement.floorId, requirement.sceneId, requirement.choiceId)
          : unlockedIds.has(requirement.achievementId),
      );
    }
    const activeLinkages = building.linkages.filter(
      (link) =>
        ids.has(link.triggerFloorId) &&
        ids.has(link.targetFloorId) &&
        choiceMade(link.triggerFloorId, link.triggerSceneId, link.triggerChoiceId) &&
        requirementsMet(link),
    );
    return {
      buildingId: building.id,
      buildingName: building.displayName,
      floors: visible.map((floor) => ({
        id: floor.id,
        slot: floor.slot,
        title: floor.content.title,
        status: floor.status,
      })),
      linkages: activeLinkages,
      progressByFloor,
      unlockedAchievements: [...unlockedIds],
    };
  }

  return async function handle(request: Request, context: unknown = {}): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const matched = /^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/.exec(pathname);
    const root = pathname === "/";
    if (!matched && !root) return fail("not_found", "没有这个接口。", 404);
    const path = root ? "/" : matched?.[1] || "/";
    if (path !== "/") return fail("not_found", "没有这个接口。", 404);

    if (request.method === "GET") {
      return Response.json(
        {
          ok: true,
          service: "meng",
          configured: { model: Boolean(modelConfig()), image: Boolean(imageConfig()) },
        },
        { headers: HEADERS },
      );
    }
    if (request.method !== "POST") {
      return Response.json(
        { ok: false, error: { code: "method_not_allowed", message: "只支持 GET 与 POST。" } },
        { status: 405, headers: { ...HEADERS, Allow: "GET, POST" } },
      );
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return fail("unsupported_media_type", "请用 JSON 提交内容。", 415);
    }
    const rawBody = await request.text().catch(() => "");
    if (!rawBody) return fail("empty_body", "没有收到内容。", 400);
    if (rawBody.length > MAX_BODY_CHARS) return fail("payload_too_large", "提交内容太长了。", 413);

    let payload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
      payload = parsed as Record<string, unknown>;
    } catch {
      return fail("invalid_json", "提交格式不对，请刷新页面后再试。", 400);
    }

    const action = typeof payload.action === "string" ? payload.action : "";

    try {
      if (action === "auth.register") {
        if (rateLimited(request)) return fail("rate_limited", "尝试次数有点多，请过一会儿再试。", 429);
        const username = checkUsername(readBodyText(payload.username, 40));
        const password = checkPassword(readBodyText(payload.password, 128));
        const displayName = readText(payload.displayName, 24) || username;
        const existing = await store.findUserByUsername(username);
        if (existing) return fail("username_taken", "这个用户名已经有人用了，换一个试试。", 409);
        const reserved = (env("MENG_ADMIN_USERNAMES") ?? "")
          .split(",")
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean)
          .includes(username);
        let isAdmin = false;
        if (reserved) {
          const setupCode = env("MENG_ADMIN_SETUP_CODE") ?? "";
          if (!setupCode) {
            return fail("admin_code_unavailable", "这个用户名需要先在服务端配置管理员邀请码。", 403);
          }
          if (readBodyText(payload.adminCode, 120) !== setupCode) {
            return fail("admin_code_required", "管理员用户名需要正确的邀请码。", 403);
          }
          isAdmin = true;
        }
        const user = await store.insertUser({
          id: crypto.randomUUID(),
          username,
          displayName,
          passwordHash: await hashPassword(password),
          isAdmin,
        });
        const cookies = await startSession(request, user);
        return Response.json(
          { ok: true, user: userPayload(user), admin: adminFor(user) },
          { headers: { ...HEADERS, ...cookies } },
        );
      }

      if (action === "auth.login") {
        if (rateLimited(request)) return fail("rate_limited", "尝试次数有点多，请过一会儿再试。", 429);
        const username = readBodyText(payload.username, 40).trim().toLowerCase();
        const password = readBodyText(payload.password, 128);
        const user = username ? await store.findUserByUsername(username) : null;
        if (!user || !(await verifyPassword(password, user.passwordHash))) {
          return fail("bad_credentials", "用户名或密码不对。", 401);
        }
        const cookies = await startSession(request, user);
        return Response.json(
          { ok: true, user: userPayload(user), admin: adminFor(user) },
          { headers: { ...HEADERS, ...cookies } },
        );
      }

      if (action === "auth.logout") {
        const token = readCookie(request, SESSION_COOKIE);
        if (token) await store.expireSession(await hashToken(token));
        return Response.json(
          { ok: true },
          { headers: { ...HEADERS, "Set-Cookie": sessionCookie(request, null) } },
        );
      }

      const user = await sessionUser(request);
      if (!user) return fail("login_required", "请先登录，再进入梦境公寓。", 401);
      const userId = user.id;
      const admin = adminFor(user);

      if (admin && REVIEWER_BLOCKED_ACTIONS.has(action)) {
        return fail(
          "reviewer_not_allowed",
          "审核员账号只使用审核工作台，不能新建、生成、编辑或投稿梦楼。",
          403,
        );
      }

      if (action === "me") {
        return Response.json({ ok: true, user: userPayload(user), admin }, { headers: HEADERS });
      }

      if (action === "generation.settings") {
        const textKey = await keyView(userId, "text");
        const imageKey = await keyView(userId, "image");
        return Response.json(
          {
            ok: true,
            settings: {
              keys: { text: textKey, image: imageKey },
              keyStorageReady: Boolean(encryptionSecret()),
              providers: publicPresets(env),
            },
          },
          { headers: HEADERS },
        );
      }

      if (action === "generation.key.save") {
        const kind = readKeyKind(payload.kind);
        if (!kind) return fail("invalid_kind", "只能保存文字或插画的 Key。", 400);
        const provider = readText(payload.provider, 40);
        if (!providerSupports(env, provider, kind)) {
          return fail(
            "provider_unsupported",
            kind === "text" ? "这个服务商不支持文字生成。" : "这个服务商不支持插画生成。",
            400,
          );
        }
        const apiKey = readBodyText(payload.apiKey, 300).trim();
        if (apiKey.length < 8) return fail("invalid_key", "这把 Key 看起来太短了，请粘贴完整。", 400);
        const secret = encryptionSecret();
        if (!secret) {
          return fail(
            "key_storage_unavailable",
            "服务器还没有配置 Key 加密密钥，暂时不能保存自己的 API。",
            503,
          );
        }
        const updatedAt = new Date().toISOString();
        await store.saveKey(userId, {
          kind,
          provider,
          cipher: await encryptSecret(secret, apiKey),
          updatedAt,
        });
        return Response.json(
          { ok: true, key: { kind, provider, masked: maskSecret(apiKey), updatedAt } },
          { headers: HEADERS },
        );
      }

      if (action === "generation.key.delete") {
        const kind = readKeyKind(payload.kind);
        if (!kind) return fail("invalid_kind", "只能删除文字或插画的 Key。", 400);
        await store.deleteKey(userId, kind);
        return Response.json({ ok: true, key: null }, { headers: HEADERS });
      }

      if (action === "generation.key.test") {
        const kind = readKeyKind(payload.kind);
        if (!kind) return fail("invalid_kind", "只能检测文字或插画的 Key。", 400);
        const stored = await savedKey(userId, kind);
        if (!stored) {
          return fail("personal_key_missing", "还没有填写自己的 Key，无法检测。", 409);
        }
        const apiKey = await decryptedKey(userId, kind);
        if (!apiKey) {
          return fail("key_unreadable", "保存的 Key 读不出来了，请重新填写一次。", 503);
        }
        const config =
          kind === "text"
            ? textConfigFor(env, stored.provider, apiKey)
            : imageConfigFor(env, stored.provider, apiKey);
        if (!config) return fail("provider_unsupported", "这个服务商不支持这种生成。", 400);
        const result = await probeProvider(
          probeBaseFor(env, stored.provider, kind) || config.baseUrl,
          apiKey,
          kind,
          kind === "image" ? (config as ImageConfig).protocol ?? "openai" : "openai",
        );
        return Response.json(
          { ok: true, result: { ...result, provider: stored.provider } },
          { headers: HEADERS },
        );
      }

      if (action === "building.rename") {
        const displayName = readText(payload.displayName, 24);
        if (!displayName) return fail("invalid_name", "楼名不能为空。", 400);
        const building = await store.getOrCreateBuilding(userId, user.displayName);
        const updated = await store.setBuildingName(building.id, userId, displayName);
        if (!updated) return fail("building_not_found", "没有找到可以改名的梦楼。", 404);
        return Response.json({ ok: true, building: updated }, { headers: HEADERS });
      }

      if (action === "building") {
        const building = await store.getOrCreateBuilding(userId, user.displayName);
        const floors = await store.listFloors(userId);
        return Response.json(
          { ok: true, building: { ...building, status: buildingStatus(floors) }, floors },
          { headers: HEADERS },
        );
      }

      if (action === "floor.get") {
        const floor = await requireFloor(readText(payload.floorId, 64));
        if (!floor) return fail("floor_not_found", "这一层不存在，可能已被作者收回。", 404);
        const owner = floor.ownerId === userId;
        if (!owner && floor.status !== "approved" && !admin) {
          return fail("floor_private", "这一层还没有公开，只有作者能打开。", 403);
        }
        if (!owner && !admin && !isReleaseBuilding(floor.buildingId)) {
          return fail("building_private", "这栋楼已经撤下，只有作者能打开。", 403);
        }
        const building =
          (await store.getBuilding(floor.buildingId)) ??
          ({
            id: floor.buildingId,
            ownerId: floor.ownerId,
            displayName: floor.authorName,
            createdAt: floor.createdAt,
            linkages: [],
            publishedAt: null,
          } satisfies BuildingRecord);
        const buildingFloors =
          building.id === floor.buildingId ? await store.listBuildingFloors(building.id) : [floor];
        const play = await playContextFor(
          building,
          buildingFloors.length > 0 ? buildingFloors : [floor],
          userId,
          admin,
        );
        return Response.json(
          {
            ok: true,
            floor,
            canEdit: owner && canEditStatus(floor.status),
            canPlay: owner || floor.status === "approved" || admin,
            owner,
            play,
          },
          { headers: HEADERS },
        );
      }

      if (action === "floor.blank") {
        const slot = Number(payload.slot);
        if (!Number.isInteger(slot) || slot < SLOT_MIN || slot > SLOT_MAX) {
          return fail("invalid_slot", "请选择有效的楼层编号。", 400);
        }
        const building = await store.getOrCreateBuilding(userId, user.displayName);
        const floors = await store.listFloors(userId);
        if (floors.length >= SLOT_MAX) {
          return fail("too_many_floors", "这一栋楼已经写满了，先整理一些楼层再建新的。", 409);
        }
        if (floors.length === 0 && !admin && !(await textKeyReady(userId))) {
          return fail(
            "api_key_required",
            "建造梦楼前，先在「API 设置」里填写文字 API 并检测连接。已有的楼和草稿不受影响。",
            409,
          );
        }
        if (floors.some((floor) => floor.slot === slot)) {
          return fail("slot_taken", "这一层已经有一场梦了，请换一层。", 409);
        }
        const floor = await store.insertFloor({
          ownerId: userId,
          buildingId: building.id,
          slot,
          authorName: user.displayName,
          status: "draft",
          content: createBlankFloor(""),
          cover: null,
          reviewNote: null,
          submittedAt: null,
        });
        return Response.json({ ok: true, floor }, { headers: HEADERS });
      }

      if (action === "floor.choices.suggest") {
        if (rateLimited(request)) return fail("rate_limited", "今天的生成次数有点多，先歇一会儿再试。", 429);
        const dream = readBodyText(payload.dream, MAX_DREAM);
        if (dream.length < 10) return fail("dream_too_short", "先写几句原梦，建议才有地方落。", 400);
        const mood = readText(payload.mood, 60);
        const config = await textConfigForSource(userId);
        const raw = await completeJson(
          config,
          choiceSuggestSystemPrompt(),
          buildChoiceSuggestMessage(dream, mood),
        );
        const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
        const suggestions = Array.isArray(record.choices)
          ? record.choices
              .map((item) => readText(item, 60))
              .filter(Boolean)
              .filter((item, index, list) => list.indexOf(item) === index)
              .slice(0, 5)
          : [];
        if (suggestions.length < 2) {
          throw new ModelError("bad_model_output", "模型这次没有给出可用的选项，请再试一次。", 502);
        }
        return Response.json(
          {
            ok: true,
            suggestions,
            source: "own",
            usage: null,
            provider: providerView("own", config),
          },
          { headers: HEADERS },
        );
      }

      if (action === "floor.generate") {
        if (rateLimited(request)) return fail("rate_limited", "今天的生成次数有点多，先歇一会儿再试。", 429);
        const dream = readBodyText(payload.dream, MAX_DREAM);
        if (dream.length < 20) return fail("dream_too_short", "请至少写下几句梦，楼层才有东西可搭。", 400);
        const slot = Number(payload.slot);
        if (!Number.isInteger(slot) || slot < SLOT_MIN || slot > SLOT_MAX) {
          return fail("invalid_slot", "请选择有效的楼层编号。", 400);
        }
        const building = await store.getOrCreateBuilding(userId, user.displayName);
        const floors = await store.listFloors(userId);
        if (floors.length >= SLOT_MAX) {
          return fail("too_many_floors", "这一栋楼已经写满了，先整理一些楼层再建新的。", 409);
        }
        const existing = floors.find((floor) => floor.slot === slot);
        if (existing) return fail("slot_taken", "这一层已经有一场梦了，请换一层。", 409);
        const options = readOptions(payload.options);
        const config = await textConfigForSource(userId);
        const content = await generateContent(config, dream, options);
        const floor = await store.insertFloor({
          ownerId: userId,
          buildingId: building.id,
          slot,
          authorName: user.displayName,
          status: "draft",
          content: { ...content, id: "" },
          cover: null,
          reviewNote: null,
          submittedAt: null,
        });
        return Response.json(
          { ok: true, floor, source: "own", usage: null, provider: providerView("own", config) },
          { headers: HEADERS },
        );
      }

      if (action === "floor.update") {
        const floor = await requireFloor(readText(payload.floorId, 64));
        if (!floor) return fail("floor_not_found", "这一层不存在。", 404);
        if (floor.ownerId !== userId) return fail("not_owner", "只有作者能编辑自己的楼。", 403);
        if (!canEditStatus(floor.status)) {
          return fail("floor_locked", "投稿或公开中的楼层不能直接修改，请先撤回。", 409);
        }
        let content: FloorContent;
        try {
          content = sanitizeContent(payload.content, floor.id);
        } catch (error) {
          if (error instanceof ContentError) return fail(error.code, error.message, 413);
          throw error;
        }
        const updated = await store.updateFloor(floor.id, userId, {
          content,
          cover: coverFor(content),
          updatedAt: new Date().toISOString(),
        });
        if (!updated) return fail("floor_not_found", "这一层不存在。", 404);
        return Response.json({ ok: true, floor: updated }, { headers: HEADERS });
      }

      if (action === "floor.status") {
        const floor = await requireFloor(readText(payload.floorId, 64));
        if (!floor) return fail("floor_not_found", "这一层不存在。", 404);
        if (floor.ownerId !== userId) return fail("not_owner", "只有作者能处理自己的楼层。", 403);
        const next = readText(payload.status, 20);
        const note = readText(payload.note, 300);
        const ownerBuilding = await store.getBuilding(floor.buildingId);
        const linkedIds = linkedSceneIdsFor(floor.id, ownerBuilding?.linkages ?? []);
        if (next === "open") {
          if (!canEditStatus(floor.status) && floor.status !== "submitted") {
            return fail("status_conflict", "这一层的状态不能直接开放。", 409);
          }
          const issues = validateFloor(floor.content, linkedIds);
          if (issues.length > 0) {
            return fail("floor_incomplete", issues[0].message, 409);
          }
          const updated = await store.updateFloor(floor.id, userId, {
            status: "open",
            submittedAt: null,
            updatedAt: new Date().toISOString(),
          });
          return Response.json({ ok: true, floor: updated }, { headers: HEADERS });
        }
        if (next === "submit") {
          if (floor.status === "submitted") return fail("status_conflict", "这一层已经在审核中了。", 409);
          if (floor.status === "approved") return fail("status_conflict", "这一层已经在社区里了。", 409);
          if (!canEditStatus(floor.status)) return fail("status_conflict", "当前状态不能投稿。", 409);
          const issues = validateFloor(floor.content, linkedIds);
          if (issues.length > 0) {
            return fail("floor_incomplete", `还不能投稿：${issues[0].message}`, 409);
          }
          if (!floor.content.scenes?.length) return fail("floor_incomplete", "这一层还没有场景。", 409);
          const updated = await store.updateFloor(floor.id, userId, {
            status: "submitted",
            submittedAt: new Date().toISOString(),
            reviewNote: null,
            updatedAt: new Date().toISOString(),
          });
          return Response.json({ ok: true, floor: updated }, { headers: HEADERS });
        }
        if (next === "withdraw") {
          if (floor.status !== "submitted" && floor.status !== "approved") {
            return fail("status_conflict", "这一层没有在投稿或公开中。", 409);
          }
          const updated = await store.updateFloor(floor.id, userId, {
            status: "open",
            submittedAt: null,
            updatedAt: new Date().toISOString(),
          });
          return Response.json({ ok: true, floor: updated }, { headers: HEADERS });
        }
        if (next === "draft") {
          if (floor.status !== "open" && floor.status !== "rejected") {
            return fail("status_conflict", "这一层不能退回草稿。", 409);
          }
          const updated = await store.updateFloor(floor.id, userId, {
            status: "draft",
            updatedAt: new Date().toISOString(),
          });
          return Response.json({ ok: true, floor: updated }, { headers: HEADERS });
        }
        return fail("unknown_status", "无法识别这个状态。", 400);
      }

      if (action === "floor.delete") {
        const floor = await requireFloor(readText(payload.floorId, 64));
        if (!floor) return fail("floor_not_found", "这一层不存在。", 404);
        if (floor.ownerId !== userId) return fail("not_owner", "只有楼主能删除自己的楼层。", 403);
        if (floor.status !== "draft" && floor.status !== "rejected") {
          return fail(
            "floor_locked",
            "已开放、待审核和已公开的楼层不能直接删除，请先恢复为草稿。",
            409,
          );
        }
        const building = await store.getBuilding(floor.buildingId);
        let keptLinkages: Linkage[] | null = null;
        let removedLinkages = 0;
        if (building && building.ownerId === userId) {
          keptLinkages = building.linkages.filter(
            (link) =>
              link.triggerFloorId !== floor.id &&
              link.targetFloorId !== floor.id &&
              !(link.requires ?? []).some(
                (requirement) => requirement.type === "choice" && requirement.floorId === floor.id,
              ),
          );
          removedLinkages = building.linkages.length - keptLinkages.length;
          if (removedLinkages > 0) await store.setBuildingLinkages(building.id, userId, keptLinkages);
        }
        const deleted = await store.deleteFloor(floor.id, userId);
        if (!deleted) return fail("floor_not_found", "这一层已经不存在了。", 404);
        await store.deleteFloorProgress(floor.id);
        await store.deleteFloorEndings(floor.id);
        const floors = await store.listFloors(userId);
        return Response.json(
          {
            ok: true,
            floorId: floor.id,
            slot: floor.slot,
            removedLinkages,
            building: building
              ? {
                  ...building,
                  linkages: keptLinkages ?? building.linkages,
                  status: buildingStatus(floors),
                }
              : null,
            floors,
          },
          { headers: HEADERS },
        );
      }

      if (action === "building.submit") {
        const building = await store.getOrCreateBuilding(userId, user.displayName);
        const floors = await store.listFloors(userId);
        const candidates = floors.filter((floor) => floor.status === "open" || floor.status === "rejected");
        if (candidates.length === 0) {
          return fail(
            "nothing_to_submit",
            floors.some((floor) => floor.status === "approved")
              ? "这一栋楼已经在社区里了，没有新的楼层需要投稿。"
              : "还没有可以投稿的楼层。草稿不会随楼公开，请先把要公开的楼层设为开放。",
            409,
          );
        }
        const requestedIds = Array.isArray(payload.floorIds)
          ? payload.floorIds.filter((item): item is string => typeof item === "string").slice(0, 400)
          : null;
        let selected = candidates;
        if (requestedIds) {
          const wanted = new Set(requestedIds);
          const invalid = requestedIds.some((id) => !candidates.some((floor) => floor.id === id));
          if (invalid) {
            return fail("invalid_floor_selection", "只能投稿这栋楼里已开放或已退回的楼层。", 409);
          }
          selected = candidates.filter((floor) => wanted.has(floor.id));
          if (selected.length === 0) {
            return fail("nothing_selected", "还没有选中要公开的楼层。", 400);
          }
        }
        for (const floor of selected) {
          const issues = validateFloor(floor.content, linkedSceneIdsFor(floor.id, building.linkages));
          if (issues.length > 0) {
            return fail(
              "floor_incomplete",
              `「${floor.content.title || `第 ${floor.slot} 层`}」还不能投稿：${issues[0].message}`,
              409,
            );
          }
        }
        const now = new Date().toISOString();
        const updatedFloors: FloorRecord[] = [];
        for (const floor of selected) {
          const updated = await store.updateFloor(floor.id, userId, {
            status: "submitted",
            submittedAt: now,
            reviewNote: null,
            updatedAt: now,
          });
          if (updated) updatedFloors.push(updated);
        }
        const finalFloors = floors.map((floor) => updatedFloors.find((item) => item.id === floor.id) ?? floor);
        return Response.json(
          {
            ok: true,
            building: { ...building, status: buildingStatus(finalFloors), linkages: building.linkages },
            floors: finalFloors,
          },
          { headers: HEADERS },
        );
      }

      if (action === "building.withdraw") {
        const building = await store.getOrCreateBuilding(userId, user.displayName);
        const floors = await store.listFloors(userId);
        const scope = readText(payload.scope, 20) === "all" ? "all" : "pending";
        const candidates = floors.filter(
          (floor) => floor.status === "submitted" || (scope === "all" && floor.status === "approved"),
        );
        if (candidates.length === 0) {
          return fail(
            "nothing_to_withdraw",
            scope === "all" ? "这一栋楼现在没有公开或审核中的楼层。" : "这一栋楼没有在审核中的楼层。",
            409,
          );
        }
        const now = new Date().toISOString();
        const updatedFloors: FloorRecord[] = [];
        for (const floor of candidates) {
          const updated = await store.updateFloor(floor.id, userId, {
            status: "open",
            submittedAt: null,
            updatedAt: now,
          });
          if (updated) updatedFloors.push(updated);
        }
        const finalFloors = floors.map((floor) => updatedFloors.find((item) => item.id === floor.id) ?? floor);
        return Response.json(
          {
            ok: true,
            building: { ...building, status: buildingStatus(finalFloors) },
            floors: finalFloors,
          },
          { headers: HEADERS },
        );
      }

      if (action === "building.linkage.save") {
        const requestedId = readText(payload.buildingId, 64);
        const building = requestedId
          ? await store.getBuilding(requestedId)
          : await store.getOrCreateBuilding(userId, user.displayName);
        if (!building) return fail("building_not_found", "这一栋楼不存在。", 404);
        if (building.ownerId !== userId) return fail("not_owner", "只有这一栋楼的作者能配置联动。", 403);
        const floors = await store.listBuildingFloors(building.id);
        const linkages = readLinkages(payload.linkages);
        const issues = linkageIssues(linkages, floors);
        if (issues.length > 0) return fail("linkage_incomplete", issues[0], 409);
        const updated = await store.setBuildingLinkages(building.id, userId, linkages);
        if (!updated) return fail("building_not_found", "这一栋楼不存在。", 404);
        return Response.json(
          {
            ok: true,
            building: { ...updated, status: buildingStatus(floors) },
            linkages: updated.linkages,
          },
          { headers: HEADERS },
        );
      }

      if (action === "community") {
        const building = await store.getBuilding(releaseBuildingId());
        const cards = [];
        if (building) {
          const floors = await store.listBuildingFloors(building.id);
          if (floors.some((floor) => floor.status === "approved")) {
            cards.push({ ...toCommunityBuilding(building, floors), featured: true });
          }
        }
        return Response.json({ ok: true, buildings: cards }, { headers: HEADERS });
      }

      if (action === "community.building") {
        const building = await store.getBuilding(readText(payload.buildingId, 64));
        if (!building) return fail("building_not_found", "这一栋楼不存在，可能已被作者收回。", 404);
        if (!admin && building.ownerId !== userId && !isReleaseBuilding(building.id)) {
          return fail("building_private", "这栋楼已经撤下，暂时不在社区里。", 403);
        }
        const floors = await store.listBuildingFloors(building.id);
        const approved = floors.filter((floor) => floor.status === "approved");
        if (approved.length === 0) {
          return fail(
            "building_private",
            building.publishedAt
              ? "这栋楼已经从社区撤下，等作者重新投稿并通过审核后会再次出现。"
              : "这一栋楼还没有公开的楼层。",
            403,
          );
        }
        const first = approved[0];
        return Response.json(
          {
            ok: true,
            building: {
              id: building.id,
              ownerId: building.ownerId,
              displayName: building.displayName,
              author: first.authorName,
              cover: first.cover ?? "/images/door.jpg",
              mood: first.content.mood ?? "",
              floorCount: approved.length,
              floors: approved.map(floorSummary),
              updatedAt: toCommunityBuilding(building, floors).updatedAt,
            },
          },
          { headers: HEADERS },
        );
      }

      if (action === "admin.services") {
        if (!admin) return fail("not_admin", "只有管理员能看服务状态。", 403);
        const text = modelConfig();
        const image = imageConfig();
        const [textProbe, imageProbe] = await Promise.all([
          text ? probeProvider(text.baseUrl, text.apiKey, "text") : Promise.resolve(null),
          image ? probeProvider(image.baseUrl, image.apiKey, "image") : Promise.resolve(null),
        ]);
        return Response.json(
          {
            ok: true,
            services: {
              text: {
                configured: Boolean(text),
                model: text?.model ?? "",
                probe: textProbe,
                missing: text ? [] : ["LLM_API_KEY"],
              },
              image: {
                configured: Boolean(image),
                model: image?.model ?? "",
                size: image?.size ?? "",
                probe: imageProbe,
                missing: image ? [] : ["IMAGE_API_KEY"],
              },
              keyStorage: {
                ready: Boolean(encryptionSecret()),
                missing: encryptionSecret() ? [] : ["MENG_KEY_SECRET"],
              },
            },
          },
          { headers: HEADERS },
        );
      }

      if (action === "admin.buildings") {
        if (!admin) return fail("not_admin", "只有管理员能看全部梦楼。", 403);
        const buildings = await store.listBuildings(300);
        const cards = [];
        for (const building of buildings) {
          const floors = await store.listBuildingFloors(building.id);
          const approved = floors.filter((floor) => floor.status === "approved").length;
          const submitted = floors.filter((floor) => floor.status === "submitted").length;
          cards.push({
            id: building.id,
            displayName: building.displayName,
            ownerId: building.ownerId,
            publishedAt: building.publishedAt,
            floorCount: floors.length,
            approved,
            submitted,
            inCommunity: approved > 0,
            updatedAt: floors.reduce(
              (latest, floor) => (floor.updatedAt > latest ? floor.updatedAt : latest),
              building.createdAt,
            ),
          });
        }
        cards.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
        return Response.json({ ok: true, buildings: cards }, { headers: HEADERS });
      }

      if (action === "admin.preview") {
        if (!admin) return fail("not_admin", "只有管理员能预览整栋梦楼。", 403);
        const building = await store.getBuilding(readText(payload.buildingId, 64));
        if (!building) return fail("building_not_found", "这一栋楼不存在。", 404);
        const floors = await store.listBuildingFloors(building.id);
        const play = await playContextFor(building, floors, userId, true);
        return Response.json(
          {
            ok: true,
            building: {
              id: building.id,
              displayName: building.displayName,
              ownerId: building.ownerId,
              publishedAt: building.publishedAt,
              linkages: building.linkages,
            },
            floors,
            play,
          },
          { headers: HEADERS },
        );
      }

      if (action === "admin.unpublish") {
        if (!admin) return fail("not_admin", "只有管理员能把整栋楼撤出社区。", 403);
        const building = await store.getBuilding(readText(payload.buildingId, 64));
        if (!building) return fail("building_not_found", "这一栋楼不存在。", 404);
        const floors = await store.listBuildingFloors(building.id);
        const candidates = floors.filter(
          (floor) => floor.status === "approved" || floor.status === "submitted",
        );
        if (candidates.length === 0) {
          return fail("nothing_to_unpublish", "这栋楼现在没有公开或审核中的楼层。", 409);
        }
        const now = new Date().toISOString();
        for (const floor of candidates) {
          await store.updateFloor(floor.id, floor.ownerId, {
            status: "open",
            submittedAt: null,
            updatedAt: now,
          });
        }
        await store.setBuildingPublished(building.id, null);
        return Response.json(
          { ok: true, released: candidates.length, buildingId: building.id },
          { headers: HEADERS },
        );
      }

      if (action === "admin.pending") {
        if (!admin) return fail("not_admin", "只有管理员能看审核队列。", 403);
        const floors = await store.listPending(200);
        const groups = new Map<string, FloorRecord[]>();
        for (const floor of floors) {
          const list = groups.get(floor.buildingId) ?? [];
          list.push(floor);
          groups.set(floor.buildingId, list);
        }
        const pending = [];
        for (const [buildingId, group] of groups) {
          const building = await store.getBuilding(buildingId);
          pending.push({
            id: buildingId,
            displayName: building?.displayName ?? group[0].authorName,
            ownerId: building?.ownerId ?? group[0].ownerId,
            author: group[0].authorName,
            submittedAt: group[0].submittedAt,
            floors: group.sort((a, b) => a.slot - b.slot),
          });
        }
        pending.sort((a, b) => ((a.submittedAt ?? "") > (b.submittedAt ?? "") ? 1 : -1));
        return Response.json({ ok: true, floors, buildings: pending }, { headers: HEADERS });
      }

      if (action === "admin.review") {
        if (!admin) return fail("not_admin", "只有管理员能审核楼层。", 403);
        const buildingId = readText(payload.buildingId, 64);
        const decision = readText(payload.decision, 20);
        const note = readText(payload.note, 300);
        if (decision !== "approve" && decision !== "reject") {
          return fail("unknown_decision", "审核结果只能是通过或退回。", 400);
        }
        if (buildingId) {
          const building = await store.getBuilding(buildingId);
          if (!building) return fail("building_not_found", "这一栋楼不存在。", 404);
          const floors = await store.listBuildingFloors(building.id);
          const candidates = floors.filter((floor) => floor.status === "submitted");
          if (candidates.length === 0) return fail("status_conflict", "这一栋楼没有待审核的楼层。", 409);
          if (decision === "approve") {
            for (const floor of candidates) {
              const issues = validateFloor(floor.content, linkedSceneIdsFor(floor.id, building.linkages));
              if (issues.length > 0) {
                return fail(
                  "floor_incomplete",
                  `「${floor.content.title || `第 ${floor.slot} 层`}」没有通过检查：${issues[0].message}`,
                  409,
                );
              }
            }
          }
          const now = new Date().toISOString();
          const updatedFloors: FloorRecord[] = [];
          for (const floor of candidates) {
            const updated = await store.updateFloor(floor.id, floor.ownerId, {
              status: decision === "approve" ? "approved" : "rejected",
              reviewNote: note || null,
              updatedAt: now,
            });
            if (updated) updatedFloors.push(updated);
          }
          if (decision === "approve") await store.setBuildingPublished(building.id, now);
          return Response.json(
            {
              ok: true,
              building: { ...building, status: decision === "approve" ? "approved" : "rejected" },
              floors: floors.map((floor) => updatedFloors.find((item) => item.id === floor.id) ?? floor),
            },
            { headers: HEADERS },
          );
        }
        const floor = await requireFloor(readText(payload.floorId, 64));
        if (!floor) return fail("floor_not_found", "这一层不存在。", 404);
        if (floor.status !== "submitted") return fail("status_conflict", "这一层不在待审核状态。", 409);
        if (decision === "approve") {
          const ownerBuilding = await store.getBuilding(floor.buildingId);
          const issues = validateFloor(floor.content, linkedSceneIdsFor(floor.id, ownerBuilding?.linkages ?? []));
          if (issues.length > 0) return fail("floor_incomplete", issues[0].message, 409);
          const updated = await store.updateFloor(floor.id, floor.ownerId, {
            status: "approved",
            reviewNote: note || null,
            updatedAt: new Date().toISOString(),
          });
          await store.setBuildingPublished(floor.buildingId, new Date().toISOString());
          return Response.json({ ok: true, floor: updated }, { headers: HEADERS });
        }
        const updated = await store.updateFloor(floor.id, floor.ownerId, {
          status: "rejected",
          reviewNote: note || null,
          updatedAt: new Date().toISOString(),
        });
        return Response.json({ ok: true, floor: updated }, { headers: HEADERS });
      }

      if (action === "progress.get") {
        const floor = await requireFloor(readText(payload.floorId, 64));
        if (!floor) return fail("floor_not_found", "这一层不存在。", 404);
        if (floor.ownerId !== userId && floor.status !== "approved" && !admin) {
          return fail("floor_private", "这一层还没有公开。", 403);
        }
        if (floor.ownerId !== userId && !admin && !isReleaseBuilding(floor.buildingId)) {
          return fail("building_private", "这栋楼已经撤下，只有作者能打开。", 403);
        }
        const records = await store.getProgress(floor.id, userId);
        return Response.json({ ok: true, records }, { headers: HEADERS });
      }

      if (action === "progress.save") {
        const floor = await requireFloor(readText(payload.floorId, 64));
        if (!floor) return fail("floor_not_found", "这一层不存在。", 404);
        if (floor.ownerId !== userId && floor.status !== "approved" && !admin) {
          return fail("floor_private", "这一层还没有公开。", 403);
        }
        if (floor.ownerId !== userId && !admin && !isReleaseBuilding(floor.buildingId)) {
          return fail("building_private", "这栋楼已经撤下，只有作者能打开。", 403);
        }
        const rawRecords = Array.isArray(payload.records) ? payload.records.slice(-200) : [];
        const sceneById = new Map(floor.content.scenes.map((scene) => [scene.id, scene]));
        const records = rawRecords.flatMap((item) => {
          const record = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
          const scene = sceneById.get(readText(record.sceneId, 40));
          const choiceId = readText(record.choiceId, 40);
          if (!scene || !choiceId) return [];
          const choice = scene.choices.find((item) => item.id === choiceId);
          if (choice) {
            const clue = readText(choice.clue, 80);
            return [
              {
                sceneId: scene.id,
                sceneTitle: scene.title,
                choiceId: choice.id,
                label: choice.label,
                consequence: choice.consequence,
                next: choice.next,
                at: readBodyText(record.at, 40),
                ...(clue ? { clue } : {}),
              },
            ];
          }
          const next = readText(record.next, 40);
          if (!choiceId.startsWith("link-") || !sceneById.has(next)) return [];
          const clue = readText(record.clue, 80);
          return [
            {
              sceneId: scene.id,
              sceneTitle: scene.title,
              choiceId,
              label: readText(record.label, 40),
              consequence: readText(record.consequence, 180),
              next,
              at: readBodyText(record.at, 40),
              ...(clue ? { clue } : {}),
            },
          ];
        });
        await store.setProgress(floor.id, userId, records);
        const building = await store.getBuilding(floor.buildingId);
        const floors = building ? await store.listBuildingFloors(building.id) : [floor];
        await recordFloorEndings(store, floor, userId, records);
        const unlocked = await evaluateBuildingAchievements(
          store,
          floor.buildingId,
          floors.length > 0 ? floors : [floor],
          userId,
        );
        return Response.json({ ok: true, records, unlocked }, { headers: HEADERS });
      }

      if (action === "achievements.mine") {
        const featured = await store.getBuilding(releaseBuildingId());
        const buildings = featured ? [featured] : [];
        const unlockedRows = await store.listAchievements(userId);
        const entries: Array<Record<string, unknown>> = [];
        for (const building of buildings) {
          const floors = await store.listBuildingFloors(building.id);
          const byId = new Map(visibleFloors(floors, userId, admin).map((floor) => [floor.id, floor]));
          for (const row of unlockedRows) {
            if (row.buildingId !== building.id) continue;
            const floor = byId.get(row.floorId);
            if (!floor) continue;
            entries.push({
              key: `${building.id}:${row.achievementId}`,
              buildingId: building.id,
              buildingName: building.displayName,
              floorId: floor.id,
              floorSlot: floor.slot,
              floorTitle: floor.content.title,
              achievementId: row.achievementId,
              name: row.name,
              icon: row.icon,
              description: row.description,
              unlockedAt: row.unlockedAt,
            });
          }
        }
        entries.sort((a, b) => String(b.unlockedAt ?? "").localeCompare(String(a.unlockedAt ?? "")));
        return Response.json({ ok: true, achievements: entries }, { headers: HEADERS });
      }

      if (action === "progress.clear") {
        const floor = await requireFloor(readText(payload.floorId, 64));
        if (!floor) return fail("floor_not_found", "这一层不存在。", 404);
        if (floor.ownerId !== userId && floor.status !== "approved" && !admin) {
          return fail("floor_private", "这一层还没有公开。", 403);
        }
        if (floor.ownerId !== userId && !admin && !isReleaseBuilding(floor.buildingId)) {
          return fail("building_private", "这栋楼已经撤下，只有作者能打开。", 403);
        }
        await store.clearProgress(floor.id, userId);
        return Response.json({ ok: true, records: [] }, { headers: HEADERS });
      }

      if (action === "image") {
        if (rateLimited(request)) return fail("rate_limited", "今天的生成次数有点多，先歇一会儿再试。", 429);
        const floor = await requireFloor(readText(payload.floorId, 64));
        if (!floor) return fail("floor_not_found", "这一层不存在。", 404);
        if (floor.ownerId !== userId) return fail("not_owner", "只有这一层的作者可以生成插画。", 403);
        if (!canEditStatus(floor.status)) {
          return fail("floor_locked", "这一层正在审核或已发布，撤回后才能重做插画。", 409);
        }
        const key = readText(payload.imageKey, 20);
        const stored = floor.content.images?.[key];
        if (!stored?.prompt?.trim()) return fail("invalid_prompt", "这张图还没有可用的画面提示。", 400);
        const config = await imageConfigForSource(userId);
        const src = await generateSceneImage(
          config,
          stored.prompt,
          floor.content.visualBible,
          floor.content.mood ?? "",
        );
        return Response.json(
          {
            ok: true,
            image: { src },
            model: config.model,
            mood: floor.content.mood ?? "",
            source: "own",
            usage: null,
            provider: providerView("own", config),
          },
          { headers: HEADERS },
        );
      }

      return fail("unknown_action", "无法识别这次请求。", 400);
    } catch (error) {
      if (error instanceof ModelError) return fail(error.code, error.message, error.status);
      if (error instanceof ImageError) {
        console.error("meng_image_error", error.phase, error.code, error.status, error.vendorCode || "-");
        return fail(error.code, error.message, error.status);
      }
      const message = error instanceof Error ? error.message : "";
      if (message === "not_enough_scenes" || message === "not_enough_branches" || message === "empty_scene") {
        return fail("bad_model_output", "模型这次没有搭出完整的两条分支，请再试一次。", 502);
      }
      if (message.startsWith("database_")) {
        console.error("meng_store_error", action, message);
        return fail(message, "存储这次没有写入成功，请稍后再试。", 503);
      }
      return fail("floor_failed", "这次请求没有完成，请稍后再试。", 502);
    }
  };
}
