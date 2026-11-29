import type {
  AchievementUnlockRecord,
  BuildingRecord,
  EndingRecord,
  FloorRecord,
  FloorStatus,
  KeyBundle,
  KeyKind,
  Linkage,
  SessionRecord,
  StoredKey,
  Store,
  UsageKind,
  UserRecord,
} from "./contract.ts";

// Typed structurally: the platform injects the database client before deployment.
interface QueryBuilder {
  select(columns?: string): QueryBuilder;
  eq(key: string, value: unknown): QueryBuilder;
  order(key: string, options?: { ascending?: boolean }): QueryBuilder;
  limit(value: number): QueryBuilder;
  insert(value: Record<string, unknown>): QueryBuilder;
  insertIfAbsent(value: Record<string, unknown>, options: { onConflict: string }): QueryBuilder;
  update(value: Record<string, unknown>): QueryBuilder;
  delete(): QueryBuilder;
}

interface DatabaseClient {
  from(table: string): QueryBuilder;
}

type QueryResult = { data: unknown[] | null; error: { code: string; status?: number } | null };

export class StoreError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.name = "StoreError";
    this.code = code;
  }
}

async function run(query: unknown, label = "query"): Promise<Record<string, unknown>[]> {
  const result = (await query) as QueryResult;
  if (result.error) {
    console.error("meng_db_error", label, result.error.code);
    throw new StoreError(`database_${result.error.code}`);
  }
  return (result.data ?? []) as Record<string, unknown>[];
}

function dbThrow(label: string, error: unknown): never {
  const detail = error as { code?: string; message?: string } | null;
  console.error("meng_db_throw", label, detail?.code ?? "", String(detail?.message ?? "").slice(0, 120));
  throw error;
}

function parseContent(value: unknown): FloorRecord["content"] {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as FloorRecord["content"];
    } catch {
      throw new StoreError("database_bad_content");
    }
  }
  return value as FloorRecord["content"];
}

function mapFloor(row: Record<string, unknown>): FloorRecord {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    buildingId: String(row.building_id),
    slot: Number(row.slot),
    authorName: String(row.author_name ?? "无名梦者"),
    status: String(row.status) as FloorStatus,
    content: parseContent(row.content),
    cover: (row.cover as string | null) ?? null,
    reviewNote: (row.review_note as string | null) ?? null,
    submittedAt: (row.submitted_at as string | null) ?? null,
    updatedAt: String(row.updated_at ?? row.created_at),
    createdAt: String(row.created_at),
  };
}

function parseLinkages(value: unknown): Linkage[] {
  if (Array.isArray(value)) return value as Linkage[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as Linkage[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapBuilding(row: Record<string, unknown>): BuildingRecord {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    displayName: String(row.display_name),
    createdAt: String(row.created_at),
    linkages: parseLinkages(row.linkages),
    publishedAt: (row.published_at as string | null) ?? null,
  };
}

function mapUser(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name ?? row.username),
    passwordHash: String(row.password_hash),
    isAdmin: Boolean(row.is_admin),
    createdAt: String(row.created_at),
  };
}

function mapSession(row: Record<string, unknown>): SessionRecord {
  return {
    tokenHash: String(row.token_hash),
    userId: String(row.user_id),
    expiresAt: String(row.expires_at),
    createdAt: String(row.created_at),
  };
}

const GLOBAL_USAGE_OWNER = "__all__";

