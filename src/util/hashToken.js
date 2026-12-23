import crypto from "crypto";

/** SHA-256 of an emailed token, the only form of it that is stored. */
export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}
