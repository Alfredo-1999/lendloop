/**
 * Computes an HMAC-SHA256 hex digest using Web Crypto API (supported in Convex runtime).
 */
export async function signHmacSha256(
  payload: string,
  secret: string
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload)
  );
  return Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Constant-time string comparison to mitigate timing attacks on HMAC verification.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies an incoming webhook/API request signed with `timestamp.body` HMAC-SHA256.
 * Rejects timestamps older than 5 minutes to prevent replay attacks.
 */
export async function verifySignedRequest(
  rawBody: string,
  signatureHeader: string | null,
  timestampHeader: string | null,
  secret: string | undefined
): Promise<boolean> {
  if (!secret || !signatureHeader || !timestampHeader) return false;

  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts)) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > 300) {
    return false;
  }

  const expected = await signHmacSha256(`${timestampHeader}.${rawBody}`, secret);
  const provided = signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();
  return timingSafeEqualHex(expected.toLowerCase(), provided);
}
