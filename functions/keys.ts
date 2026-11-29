const VERSION = "v1";
const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function aesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export function keyStorageSecret(
  getEnv: (name: string) => string | undefined,
): string | null {
  const secret = (getEnv("MENG_KEY_SECRET") ?? "").trim();
  return secret.length >= 16 ? secret : null;
}

export async function encryptSecret(secret: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(secret);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(plain));
  return `${VERSION}.${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
}

export async function decryptSecret(secret: string, payload: string): Promise<string | null> {
  const parts = payload.split(".");
  if (parts.length !== 3 || parts[0] !== VERSION) return null;
  try {
    const key = await aesKey(secret);
    const iv = new Uint8Array(fromBase64(parts[1]));
    const data = new Uint8Array(fromBase64(parts[2]));
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

export function maskSecret(plain: string): string {
  const trimmed = plain.trim();
  if (trimmed.length <= 6) return "••••";
  return `••••${trimmed.slice(-4)}`;
}
