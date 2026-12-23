import crypto from "crypto";

/**
 * The two locks on POST /api/internal/campaigns. Unless both hold, the answer is a 404,
 * as if the route did not exist.
 *
 * 1. The request comes from inside the container (fromInsideContainer). 2.
 * `Authorization: Bearer <CAMPAIGN_SECRET>`, compared in constant time. With no secret
 * set, every
 *    request is refused.
 */

export const LOOPBACK = Object.freeze(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
// Set only by a proxy. Next.js itself never adds these.
const PROXY_ONLY_HEADERS = ["x-real-ip", "forwarded"];

/**
 * True for a request from this machine that no proxy passed on: a loopback socket, only
 * loopback addresses in x-forwarded-for, and no x-real-ip or forwarded header. Next.js
 * adds x-forwarded-* to every request itself, so their presence alone says nothing.
 */
export function fromInsideContainer(req) {
  const address = req?.socket?.remoteAddress;
  if (!LOOPBACK.includes(address)) return false;
  const headers = req.headers || {};
  if (PROXY_ONLY_HEADERS.some((h) => headers[h] !== undefined)) return false;
  const forwarded = headers["x-forwarded-for"];
  if (forwarded === undefined) return true;
  const hops = (Array.isArray(forwarded) ? forwarded.join(",") : String(forwarded)).split(",").map((s) => s.trim());
  return hops.length > 0 && hops.every((hop) => LOOPBACK.includes(hop));
}

export function hasCampaignSecret(req, secret) {
  if (!secret) return false;
  const header = req?.headers?.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
  // Hash both sides, so the compare is constant-time whatever the lengths
  const given = crypto.createHash("sha256").update(header.slice("Bearer ".length)).digest();
  const expected = crypto.createHash("sha256").update(String(secret)).digest();
  return crypto.timingSafeEqual(given, expected);
}

export function campaignRouteAllowed(req, secret) {
  return fromInsideContainer(req) && hasCampaignSecret(req, secret);
}
