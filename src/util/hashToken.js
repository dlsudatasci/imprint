import crypto from "crypto";

/**
 * SHA-256 of a token sent by email, the only form of it that is stored. The
 * route that sends a link and the one that opens it both use this, so the two
 * always match.
 */
export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}
