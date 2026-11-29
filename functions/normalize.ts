import type { Choice, GeneratedFloor, GenerationOptions, Scene } from "./contract.ts";

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function list(value: unknown, max: number, itemMax: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => text(item, itemMax)).filter(Boolean).slice(0, max);
}

function matchKey(value: string): string {
  return value.replace(/[^\p{Script=Han}A-Za-z0-9]/gu, "").toLowerCase();
}

export function missingRequestedChoices(content: GeneratedFloor, requested: string[]): string[] {
  const labels = content.scenes
    .flatMap((scene) => scene.choices)
    .map((choice) => matchKey(choice.label))
    .filter(Boolean);
  return requested.filter((item) => {
    const key = matchKey(item);
    if (!key) return false;
    return !labels.some((label) => label.includes(key) || key.includes(label));
  });
}

function objects(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object");
}

function cleanId(value: unknown, fallback: string, used: Set<string>): string {
  const base = (typeof value === "string" ? value : "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || fallback;
  let id = base;
  let index = 2;
  while (used.has(id)) {
    id = `${base}-${index}`;
    index += 1;
  }
  used.add(id);
  return id;
}

export function normalizeGeneratedFloor(
  raw: unknown,
  dream: string,
  options: GenerationOptions,
): GeneratedFloor {
  const candidate = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawScenes = objects(candidate.scenes);
  if (rawScenes.length < 3) throw new Error("not_enough_scenes");

  const usedIds = new Set<string>();
  const idMap = new Map<string, string>();
  const drafts = rawScenes.map((item, index) => {
    const id = cleanId(item.id, `s${index + 1}`, usedIds);
    const original = typeof item.id === "string" ? item.id : "";
    if (original) idMap.set(original, id);
    return { item, id };
  });

  const nextOf = (value: unknown): string => {
    if (typeof value !== "string") return "";
    return idMap.get(value) ?? (usedIds.has(value) ? value : "");
  };

  let scenes: Scene[] = drafts.map(({ item, id }, index) => {
    const usedChoiceIds = new Set<string>();
    return {
      id,
      title: text(item.title, 40) || `第 ${index + 1} 幕`,
      text: text(item.text, 700),
      imageKey: text(item.imageKey, 20),
      adapted: Boolean(item.adapted),
      sourceFacts: list(item.sourceFacts, 2, 120),
      choices: objects(item.choices).map((choice, choiceIndex): Choice => ({
        id: cleanId(choice.id, `c${choiceIndex + 1}`, usedChoiceIds),
        label: text(choice.label, 40) || "继续往前走",
        consequence: text(choice.consequence, 180) || "你往前一步，周围的声音变了。",
        next: nextOf(choice.next),
        adapted: true,
      })).filter((choice) => choice.next !== ""),
    };
  });

  scenes = scenes.filter((scene) => scene.text.length >= 10);
  if (scenes.length < 3) throw new Error("empty_scene");

  const ids = new Set(scenes.map((scene) => scene.id));
  for (const scene of scenes) {
    scene.choices = scene.choices.filter((choice) => ids.has(choice.next));
  }

  const entry = scenes[0];
  let changed = true;
  while (changed) {
    changed = false;
    const reachable = new Set<string>();
    const queue = [entry.id];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (reachable.has(current)) continue;
      reachable.add(current);
      const scene = scenes.find((item) => item.id === current);
      if (!scene) continue;
      for (const choice of scene.choices) queue.push(choice.next);
    }
    if (reachable.size < scenes.length) {
      scenes = scenes.filter((scene) => reachable.has(scene.id));
      const alive = new Set(scenes.map((scene) => scene.id));
      for (const scene of scenes) scene.choices = scene.choices.filter((choice) => alive.has(choice.next));
      changed = true;
    }
  }

  const decisions = scenes.filter((scene) => scene.choices.length > 0);
  const endings = scenes.filter((scene) => scene.choices.length === 0);
  if (scenes.length < 3 || decisions.length < 2 || endings.length < 2) {
    throw new Error("not_enough_branches");
  }

  const hasThreeChoices = decisions.some((scene) => scene.choices.length >= 3);
  if (options.density === "many" && !hasThreeChoices) {
    throw new Error("not_enough_branches");
  }

  for (const [index, scene] of scenes.entries()) {
    if (!["door", "inside", "after"].includes(scene.imageKey)) {
      if (index === 0) scene.imageKey = "door";
      else if (scene.choices.length === 0) scene.imageKey = "after";
      else scene.imageKey = "inside";
    }
  }

  const visualBible =
    text(candidate.visualBible, 500) ||
    "手绘电影插画。同一空间在三张图中保持相同的房间布局、门窗位置、主要家具与物件位置；光线与色调服从这一层的氛围。";

  const rawImages =
    candidate.images && typeof candidate.images === "object"
      ? (candidate.images as Record<string, unknown>)
      : {};
  const imageFor = (key: string, scene: Scene, fallbackAlt: string) => {
    const entryImage =
      rawImages[key] && typeof rawImages[key] === "object"
        ? (rawImages[key] as Record<string, unknown>)
        : {};
    const prompt =
      text(entryImage.prompt, 1800) || `${visualBible} 场景：${scene.title}。${scene.text.slice(0, 180)}`;
    return {
      alt: text(entryImage.alt, 120) || fallbackAlt,
      prompt: `${prompt} 保持同一空间布局和物件位置；不要出现任何文字、水印或签名。`,
    };
  };

  const entryScene = scenes.find((scene) => scene.imageKey === "door") ?? scenes[0];
  const insideScene = scenes.find((scene) => scene.imageKey === "inside") ?? scenes[1] ?? scenes[0];
  const afterScene = scenes.find((scene) => scene.imageKey === "after") ?? endings[0] ?? scenes[scenes.length - 1];

  const facts = list(candidate.facts, 8, 160);
  const adaptationNotes = list(candidate.adaptationNotes, 6, 220);

  return {
    title: text(candidate.title, 24) || "未命名的梦",
    subtitle: text(candidate.subtitle, 40) || "主楼 · 新的一层",
    mood: text(options.mood, 60) || text(candidate.mood, 60) || "安静，光线跟着梦走",
    facts: facts.length > 0 ? facts : [text(dream, 120)],
    adaptationNotes:
      adaptationNotes.length > 0
        ? adaptationNotes
        : ["场景文字、交互与后果由游戏改编补写；原梦事实保留在每场戏的对照里。"],
    visualBible,
    images: {
      door: imageFor("door", entryScene, "梦境入口"),
      inside: imageFor("inside", insideScene, "梦的核心空间"),
      after: imageFor("after", afterScene, "收尾的瞬间"),
    },
    scenes,
  };
}
