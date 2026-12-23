/**
 * Where a session may stand, 1-based: 1 is its first photo, `total` its last and `total
 * + 1` the finished screen.
 *
 * Never past the next unfinished photo (`completedCount + 1`), or a hand-made request
 * could open photos never seen.
 */

/** The session's photo count: its images as served, or the size chosen for a session without them */
export function sessionTotal(session) {
  if (Array.isArray(session?.imageIDs) && session.imageIDs.length > 0) return session.imageIDs.length;
  const total = Number(session?.totalCount);
  return Number.isInteger(total) && total > 0 ? total : 0;
}

/** How many of the session's photos were sent (each counted once) */
export function completedCount(session) {
  return Array.isArray(session?.completedImageIDs) ? new Set(session.completedImageIDs.map(String)).size : 0;
}

/**
 * The position to store or serve. One over the limit is lowered, not refused, so an
 * older page still works.
 */
export function capPosition(requested, { total, completedCount: done }) {
  const next = (Number.isInteger(done) && done >= 0 ? done : 0) + 1;
  // A session whose size is unknown is capped by what was sent alone
  const finished = Number.isInteger(total) && total > 0 ? total + 1 : Infinity;
  return Math.min(requested, next, finished);
}

/** True when `imageID` was already sent in this session (ids compared as text: stored ones may be numbers) */
export function wasSent(session, imageID) {
  return Array.isArray(session?.completedImageIDs) && session.completedImageIDs.some((id) => String(id) === String(imageID));
}
