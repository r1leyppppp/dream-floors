import type { UserRecord } from "./contract.ts";

export const SESSION_COOKIE = "meng_session";
export const SESSION_DAYS = 30;
const ITERATIONS = 210_000;
const USERNAME = /^[\p{L}\p{N}_-]{3,24}$/u;

export class AuthError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function checkUsername(value: string): string {
  const username = normalizeUsername(value);
  if (!USERNAME.test(username)) {
    throw new AuthError("invalid_username", "用户名需要 3 到 24 个字，只能是文字、数字、下划线或短横线。", 400);
  }
  return username;
}

export function checkPassword(value: string): string {
  if (value.length < 8 || value.length > 128) {
    throw new AuthError("weak_password", "密码需要 8 到 128 位。", 400);
  }
  return value;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2$sha256$${ITERATIONS}$${base64Url(salt)}$${base64Url(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 5 || parts[0] !== "pbkdf2" || parts[1] !== "sha256") return false;
  const iterations = Number(parts[2]);
  if (!Number.isInteger(iterations) || iterations < 10_000) return false;
  let salt: Uint8Array;
  let expected: Uint8Array;
  try {
    salt = fromBase64Url(parts[3]);
    expected = fromBase64Url(parts[4]);
  } catch {
    return false;
  }
  const actual = await derive(password, salt, iterations);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let index = 0; index < actual.length; index += 1) diff |= actual[index] ^ expected[index];
  return diff === 0;
}

export function createSessionToken(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function readCookie(request: Request, name: string): string {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return "";
      }
    }
  }
  return "";
}

export function isSecureRequest(request: Request): boolean {
  if (request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https") return true;
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function sessionCookie(request: Request, token: string | null): string {
  const secure = isSecureRequest(request) ? "; Secure" : "";
  if (!token) {
    return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
  }
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${
    SESSION_DAYS * 24 * 60 * 60
  }${secure}`;
}

export function isAdminUser(user: UserRecord | null, env: (name: string) => string | undefined): boolean {
  if (!user) return false;
  if (user.isAdmin) return true;
  const ids = (env("MENG_ADMIN_IDS") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (ids.includes(user.id)) return true;
  const names = (env("MENG_ADMIN_USERNAMES") ?? "")
    .split(",")
    .map((item) => normalizeUsername(item))
    .filter(Boolean);
  return names.includes(user.username);
}

export function publicUser(user: UserRecord, admin: boolean) {
  return { id: user.id, name: user.displayName, username: user.username, picture: "", admin };
}
