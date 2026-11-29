import type { ChoiceRecord, DreamFloor } from "./types";

const SAMPLE_FLOOR_KEY = "meng:floor:sample:v2";
const CUSTOM_FLOOR_KEY = "meng:floor:custom:v2";
const ACTIVE_KEY = "meng:floor:active:v2";
const CHOICES_PREFIX = "meng:choices:";

function stripLargeImages(floor: DreamFloor): DreamFloor {
  const copy: DreamFloor = JSON.parse(JSON.stringify(floor));
  for (const image of Object.values(copy.images)) {
    if (image.src?.startsWith("data:") || image.src?.startsWith("blob:")) {
      delete image.src;
      image.label = "placeholder";
      image.note = "页面刷新后需要重新生成这张插画。";
    }
  }
  return copy;
}

function parseFloor(raw: string | null): DreamFloor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DreamFloor;
    if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length < 2) return null;
    if (!parsed.images || typeof parsed.images !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function loadSavedSample(): DreamFloor | null {
  try {
    return parseFloor(localStorage.getItem(SAMPLE_FLOOR_KEY));
  } catch {
    return null;
  }
}

export function loadSavedCustom(): DreamFloor | null {
  try {
    return parseFloor(localStorage.getItem(CUSTOM_FLOOR_KEY));
  } catch {
    return null;
  }
}

export function loadActiveFloor(): DreamFloor | null {
  try {
    const active = localStorage.getItem(ACTIVE_KEY);
    if (active === "custom") return loadSavedCustom();
    if (active === "sample") return loadSavedSample();
    return loadSavedCustom() ?? loadSavedSample();
  } catch {
    return null;
  }
}

export function saveFloor(floor: DreamFloor): { ok: boolean; error?: string } {
  try {
    const key = floor.sample ? SAMPLE_FLOOR_KEY : CUSTOM_FLOOR_KEY;
    localStorage.setItem(key, JSON.stringify(stripLargeImages(floor)));
    localStorage.setItem(ACTIVE_KEY, floor.sample ? "sample" : "custom");
    return { ok: true };
  } catch {
    return { ok: false, error: "浏览器本地空间不足，这一层暂时没能保存。" };
  }
}

export function activateSample(): void {
  try {
    localStorage.setItem(ACTIVE_KEY, "sample");
  } catch {
    // storage unavailable
  }
}

export function clearCustomFloor(): void {
  try {
    localStorage.removeItem(CUSTOM_FLOOR_KEY);
    localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // storage unavailable
  }
}

export function loadChoices(floorId: string): ChoiceRecord[] {
  try {
    const raw = localStorage.getItem(CHOICES_PREFIX + floorId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ChoiceRecord[]) : [];
  } catch {
    return [];
  }
}

export function appendChoice(floorId: string, record: ChoiceRecord): ChoiceRecord[] {
  const current = loadChoices(floorId);
  const next = [...current, record].slice(-120);
  try {
    localStorage.setItem(CHOICES_PREFIX + floorId, JSON.stringify(next));
  } catch {
    // keep the in-memory record even if storage is full
  }
  return next;
}

export function clearChoices(floorId: string): void {
  try {
    localStorage.removeItem(CHOICES_PREFIX + floorId);
  } catch {
    // storage unavailable
  }
}

export function uniqueId(prefix: string): string {
  const value =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${value}`;
}
