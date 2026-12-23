/**
 * The admin page's average session duration: from a completed session's `createdAt` to
 * its `completedAt`, since the telemetry has no duration. Contributors only. A session
 * has no role, so annotators are left out by their user ids, as text and as ObjectId.
 */

/** Both forms of each annotator's id, for a `$nin` on a session's `userId` */
export function annotatorIdForms(annotators = []) {
  return annotators.flatMap(({ _id }) => [_id.toString(), _id]);
}

/** The completed sessions worth reading: contributors', with an end time */
export function completedSessionQuery(annotatorIds = []) {
  return {
    status: "completed",
    completedAt: { $exists: true },
    ...(annotatorIds.length > 0 ? { userId: { $nin: annotatorIds } } : {}),
  };
}

/** A session's start or end as epoch ms, or null when it is missing or not a date */
function timeOf(value) {
  if (value == null) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * The mean length, in ms, or null. It applies the query's rules again, so it does not
 * depend on the query.
 */
export function averageSessionDurationMs(sessions = [], annotatorIds = []) {
  const annotators = new Set(annotatorIds.map(String));
  const lengths = [];
  for (const session of sessions) {
    if (session?.status !== "completed") continue;
    if (annotators.has(String(session.userId))) continue;
    const start = timeOf(session.createdAt);
    const end = timeOf(session.completedAt);
    if (start === null || end === null || end < start) continue;
    lengths.push(end - start);
  }
  if (lengths.length === 0) return null;
  return lengths.reduce((sum, ms) => sum + ms, 0) / lengths.length;
}
