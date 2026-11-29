import type {
  AchievementEntry,
  AchievementUnlock,
  AdminBuildingCard,
  AdminPreview,
  AdminServiceStatus,
  Building,
  ChoiceRecord,
  CommunityBuilding,
  DreamFloor,
  FloorRecord,
  FloorStatus,
  FloorView,
  GenerationOptions,
  GenerationSettings,
  KeyInfo,
  KeyKind,
  KeyTestResult,
  Linkage,
  PendingBuilding,
  ProviderView,
  User,
} from "./types";

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

async function postJson(body: unknown, timeoutMs = 30_000): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch("/functions/v1/app", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiError("timeout", "这次等待太久了，请稍后再试。", 504);
    }
    throw new ApiError("network", "没有连上梦境服务，请稍后再试。", 502);
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => "");
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  if (!record) throw new ApiError("bad_response", "服务返回了无法识别的内容。", 502);
  if (!response.ok || record.ok !== true) {
    const error = record.error;
    const entry = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
    const code = typeof entry.code === "string" ? entry.code : "request_failed";
    if (response.status === 401 && code === "login_required") {
      window.dispatchEvent(new Event("meng:unauthorized"));
    }
    throw new ApiError(
      code,
      typeof entry.message === "string" ? entry.message : "这次请求没有完成。",
      response.status,
    );
  }
  return record;
}

export async function fetchMe(): Promise<{ user: User; admin: boolean }> {
  const result = await postJson({ action: "me" });
  return { user: result.user as User, admin: Boolean(result.admin) };
}

export async function loginUser(username: string, password: string): Promise<{ user: User; admin: boolean }> {
  const result = await postJson({ action: "auth.login", username, password });
  return { user: result.user as User, admin: Boolean(result.admin) };
}

export async function registerUser(input: {
  username: string;
  password: string;
  displayName: string;
  adminCode?: string;
}): Promise<{ user: User; admin: boolean }> {
  const result = await postJson({ action: "auth.register", ...input });
  return { user: result.user as User, admin: Boolean(result.admin) };
}

export async function logoutUser(): Promise<void> {
  await postJson({ action: "auth.logout" });
}

export async function fetchBuilding(): Promise<{ building: Building; floors: FloorRecord[] }> {
  const result = await postJson({ action: "building" });
  return { building: result.building as Building, floors: result.floors as FloorRecord[] };
}

export async function fetchCommunity(): Promise<CommunityBuilding[]> {
  const result = await postJson({ action: "community" });
  return result.buildings as CommunityBuilding[];
}

export async function fetchCommunityBuilding(buildingId: string): Promise<CommunityBuilding> {
  const result = await postJson({ action: "community.building", buildingId });
  return result.building as CommunityBuilding;
}

export async function fetchFloor(floorId: string): Promise<FloorView> {
  const result = await postJson({ action: "floor.get", floorId });
  return {
    floor: result.floor as FloorRecord,
    canEdit: Boolean(result.canEdit),
    canPlay: Boolean(result.canPlay),
    owner: Boolean(result.owner),
    play: result.play as FloorView["play"],
  };
}

export async function createBlankFloor(slot: number): Promise<FloorRecord> {
  const result = await postJson({ action: "floor.blank", slot });
  return result.floor as FloorRecord;
}

export async function generateFloorForSlot(
  slot: number,
  dream: string,
  options: GenerationOptions,
): Promise<{ floor: FloorRecord; provider: ProviderView | null }> {
  const result = await postJson({ action: "floor.generate", slot, dream, options }, 180_000);
  return {
    floor: result.floor as FloorRecord,
    provider: (result.provider as ProviderView | undefined) ?? null,
  };
}

export async function suggestFloorChoices(
  dream: string,
  mood: string,
): Promise<{ suggestions: string[] }> {
  const result = await postJson({ action: "floor.choices.suggest", dream, mood }, 60_000);
  return {
    suggestions: (result.suggestions as string[]) ?? [],
  };
}

export async function saveFloorContent(floorId: string, content: DreamFloor): Promise<FloorRecord> {
  const result = await postJson({ action: "floor.update", floorId, content }, 60_000);
  return result.floor as FloorRecord;
}

export async function setFloorStatus(
  floorId: string,
  status: "open" | "submit" | "withdraw" | "draft",
): Promise<FloorRecord> {
  const result = await postJson({ action: "floor.status", floorId, status });
  return result.floor as FloorRecord;
}

