/**
 * Keeps the browser's saved copy of a session (util/sessionCache) in step with the
 * server's. It goes out of step when the session is stopped, finished or replaced
 * elsewhere, and an answer sent from it is then refused.
 */
import { DEFAULT_MODEL_VERSION } from "./annotationGet";

/**
 * Why annotationSubmit refused an image because of the session (`code`). MODEL_UPDATED:
 * the photo's suggestions were updated after the page loaded them.
 */
export const SESSION_CHANGED_CODES = Object.freeze({
  noSession: "NO_ACTIVE_SESSION",
  otherSession: "IMAGE_NOT_IN_SESSION",
  modelUpdated: "MODEL_UPDATED",
});

/** True when a refused submit's body says the session it belonged to is not the current one */
export function isSessionChanged(body) {
  return Object.values(SESSION_CHANGED_CODES).includes(body?.code);
}

/** A batch's images, by Image _id as text, in order */
export function batchIds(data) {
  const records = Array.isArray(data?.imgRecords) ? data.imgRecords : [];
  return records.map((img) => (img && img._id != null ? String(img._id) : null));
}

/** The same images in the same order, none of them missing an _id */
export function sameBatch(a, b) {
  const x = batchIds(a);
  const y = batchIds(b);
  return x.length > 0 && x.length === y.length && x.every((id, i) => id !== null && id === y[i]);
}

/** A batch's model versions by Image _id as text, an image with none as DEFAULT_MODEL_VERSION (as annotationGet serves it) */
export function batchModelVersions(data) {
  const records = Array.isArray(data?.imgRecords) ? data.imgRecords : [];
  const versions = new Map();
  for (const img of records) {
    if (img && img._id != null) versions.set(String(img._id), img.modelVersion || DEFAULT_MODEL_VERSION);
  }
  return versions;
}

/** True when any image's suggestions come from a different model in the two copies of a batch */
export function modelVersionsDiffer(a, b) {
  const x = batchModelVersions(a);
  const y = batchModelVersions(b);
  for (const [id, version] of x) {
    if (y.has(id) && y.get(id) !== version) return true;
  }
  return false;
}

/**
 * What to do with the saved copy once the server has said what is active:
 *   "keep"     it is the current session, or the server could not be asked
 *   "replace"  another session is active, or this one's suggestions were updated
 *   "clear"    nothing is active any more
 */
export function cachedSessionCheck(cached, server) {
  if (!server || typeof server !== "object" || server.error) return "keep";
  const active = server.isExistingSession === true && Array.isArray(server.imgRecords) && server.imgRecords.length > 0;
  if (!active) return "clear";
  if (!sameBatch(cached, server)) return "replace";
  return modelVersionsDiffer(cached, server) ? "replace" : "keep";
}
