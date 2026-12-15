import crypto from "crypto";

/**
 * Verify HMAC-SHA256 signature from a webhook request.
 * Meta sends the signature in the X-Hub-Signature-256 header
 * as "sha256=<hex_digest>".
 */
export function verifyHmacSignature(
  payload: string,
  signature: string | null,
  secret: string
): boolean {
  if (!signature || !secret) return false;

  const expectedPrefix = "sha256=";
  if (!signature.startsWith(expectedPrefix)) return false;

  const receivedDigest = signature.slice(expectedPrefix.length);
  const expectedDigest = crypto
    .createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("hex");

  // Use timing-safe comparison to prevent timing attacks
  try {
    return crypto.timingSafeEqual(
      Buffer.from(receivedDigest, "hex"),
      Buffer.from(expectedDigest, "hex")
    );
  } catch {
    return false;
  }
}

/**
 * Get the raw body from a request for signature verification.
 */
export async function getRawBody(request: Request): Promise<string> {
  return request.text();
}
