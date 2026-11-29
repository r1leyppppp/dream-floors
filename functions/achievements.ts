import type {
  AchievementDef,
  AchievementUnlockRecord,
  EndingRecord,
  FloorRecord,
  Store,
} from "./contract.ts";

interface SavedRecord {
  sceneId: string;
  choiceId: string;
  next: string;
}

type AchievementTarget =
  | { kind: "ending"; sceneId: string }
  | { kind: "choice"; sceneId: string; choiceId: string };

function readRecords(value: unknown[]): SavedRecord[] {
  const out: SavedRecord[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    out.push({
      sceneId: typeof record.sceneId === "string" ? record.sceneId : "",
      choiceId: typeof record.choiceId === "string" ? record.choiceId : "",
      next: typeof record.next === "string" ? record.next : "",
    });
  }
  return out;
}

function endingIds(floor: FloorRecord): Set<string> {
  return new Set(
    (floor.content.scenes ?? []).filter((scene) => (scene.choices ?? []).length === 0).map((scene) => scene.id),
  );
}

function targetOf(definition: AchievementDef): AchievementTarget | null {
  const condition = definition.condition;
  if (condition) {
    if (condition.type === "choice") {
      return condition.choiceId
        ? { kind: "choice", sceneId: condition.sceneId, choiceId: condition.choiceId }
        : null;
    }
    return { kind: "ending", sceneId: condition.sceneId };
  }
  return definition.endingSceneId ? { kind: "ending", sceneId: definition.endingSceneId } : null;
}

export function achievementsOf(floor: FloorRecord): AchievementDef[] {
  return Array.isArray(floor.content.achievements) ? floor.content.achievements : [];
}

export async function recordFloorEndings(
  store: Store,
  floor: FloorRecord,
  playerId: string,
  records: unknown[],
): Promise<void> {
  const ids = endingIds(floor);
  if (ids.size === 0) return;
  const reached = new Set(readRecords(records).map((record) => record.next).filter((next) => ids.has(next)));
  for (const sceneId of reached) {
    await store.recordEnding(floor.id, floor.buildingId, playerId, sceneId);
  }
}

export async function evaluateBuildingAchievements(
  store: Store,
  buildingId: string,
  floors: FloorRecord[],
  playerId: string,
): Promise<AchievementUnlockRecord[]> {
  const definitionFloors = floors.filter((floor) => achievementsOf(floor).length > 0);
  if (definitionFloors.length === 0) return [];

  const [endings, unlockedRows] = await Promise.all([
    store.listEndings(playerId, buildingId),
    store.listAchievements(playerId, buildingId),
  ]);
  const unlocked = new Set(unlockedRows.map((row) => row.achievementId));
  const endingKeys = new Set(endings.map((ending: EndingRecord) => `${ending.floorId}:${ending.sceneId}`));

  const progressByFloor = new Map<string, Promise<SavedRecord[]>>();
  const recordsFor = (floorId: string) => {
    let pending = progressByFloor.get(floorId);
    if (!pending) {
      pending = store.getProgress(floorId, playerId).then(readRecords);
      progressByFloor.set(floorId, pending);
    }
    return pending;
  };

  const newly: AchievementUnlockRecord[] = [];
  for (const floor of definitionFloors) {
    for (const definition of achievementsOf(floor)) {
      if (unlocked.has(definition.id)) continue;
      const target = targetOf(definition);
      if (!target) continue;
      if (target.kind === "ending") {
        if (!endingKeys.has(`${floor.id}:${target.sceneId}`)) continue;
      } else {
        const records = await recordsFor(floor.id);
        if (!records.some((record) => record.sceneId === target.sceneId && record.choiceId === target.choiceId)) {
          continue;
        }
      }
      const inserted = await store.unlockAchievement(playerId, {
        buildingId,
        floorId: floor.id,
        achievementId: definition.id,
        name: definition.name,
        icon: definition.icon,
        description: definition.description,
        hidden: definition.hidden !== false,
      });
      if (!inserted) continue;
      newly.push({
        buildingId,
        floorId: floor.id,
        achievementId: definition.id,
        name: definition.name,
        icon: definition.icon,
        description: definition.description,
        hidden: definition.hidden !== false,
        unlockedAt: new Date().toISOString(),
      });
    }
  }
  return newly;
}