export function createPlatformStore(db: DatabaseClient): Store {
  const buildings = db.from("meng_buildings");
  const floors = db.from("meng_floors");
  const progress = db.from("meng_progress");
  const users = db.from("meng_users");
  const sessions = db.from("meng_sessions");
  const keys = db.from("meng_keys");
  const usage = db.from("meng_usage");
  const endings = db.from("meng_endings");
  const achievements = db.from("meng_achievements");

  async function insertFloor(record: Omit<FloorRecord, "id" | "createdAt" | "updatedAt">): Promise<FloorRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await run(
      floors.insert({
        id,
        owner_id: record.ownerId,
        building_id: record.buildingId,
        slot: record.slot,
        author_name: record.authorName,
        status: record.status,
        content: { ...record.content, id },
        cover: record.cover,
        review_note: record.reviewNote,
        submitted_at: record.submittedAt,
        updated_at: now,
        created_at: now,
      }),
    );
    const rows = await run(floors.select("*").eq("id", id).limit(1));
    if (rows.length === 0) throw new StoreError("database_insert_failed");
    return mapFloor(rows[0]);
  }

  const store: Store = {
    async getOrCreateBuilding(ownerId, displayName) {
      const existing = await run(buildings.select("*").eq("owner_id", ownerId).limit(1));
      let building: BuildingRecord;
      if (existing.length > 0) {
        building = mapBuilding(existing[0]);
      } else {
        await run(
          buildings.insertIfAbsent(
            {
              id: crypto.randomUUID(),
              owner_id: ownerId,
              display_name: displayName,
              created_at: new Date().toISOString(),
              linkages: [],
              published_at: null,
            },
            { onConflict: "owner_id" },
          ),
        );
        const created = await run(buildings.select("*").eq("owner_id", ownerId).limit(1));
        if (created.length === 0) throw new StoreError("database_building_missing");
        building = mapBuilding(created[0]);
      }
      return building;
    },

    async listFloors(ownerId) {
      const rows = await run(floors.select("*").eq("owner_id", ownerId).order("slot", { ascending: true }).limit(200));
      return rows.map(mapFloor);
    },

    async getFloor(floorId) {
      const rows = await run(floors.select("*").eq("id", floorId).limit(1));
      return rows.length > 0 ? mapFloor(rows[0]) : null;
    },

    async getBuilding(buildingId) {
      const rows = await run(buildings.select("*").eq("id", buildingId).limit(1));
      return rows.length > 0 ? mapBuilding(rows[0]) : null;
    },

    async listBuildings(limit) {
      const rows = await run(buildings.select("*").order("created_at", { ascending: false }).limit(limit));
      return rows.map(mapBuilding);
    },

    async listBuildingFloors(buildingId) {
      const rows = await run(
        floors.select("*").eq("building_id", buildingId).order("slot", { ascending: true }).limit(400),
      );
      return rows.map(mapFloor);
    },

    async setBuildingLinkages(buildingId, ownerId, linkages) {
      const rows = await run(
        buildings.update({ linkages }).eq("id", buildingId).eq("owner_id", ownerId).select("*"),
      );
      return rows.length > 0 ? mapBuilding(rows[0]) : null;
    },

    async setBuildingPublished(buildingId, publishedAt) {
      await run(buildings.update({ published_at: publishedAt }).eq("id", buildingId).select("id"));
    },

    async setBuildingName(buildingId, ownerId, displayName) {
      const rows = await run(
        buildings.update({ display_name: displayName }).eq("id", buildingId).eq("owner_id", ownerId).select("*"),
      );
      return rows.length > 0 ? mapBuilding(rows[0]) : null;
    },

    async findUserByUsername(username) {
      const rows = await run(users.select("*").eq("username", username).limit(1));
      return rows.length > 0 ? mapUser(rows[0]) : null;
    },

    async findUserById(userId) {
      const rows = await run(users.select("*").eq("id", userId).limit(1));
      return rows.length > 0 ? mapUser(rows[0]) : null;
    },

    async insertUser(record) {
      const now = new Date().toISOString();
      await run(
        users.insert({
          id: record.id,
          username: record.username,
          display_name: record.displayName,
          password_hash: record.passwordHash,
          is_admin: record.isAdmin,
          created_at: now,
        }),
      );
      return { ...record, createdAt: now };
    },

    async insertSession(record) {
      await run(
        sessions.insert({
          token_hash: record.tokenHash,
          user_id: record.userId,
          created_at: record.createdAt,
          expires_at: record.expiresAt,
        }),
      );
    },

    async findSession(tokenHash) {
      const rows = await run(sessions.select("*").eq("token_hash", tokenHash).limit(1));
      return rows.length > 0 ? mapSession(rows[0]) : null;
    },

    async expireSession(tokenHash) {
      await run(
        sessions
          .update({ expires_at: new Date(0).toISOString() })
          .eq("token_hash", tokenHash)
          .select("token_hash"),
      );
    },

    insertFloor,

    async updateFloor(floorId, ownerId, patch) {
      const values: Record<string, unknown> = { updated_at: patch.updatedAt ?? new Date().toISOString() };
      if (patch.status !== undefined) values.status = patch.status;
      if (patch.content !== undefined) values.content = patch.content;
      if (patch.cover !== undefined) values.cover = patch.cover;
      if (patch.reviewNote !== undefined) values.review_note = patch.reviewNote;
      if (patch.submittedAt !== undefined) values.submitted_at = patch.submittedAt;
      if (patch.authorName !== undefined) values.author_name = patch.authorName;
      const rows = await run(floors.update(values).eq("id", floorId).eq("owner_id", ownerId).select("*"));
      return rows.length > 0 ? mapFloor(rows[0]) : null;
    },

    async deleteFloor(floorId, ownerId) {
      const rows = await run(floors.delete().eq("id", floorId).eq("owner_id", ownerId).select("id"));
      return rows.length > 0;
    },

    async deleteFloorProgress(floorId) {
      await run(progress.delete().eq("floor_id", floorId).select("floor_id"));
    },

    async deleteFloorEndings(floorId) {
      await run(endings.delete().eq("floor_id", floorId).select("floor_id"));
    },

    async listCommunity(limit) {
      const rows = await run(floors.select("*").eq("status", "approved").order("updated_at", { ascending: false }).limit(limit));
      return rows.map(mapFloor);
    },

    async listPending(limit) {
      const rows = await run(floors.select("*").eq("status", "submitted").order("submitted_at", { ascending: true }).limit(limit));
      return rows.map(mapFloor);
    },

    async getProgress(floorId, playerId) {
      const rows = await run(progress.select("records").eq("floor_id", floorId).eq("player_id", playerId).limit(1));
      const value = rows[0]?.records;
      if (Array.isArray(value)) return value;
      if (typeof value === "string") {
        try {
          const parsed = JSON.parse(value);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      }
      return [];
    },

    async setProgress(floorId, playerId, records) {
      const now = new Date().toISOString();
      const updated = await run(
        progress.update({ records, updated_at: now }).eq("floor_id", floorId).eq("player_id", playerId).select("player_id"),
      );
      if (updated.length === 0) {
        await run(progress.insert({ floor_id: floorId, player_id: playerId, records, updated_at: now }));
      }
    },

    async clearProgress(floorId, playerId) {
      await run(
        progress.update({ records: [], updated_at: new Date().toISOString() }).eq("floor_id", floorId).eq("player_id", playerId).select("player_id"),
      );
    },

    async recordEnding(floorId, buildingId, playerId, sceneId) {
      const existing = await run(
        endings.select("scene_id").eq("player_id", playerId).eq("floor_id", floorId).eq("scene_id", sceneId).limit(1),
      );
      if (existing.length > 0) return;
      await run(
        endings.insert({
          player_id: playerId,
          building_id: buildingId,
          floor_id: floorId,
          scene_id: sceneId,
          reached_at: new Date().toISOString(),
        }),
      );
    },

    async listEndings(playerId, buildingId) {
      const rows = await run(endings.select("*").eq("player_id", playerId).eq("building_id", buildingId));
      return rows.map<EndingRecord>((row) => ({
        floorId: String(row.floor_id ?? ""),
        sceneId: String(row.scene_id ?? ""),
        reachedAt: String(row.reached_at ?? ""),
      }));
    },

    async unlockAchievement(playerId, record) {
      const existing = await run(
        achievements
          .select("achievement_id")
          .eq("player_id", playerId)
          .eq("building_id", record.buildingId)
          .eq("achievement_id", record.achievementId)
          .limit(1),
      );
      if (existing.length > 0) return false;
      await run(
        achievements.insert({
          player_id: playerId,
          building_id: record.buildingId,
          floor_id: record.floorId,
          achievement_id: record.achievementId,
          name: record.name,
          icon: record.icon,
          description: record.description,
          hidden: record.hidden,
          unlocked_at: new Date().toISOString(),
        }),
      );
      return true;
    },

    async listAchievements(playerId, buildingId) {
      let query = achievements.select("*").eq("player_id", playerId);
      if (buildingId) query = query.eq("building_id", buildingId);
      const rows = await run(query);
      return rows.map<AchievementUnlockRecord>((row) => ({
        buildingId: String(row.building_id ?? ""),
        floorId: String(row.floor_id ?? ""),
        achievementId: String(row.achievement_id ?? ""),
        name: String(row.name ?? ""),
        icon: String(row.icon ?? ""),
        description: String(row.description ?? ""),
        hidden: Boolean(row.hidden),
        unlockedAt: String(row.unlocked_at ?? ""),
      }));
    },

    async getKeys(ownerId) {
      let rows: Record<string, unknown>[];
      try {
        rows = await run(keys.select("*").eq("owner_id", ownerId).limit(1), "keys.get");
      } catch (error) {
        dbThrow("keys.get", error);
      }
      if (rows.length === 0) return {};
      const row = rows[0];
      const out: KeyBundle = {};
      const textProvider = typeof row.text_provider === "string" ? row.text_provider : "";
      const textCipher = typeof row.text_cipher === "string" ? row.text_cipher : "";
      if (textProvider && textCipher) {
        out.text = {
          kind: "text",
          provider: textProvider,
          cipher: textCipher,
          updatedAt: String(row.updated_at ?? ""),
        };
      }
      const imageProvider = typeof row.image_provider === "string" ? row.image_provider : "";
      const imageCipher = typeof row.image_cipher === "string" ? row.image_cipher : "";
      if (imageProvider && imageCipher) {
        out.image = {
          kind: "image",
          provider: imageProvider,
          cipher: imageCipher,
          updatedAt: String(row.updated_at ?? ""),
        };
      }
      return out;
    },

    async saveKey(ownerId, key: StoredKey) {
      const record: Record<string, unknown> = { updated_at: key.updatedAt };
      if (key.kind === "text") {
        record.text_provider = key.provider;
        record.text_cipher = key.cipher;
      } else {
        record.image_provider = key.provider;
        record.image_cipher = key.cipher;
      }
      const updated = await run(keys.update(record).eq("owner_id", ownerId).select("owner_id"));
      if (updated.length === 0) {
        await run(keys.insert({ owner_id: ownerId, ...record }));
      }
    },

    async deleteKey(ownerId, kind: KeyKind) {
      const record: Record<string, unknown> =
        kind === "text" ? { text_provider: null, text_cipher: null } : { image_provider: null, image_cipher: null };
      record.updated_at = new Date().toISOString();
      await run(keys.update(record).eq("owner_id", ownerId).select("owner_id"));
    },

    async getUsage(ownerId, day, kind: UsageKind) {
      let rows: Record<string, unknown>[];
      try {
        rows = await run(
          usage.select("used").eq("owner_id", ownerId).eq("day", day).eq("kind", kind).limit(1),
          "usage.get",
        );
      } catch (error) {
        dbThrow("usage.get", error);
      }
      return rows.length > 0 ? Number(rows[0].used ?? 0) : 0;
    },

    async addUsage(ownerId, day, kind: UsageKind, delta: number) {
      const next = await incrementUsage(ownerId, day, kind, delta);
      await incrementUsage(GLOBAL_USAGE_OWNER, day, kind, delta);
      return next;
    },

    async getUsageTotal(day, kind: UsageKind) {
      let rows: Record<string, unknown>[];
      try {
        rows = await run(
          usage.select("used").eq("owner_id", GLOBAL_USAGE_OWNER).eq("day", day).eq("kind", kind).limit(1),
          "usage.total",
        );
      } catch (error) {
        dbThrow("usage.total", error);
      }
      return rows.length > 0 ? Number(rows[0].used ?? 0) : 0;
    },
  };

  async function incrementUsage(ownerId: string, day: string, kind: UsageKind, delta: number): Promise<number> {
    const rows = await run(
      usage.select("used").eq("owner_id", ownerId).eq("day", day).eq("kind", kind).limit(1),
      "usage.add",
    );
    const now = new Date().toISOString();
    if (rows.length > 0) {
      const next = Number(rows[0].used ?? 0) + delta;
      await run(
        usage
          .update({ used: next, updated_at: now })
          .eq("owner_id", ownerId)
          .eq("day", day)
          .eq("kind", kind)
          .select("owner_id"),
        "usage.add",
      );
      return next;
    }
    try {
      await run(usage.insert({ owner_id: ownerId, day, kind, used: delta, updated_at: now }), "usage.add");
      return delta;
    } catch {
      const retry = await run(
        usage.select("used").eq("owner_id", ownerId).eq("day", day).eq("kind", kind).limit(1),
        "usage.retry",
      );
      const next = Number(retry[0]?.used ?? 0) + delta;
      await run(
        usage
          .update({ used: next, updated_at: now })
          .eq("owner_id", ownerId)
          .eq("day", day)
          .eq("kind", kind)
          .select("owner_id"),
        "usage.retry",
      );
      return next;
    }
  }

  return store;
}
