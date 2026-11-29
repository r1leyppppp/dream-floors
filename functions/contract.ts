export interface Choice {
  id: string;
  label: string;
  consequence: string;
  next: string;
  adapted: boolean;
  x?: number;
  y?: number;
  clue?: string;
}

export interface Scene {
  id: string;
  title: string;
  text: string;
  imageKey: string;
  adapted: boolean;
  sourceFacts: string[];
  choices: Choice[];
}

export interface ImageSpec {
  alt: string;
  prompt: string;
}

export interface AchievementCondition {
  type: "ending" | "choice";
  sceneId: string;
  choiceId?: string;
}

export interface AchievementDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  endingSceneId?: string;
  hidden?: boolean;
  condition?: AchievementCondition;
}

export interface AchievementUnlockRecord {
  buildingId: string;
  floorId: string;
  achievementId: string;
  name: string;
  icon: string;
  description: string;
  hidden: boolean;
  unlockedAt: string;
}

export interface EndingRecord {
  floorId: string;
  sceneId: string;
  reachedAt: string;
}

export interface GeneratedFloor {
  title: string;
  subtitle: string;
  mood: string;
  facts: string[];
  adaptationNotes: string[];
  visualBible: string;
  images: Record<string, ImageSpec>;
  scenes: Scene[];
}

export interface GenerationOptions {
  length: "short" | "medium" | "long";
  density: "few" | "many";
  mood?: string;
  requestedChoices?: string[];
}

export interface FloorContent extends GeneratedFloor {
  id: string;
  sourceDream: string;
  createdAt: string;
  sample: boolean;
  images: Record<string, { key: string; alt: string; prompt: string; src?: string; label: string; note?: string }>;
  achievements?: AchievementDef[];
}

export type LinkageEffectType = "image" | "line" | "sound" | "choice";

export type LinkageRequirement =
  | { type: "choice"; floorId: string; sceneId: string; choiceId: string }
  | { type: "achievement"; achievementId: string };

export interface LinkageEffect {
  type: LinkageEffectType;
  imageKey?: string;
  text?: string;
  sound?: string;
  soundSrc?: string;
  choiceLabel?: string;
  choiceConsequence?: string;
  choiceNext?: string;
  choiceClue?: string;
  choiceX?: number;
  choiceY?: number;
}

export interface Linkage {
  id: string;
  triggerFloorId: string;
  triggerSceneId: string;
  triggerChoiceId: string;
  targetFloorId: string;
  targetSceneId: string;
  effect: LinkageEffect;
  requires?: LinkageRequirement[];
  note?: string;
}

export type FloorStatus = "draft" | "open" | "submitted" | "approved" | "rejected";

export interface FloorRecord {
  id: string;
  ownerId: string;
  buildingId: string;
  slot: number;
  authorName: string;
  status: FloorStatus;
  content: FloorContent;
  cover: string | null;
  reviewNote: string | null;
  submittedAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface BuildingRecord {
  id: string;
  ownerId: string;
  displayName: string;
  createdAt: string;
  linkages: Linkage[];
  publishedAt: string | null;
}

export interface UserRecord {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  isAdmin: boolean;
  createdAt: string;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
}

export interface ProgressRecord {
  records: unknown[];
}

export type KeyKind = "text" | "image";
export type UsageKind = "text" | "image";

export interface StoredKey {
  kind: KeyKind;
  provider: string;
  cipher: string;
  updatedAt: string;
}

export interface KeyBundle {
  text?: StoredKey;
  image?: StoredKey;
}

export interface Store {
  getOrCreateBuilding(ownerId: string, displayName: string): Promise<BuildingRecord>;
  getBuilding(buildingId: string): Promise<BuildingRecord | null>;
  listBuildings(limit: number): Promise<BuildingRecord[]>;
  listBuildingFloors(buildingId: string): Promise<FloorRecord[]>;
  setBuildingLinkages(
    buildingId: string,
    ownerId: string,
    linkages: Linkage[],
  ): Promise<BuildingRecord | null>;
  setBuildingPublished(buildingId: string, publishedAt: string | null): Promise<void>;
  setBuildingName(
    buildingId: string,
    ownerId: string,
    displayName: string,
  ): Promise<BuildingRecord | null>;
  findUserByUsername(username: string): Promise<UserRecord | null>;
  findUserById(userId: string): Promise<UserRecord | null>;
  insertUser(record: Omit<UserRecord, "createdAt">): Promise<UserRecord>;
  insertSession(record: SessionRecord): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  expireSession(tokenHash: string): Promise<void>;
  listFloors(ownerId: string): Promise<FloorRecord[]>;
  getFloor(floorId: string): Promise<FloorRecord | null>;
  insertFloor(record: Omit<FloorRecord, "id" | "createdAt" | "updatedAt">): Promise<FloorRecord>;
  updateFloor(
    floorId: string,
    ownerId: string,
    patch: Partial<Pick<FloorRecord, "status" | "content" | "cover" | "reviewNote" | "submittedAt" | "authorName" | "updatedAt">>,
  ): Promise<FloorRecord | null>;
  deleteFloor(floorId: string, ownerId: string): Promise<boolean>;
  deleteFloorProgress(floorId: string): Promise<void>;
  deleteFloorEndings(floorId: string): Promise<void>;
  listCommunity(limit: number): Promise<FloorRecord[]>;
  listPending(limit: number): Promise<FloorRecord[]>;
  getProgress(floorId: string, playerId: string): Promise<unknown[]>;
  setProgress(floorId: string, playerId: string, records: unknown[]): Promise<void>;
  clearProgress(floorId: string, playerId: string): Promise<void>;
  recordEnding(floorId: string, buildingId: string, playerId: string, sceneId: string): Promise<void>;
  listEndings(playerId: string, buildingId: string): Promise<EndingRecord[]>;
  unlockAchievement(
    playerId: string,
    record: Omit<AchievementUnlockRecord, "unlockedAt">,
  ): Promise<boolean>;
  listAchievements(playerId: string, buildingId?: string): Promise<AchievementUnlockRecord[]>;
  getKeys(ownerId: string): Promise<KeyBundle>;
  saveKey(ownerId: string, key: StoredKey): Promise<void>;
  deleteKey(ownerId: string, kind: KeyKind): Promise<void>;
  getUsage(ownerId: string, day: string, kind: UsageKind): Promise<number>;
  addUsage(ownerId: string, day: string, kind: UsageKind, delta: number): Promise<number>;
  getUsageTotal(day: string, kind: UsageKind): Promise<number>;
}
