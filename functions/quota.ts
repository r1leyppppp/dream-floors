import type { Store, UsageKind } from "./contract.ts";

export interface QuotaLimits {
  perUser: number;
  global: number;
}

export interface QuotaCaps {
  text: QuotaLimits;
  image: QuotaLimits;
}

export interface QuotaSnapshot {
  kind: UsageKind;
  perUserLimit: number;
  perUserUsed: number;
  globalLimit: number;
  globalUsed: number;
  remaining: number;
  exhausted: boolean;
}

function limitFrom(
  getEnv: (name: string) => string | undefined,
  name: string,
  fallback: number,
): number {
  const raw = (getEnv(name) ?? "").trim();
  const value = Number(raw);
  if (!raw || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

export function quotaCaps(getEnv: (name: string) => string | undefined): QuotaCaps {
  return {
    text: {
      perUser: limitFrom(getEnv, "MENG_SITE_TEXT_PER_USER", 8),
      global: limitFrom(getEnv, "MENG_SITE_TEXT_GLOBAL", 150),
    },
    image: {
      perUser: limitFrom(getEnv, "MENG_SITE_IMAGE_PER_USER", 6),
      global: limitFrom(getEnv, "MENG_SITE_IMAGE_GLOBAL", 80),
    },
  };
}

export function usageDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export async function quotaSnapshot(
  store: Store,
  userId: string,
  kind: UsageKind,
  caps: QuotaCaps,
  day = usageDay(),
): Promise<QuotaSnapshot> {
  const perUserUsed = await store.getUsage(userId, day, kind);
  const globalUsed = await store.getUsageTotal(day, kind);
  const limits = caps[kind];
  const remaining = Math.max(0, Math.min(limits.perUser - perUserUsed, limits.global - globalUsed));
  return {
    kind,
    perUserLimit: limits.perUser,
    perUserUsed,
    globalLimit: limits.global,
    globalUsed,
    remaining,
    exhausted: remaining <= 0,
  };
}

export async function consumeQuota(
  store: Store,
  userId: string,
  snapshot: QuotaSnapshot,
  day = usageDay(),
): Promise<QuotaSnapshot> {
  const used = await store.addUsage(userId, day, snapshot.kind, 1);
  return {
    ...snapshot,
    perUserUsed: used,
    globalUsed: snapshot.globalUsed + 1,
    remaining: Math.max(0, snapshot.remaining - 1),
    exhausted: snapshot.remaining - 1 <= 0,
  };
}