export async function deleteFloor(floorId: string): Promise<{
  floors: FloorRecord[];
  building: Building | null;
  removedLinkages: number;
}> {
  const result = await postJson({ action: "floor.delete", floorId });
  return {
    floors: result.floors as FloorRecord[],
    building: (result.building as Building | null) ?? null,
    removedLinkages: Number(result.removedLinkages ?? 0),
  };
}

export async function generateImage(
  floorId: string,
  imageKey: string,
): Promise<{ src: string; provider: ProviderView | null }> {
  const result = await postJson({ action: "image", floorId, imageKey }, 150_000);
  const image = result.image as { src?: string } | undefined;
  if (!image?.src) throw new ApiError("bad_image", "图片服务没有返回可显示的插画。", 502);
  return {
    src: image.src,
    provider: (result.provider as ProviderView | undefined) ?? null,
  };
}

export async function fetchGenerationSettings(): Promise<GenerationSettings> {
  const result = await postJson({ action: "generation.settings" });
  return result.settings as GenerationSettings;
}

export async function saveGenerationKey(
  kind: KeyKind,
  provider: string,
  apiKey: string,
): Promise<KeyInfo> {
  const result = await postJson({ action: "generation.key.save", kind, provider, apiKey });
  return result.key as KeyInfo;
}

export async function deleteGenerationKey(kind: KeyKind): Promise<void> {
  await postJson({ action: "generation.key.delete", kind });
}

export async function testGenerationKey(kind: KeyKind): Promise<KeyTestResult> {
  const result = await postJson({ action: "generation.key.test", kind }, 40_000);
  return result.result as KeyTestResult;
}

export async function fetchAdminServices(): Promise<AdminServiceStatus> {
  const result = await postJson({ action: "admin.services" }, 60_000);
  return result.services as AdminServiceStatus;
}

export async function fetchAdminBuildings(): Promise<AdminBuildingCard[]> {
  const result = await postJson({ action: "admin.buildings" });
  return result.buildings as AdminBuildingCard[];
}

export async function fetchAdminPreview(buildingId: string): Promise<AdminPreview> {
  const result = await postJson({ action: "admin.preview", buildingId });
  return {
    building: result.building as AdminPreview["building"],
    floors: result.floors as FloorRecord[],
    play: result.play as AdminPreview["play"],
  };
}

export async function unpublishBuilding(buildingId: string): Promise<void> {
  await postJson({ action: "admin.unpublish", buildingId });
}

export async function fetchProgress(floorId: string): Promise<ChoiceRecord[]> {
  const result = await postJson({ action: "progress.get", floorId });
  return (result.records as ChoiceRecord[]) ?? [];
}

export async function saveProgress(
  floorId: string,
  records: ChoiceRecord[],
): Promise<{ achievements: AchievementUnlock[] }> {
  const result = await postJson({ action: "progress.save", floorId, records });
  return { achievements: (result.unlocked as AchievementUnlock[]) ?? [] };
}

export async function clearProgress(floorId: string): Promise<void> {
  await postJson({ action: "progress.clear", floorId });
}

export async function fetchMyAchievements(): Promise<AchievementEntry[]> {
  const result = await postJson({ action: "achievements.mine" });
  return (result.achievements as AchievementEntry[]) ?? [];
}

export async function submitBuilding(floorIds?: string[]): Promise<FloorRecord[]> {
  const result = await postJson({ action: "building.submit", ...(floorIds ? { floorIds } : {}) });
  return result.floors as FloorRecord[];
}

export async function withdrawBuilding(scope: "pending" | "all" = "pending"): Promise<FloorRecord[]> {
  const result = await postJson({ action: "building.withdraw", scope });
  return result.floors as FloorRecord[];
}

export async function saveBuildingLinkages(buildingId: string, linkages: Linkage[]): Promise<Linkage[]> {
  const result = await postJson({ action: "building.linkage.save", buildingId, linkages });
  return result.linkages as Linkage[];
}

export async function fetchPending(): Promise<PendingBuilding[]> {
  const result = await postJson({ action: "admin.pending" });
  return result.buildings as PendingBuilding[];
}

export async function reviewBuilding(
  buildingId: string,
  decision: "approve" | "reject",
  note: string,
): Promise<FloorRecord[]> {
  const result = await postJson({ action: "admin.review", buildingId, decision, note });
  return result.floors as FloorRecord[];
}

export function statusLabel(status: FloorStatus): string {
  switch (status) {
    case "draft":
      return "草稿";
    case "open":
      return "已开放";
    case "submitted":
      return "审核中";
    case "approved":
      return "社区已发布";
    case "rejected":
      return "已退回";
  }
}
