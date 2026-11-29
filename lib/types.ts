export type ImageLabel = "sample" | "generated" | "placeholder";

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

export interface AchievementEntry {
  key: string;
  buildingId: string;
  buildingName: string;
  floorId: string;
  floorSlot: number;
  floorTitle: string;
  achievementId: string;
  name: string;
  icon: string;
  description: string;
  unlockedAt: string | null;
}

export interface AchievementUnlock {
  buildingId: string;
  floorId: string;
  achievementId: string;
  name: string;
  icon: string;
  description: string;
  hidden: boolean;
  unlockedAt: string;
}

export interface FloorImage {
  key: string;
  alt: string;
  prompt: string;
  src?: string;
  label: ImageLabel;
  note?: string;
}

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

export interface DreamFloor {
  id: string;
  title: string;
  subtitle: string;
  sourceDream: string;
  mood: string;
  facts: string[];
  adaptationNotes: string[];
  visualBible: string;
  scenes: Scene[];
  images: Record<string, FloorImage>;
  achievements?: AchievementDef[];
  createdAt: string;
  sample: boolean;
}

export type LinkageEffectType = "image" | "line" | "sound" | "choice";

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

export type LinkageRequirement =
  | { type: "choice"; floorId: string; sceneId: string; choiceId: string }
  | { type: "achievement"; achievementId: string };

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
  content: DreamFloor;
  cover: string | null;
  reviewNote: string | null;
  submittedAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface Building {
  id: string;
  displayName: string;
  createdAt: string;
  linkages: Linkage[];
  publishedAt: string | null;
}

export interface User {
  id: string;
  name: string;
  username?: string;
  picture: string;
}

export interface AuthResult {
  user: User;
  admin: boolean;
}

export interface CommunityFloorSummary {
  id: string;
  slot: number;
  title: string;
  subtitle: string;
  mood: string;
  cover: string;
  scenes: number;
}

export interface CommunityBuilding {
  id: string;
  ownerId: string;
  displayName: string;
  author: string;
  cover: string;
  mood: string;
  floorCount: number;
  floors: CommunityFloorSummary[];
  updatedAt: string;
  featured?: boolean;
}

export interface PendingBuilding {
  id: string;
  displayName: string;
  ownerId: string;
  author: string;
  submittedAt: string | null;
  floors: FloorRecord[];
}

export interface PlayFloorSummary {
  id: string;
  slot: number;
  title: string;
  status: FloorStatus;
}

export interface ChoiceRecord {
  sceneId: string;
  sceneTitle: string;
  choiceId: string;
  label: string;
  consequence: string;
  next: string;
  at: string;
  clue?: string;
}

export interface PlayContext {
  buildingId: string;
  buildingName: string;
  floors: PlayFloorSummary[];
  linkages: Linkage[];
  progressByFloor: Record<string, ChoiceRecord[]>;
  unlockedAchievements: string[];
}

export interface GenerationOptions {
  length: "short" | "medium" | "long";
  density: "few" | "many";
  mood?: string;
  requestedChoices?: string[];
}

export interface FloorView {
  floor: FloorRecord;
  canEdit: boolean;
  canPlay: boolean;
  owner: boolean;
  play: PlayContext;
}

export type KeyKind = "text" | "image";

export interface KeyInfo {
  kind: KeyKind;
  provider: string;
  masked: string;
  updatedAt: string;
}

export interface ProviderInfo {
  id: string;
  name: string;
  kinds: KeyKind[];
}

export interface GenerationSettings {
  keys: {
    text: KeyInfo | null;
    image: KeyInfo | null;
  };
  keyStorageReady: boolean;
  providers: ProviderInfo[];
}

export interface KeyTestResult {
  ok: boolean;
  message: string;
  provider?: string;
}

export interface ServiceProbe {
  ok: boolean;
  message: string;
}

export interface ProviderView {
  model: string;
  mock: boolean;
}

export interface AdminServiceStatus {
  text: { configured: boolean; model: string; probe: ServiceProbe | null; missing: string[] };
  image: { configured: boolean; model: string; size: string; probe: ServiceProbe | null; missing: string[] };
  keyStorage: { ready: boolean; missing: string[] };
}

export interface AdminBuildingCard {
  id: string;
  displayName: string;
  ownerId: string;
  publishedAt: string | null;
  floorCount: number;
  approved: number;
  submitted: number;
  inCommunity: boolean;
  updatedAt: string;
}

export interface AdminPreview {
  building: {
    id: string;
    displayName: string;
    ownerId: string;
    publishedAt: string | null;
    linkages: Linkage[];
  };
  floors: FloorRecord[];
  play: PlayContext;
}
