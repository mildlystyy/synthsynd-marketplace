import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const RECOVERY_INTENT_COOKIE = "synthsynd_recovery_intent";
export const RECOVERY_SESSION_COOKIE = "synthsynd_recovery_verified";
export const RECOVERY_INTENT_TTL_SECONDS = 10 * 60;
export const RECOVERY_SESSION_TTL_SECONDS = 15 * 60;

const PROOF_SECRET_ENV = "MARKETPLACE_RECOVERY_PROOF_SECRET";
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

function proofSecret(): string | null {
  const secret = process.env[PROOF_SECRET_ENV];
  return secret && Buffer.byteLength(secret, "utf8") >= 32 ? secret : null;
}

function signatureFor(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

/** Create a user-bound proof; null means the server-only signing key is missing or too short. */
export function createRecoveryProof(userId: string, nowSeconds = Math.floor(Date.now() / 1000)): string | null {
  const secret = proofSecret();
  if (!secret || !userId || userId.length > 255 || !Number.isSafeInteger(nowSeconds)) return null;

  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    exp: nowSeconds + RECOVERY_SESSION_TTL_SECONDS,
  })).toString("base64url");
  const signature = signatureFor(payload, secret).toString("base64url");
  return payload + "." + signature;
}

/** Verify proof authenticity, expiry and binding to the current Supabase user. */
export function verifyRecoveryProof(
  proof: string | undefined,
  userId: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const secret = proofSecret();
  if (!secret || !proof || proof.length > 2048 || !userId || !Number.isSafeInteger(nowSeconds)) return false;

  const parts = proof.split(".");
  if (parts.length !== 2 || !parts.every(part => BASE64URL_PATTERN.test(part))) return false;

  try {
    const suppliedSignature = Buffer.from(parts[1], "base64url");
    if (suppliedSignature.toString("base64url") !== parts[1]) return false;
    const expectedSignature = signatureFor(parts[0], secret);
    if (suppliedSignature.length !== expectedSignature.length || !timingSafeEqual(suppliedSignature, expectedSignature)) return false;

    const payloadBytes = Buffer.from(parts[0], "base64url");
    if (payloadBytes.toString("base64url") !== parts[0]) return false;
    const payload: unknown = JSON.parse(payloadBytes.toString("utf8"));
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return false;

    const values = payload as Record<string, unknown>;
    return Object.keys(values).length === 2 &&
      values.sub === userId &&
      typeof values.exp === "number" &&
      Number.isSafeInteger(values.exp) &&
      values.exp > nowSeconds;
  } catch {
    return false;
  }
}
