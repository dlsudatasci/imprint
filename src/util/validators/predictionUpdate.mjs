/**
 * The checks and the plan behind scripts/update-predictions.mjs.
 *
 * The detector does not change after launch, so an image keeps its boxes. Each
 * retraining cycle only adds the classifier's proposal to every suggestion,
 * `proposedObstructs` and `obstructionProbability`, and sets the image's
 * `modelVersion`.
 *
 * Nothing is written unless every check passes: every image exists, every suggestion
 * gets exactly one proposal, and no served image is missing from the file, unless
 * partial runs are allowed.
 *
 * The file the retraining pipeline writes:
 *
 *   {
 *     "modelVersion": "v1-xgboost",
 *     "decisionThreshold": 0.42,
 *     "predictions": [
 *       {
 *         "imageID": 1459,
 *         "proposals": [
 *           { "boxId": "mly-0", "obstructs": false, "probability": 0.12 },
 *           { "boxId": "mly-3", "obstructs": true, "probability": 0.81 }
 *         ]
 *       }
 *     ]
 *   }
 *
 * `obstructs` must be true exactly when the probability is at or above
 * `decisionThreshold`, or the file is refused.
 *
 * No `@/` imports, since the script loads this with plain Node.
 */

import { ObjectId } from "mongodb";

export const MODEL_VERSION_PATTERN = /^v\d+-\w[\w-]*$/;

/** Where the proposal goes on each suggestion */
export const PROPOSAL_FIELDS = Object.freeze({ obstructs: "proposedObstructs", probability: "obstructionProbability" });

/** Images served to contributors: deployment and reference images alike */
export const SERVED_POOL_STATUS = "served";

const isProbability = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;

/** Problems with the file itself, as readable strings. Empty when it is valid. */
export function validatePredictionFile(data) {
  const problems = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) return ["the file must hold one JSON object"];

  const { modelVersion, decisionThreshold, predictions } = data;
  if (typeof modelVersion !== "string" || !MODEL_VERSION_PATTERN.test(modelVersion)) {
    problems.push(`modelVersion ${JSON.stringify(modelVersion)} must look like v<number>-<name>, for example v1-xgboost`);
  }
  const thresholdOk = isProbability(decisionThreshold);
  if (!thresholdOk) problems.push("decisionThreshold must be a number from 0 to 1");
  if ("boxes" in data || (Array.isArray(predictions) && predictions.some((e) => e && typeof e === "object" && "boxes" in e))) {
    problems.push("boxes are not accepted: the detector's boxes never change, only the proposals do (use proposals)");
  }
  if (!Array.isArray(predictions) || predictions.length === 0) {
    problems.push("predictions must be a non-empty array");
    return problems;
  }

  const seen = new Set();
  predictions.forEach((entry, i) => {
    const tag = `predictions[${i}]`;
    if (!entry || typeof entry !== "object") {
      problems.push(`${tag} is not an object`);
      return;
    }
    const { imageID, proposals } = entry;
    if (!Number.isSafeInteger(imageID) || imageID < 1) {
      problems.push(`${tag}: imageID must be a positive whole number`);
    } else if (seen.has(imageID)) {
      problems.push(`${tag}: imageID ${imageID} appears twice`);
    } else {
      seen.add(imageID);
    }
    if (!Array.isArray(proposals)) {
      problems.push(`${tag} (imageID ${imageID}): proposals must be an array`);
      return;
    }
    const boxIds = new Set();
    proposals.forEach((p, j) => {
      const ptag = `${tag} (imageID ${imageID}) proposals[${j}]`;
      if (!p || typeof p !== "object") {
        problems.push(`${ptag} is not an object`);
        return;
      }
      if (typeof p.boxId !== "string" || !p.boxId) problems.push(`${ptag}: boxId must be a non-empty string`);
      else if (boxIds.has(p.boxId)) problems.push(`${ptag}: box ${p.boxId} has two proposals`);
      else boxIds.add(p.boxId);
      if (typeof p.obstructs !== "boolean") problems.push(`${ptag}: obstructs must be true or false`);
      if (!isProbability(p.probability)) problems.push(`${ptag}: probability must be a number from 0 to 1`);
      else if (thresholdOk && typeof p.obstructs === "boolean" && p.obstructs !== p.probability >= decisionThreshold) {
        problems.push(`${ptag}: obstructs is ${p.obstructs} but probability ${p.probability} is ${p.probability >= decisionThreshold ? "at or above" : "below"} the threshold ${decisionThreshold}`);
      }
    });
  });
  return problems;
}

/**
 * What an update would write: `problems` (nothing may be written while there are any),
 * `updates` (one per image) and `counts`.
 *
 * An image already at this modelVersion is skipped unless `force` is set, so a run that
 * stopped can be run again. A served image missing from the file is a problem unless
 * `allowPartial` is set.
 */
export function planPredictionUpdate(data, images, { force = false, allowPartial = false } = {}) {
  const problems = [];
  const byId = new Map((images || []).map((img) => [img.imageID, img]));
  const inFile = new Set();
  const updates = [];
  const counts = {
    imagesInFile: data.predictions.length,
    imagesUpdated: 0,
    imagesSkippedSameVersion: 0,
    proposalsWritten: 0,
    imagesNotServed: 0,
    servedImagesNotInFile: 0,
  };

  for (const entry of data.predictions) {
    inFile.add(entry.imageID);
    const img = byId.get(entry.imageID);
    if (!img) {
      problems.push(`imageID ${entry.imageID} is not in the Image collection`);
      continue;
    }
    if (img.poolStatus !== SERVED_POOL_STATUS) counts.imagesNotServed += 1;

    const list = Array.isArray(img.annotationList) ? img.annotationList : [];
    // Every box on an image record is a suggestion: drawn boxes live in the annotations
    const suggestionIds = list.filter((box) => box && box.editable !== true).map((box) => String(box.id));
    const proposals = new Map(entry.proposals.map((p) => [p.boxId, p]));
    for (const boxId of proposals.keys()) {
      if (!suggestionIds.includes(boxId)) problems.push(`imageID ${entry.imageID}: box ${boxId} is not one of its suggestions`);
    }
    for (const id of suggestionIds) {
      if (!proposals.has(id)) problems.push(`imageID ${entry.imageID}: suggestion ${id} has no proposal`);
    }

    if (!force && img.modelVersion === data.modelVersion) {
      counts.imagesSkippedSameVersion += 1;
      continue;
    }

    const annotationList = list.map((box) => {
      const p = box && box.editable !== true ? proposals.get(String(box.id)) : undefined;
      if (!p) return box;
      return { ...box, [PROPOSAL_FIELDS.obstructs]: p.obstructs, [PROPOSAL_FIELDS.probability]: p.probability };
    });
    updates.push({ imageID: img.imageID, fromVersion: img.modelVersion ?? null, suggestionIds, annotationList });
    counts.imagesUpdated += 1;
    counts.proposalsWritten += proposals.size;
  }

  const notInFile = (images || [])
    .filter((img) => img.poolStatus === SERVED_POOL_STATUS && !inFile.has(img.imageID))
    .map((img) => img.imageID)
    .sort((a, b) => a - b);
  counts.servedImagesNotInFile = notInFile.length;
  if (notInFile.length > 0 && !allowPartial) {
    const shown = notInFile.slice(0, 10).join(", ");
    problems.push(`${notInFile.length} image(s) served to contributors are not in the file (${shown}${notInFile.length > 10 ? ", ..." : ""}). Every served image is recomputed each cycle. Use --allow-partial only to finish a run that was split on purpose`);
  }

  return { problems, updates, counts };
}

/**
 * The write for one image. It matches the image only as it was when planned, so no
 * change is overwritten.
 */
export function updateOperation(update, modelVersion, now = new Date()) {
  const filter = {
    imageID: update.imageID,
    modelVersion: update.fromVersion,
    annotationList: { $size: update.annotationList.length },
  };
  if (update.suggestionIds.length > 0) filter["annotationList.id"] = { $all: update.suggestionIds };
  return {
    updateOne: {
      filter,
      update: { $set: { annotationList: update.annotationList, modelVersion, predictionUpdatedAt: now } },
    },
  };
}

/** A session a contributor or annotator still has open */
export const ACTIVE_SESSION_STATUS = "active";

/** After this many hours without activity, a session no longer holds back an update. */
export const INACTIVE_SESSION_HOURS = 12;

const HOUR_MS = 60 * 60 * 1000;

const toTime = (d) => {
  const t = d instanceof Date ? d.getTime() : typeof d === "string" || typeof d === "number" ? new Date(d).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
};

/**
 * When a session was last in use: the latest of its start, any telemetry event of its
 * user since, and any pending answer of theirs. Null when none has a date.
 */
export function sessionLastActivity({ createdAt, telemetryTimes = [], pendingDates = [] } = {}) {
  const created = toTime(createdAt);
  const times = [created];
  for (const t of telemetryTimes) {
    const time = toTime(t);
    // An event from before the session started is not activity in it
    if (time !== null && (created === null || time >= created)) times.push(time);
  }
  for (const d of pendingDates) times.push(toTime(d));
  const known = times.filter((t) => t !== null);
  return known.length > 0 ? new Date(Math.max(...known)) : null;
}

/**
 * Whether a session holds back an update at `now`. One with no date at all counts as in
 * use.
 */
export function isBlockingSession(lastActivity, now = new Date()) {
  const last = toTime(lastActivity);
  if (last === null) return true;
  return now.getTime() - last < INACTIVE_SESSION_HOURS * HOUR_MS;
}

/**
 * The counts, { active, blocking, inactive, inactiveSessionIds }. The ids are the
 * sessions', never a user's.
 */
export function blockingSessionCounts(sessions = [], now = new Date()) {
  const inactiveSessionIds = [];
  let blocking = 0;
  for (const s of sessions) {
    if (isBlockingSession(s.lastActivity, now)) blocking += 1;
    else inactiveSessionIds.push(s._id);
  }
  return { active: sessions.length, blocking, inactive: inactiveSessionIds.length, inactiveSessionIds };
}

/** A user id as stored either way: as text and, when it is one, as an ObjectId (as ownedFilter matches them) */
export function userIdValues(userId, ObjectIdClass = ObjectId) {
  const id = String(userId);
  return /^[0-9a-f]{24}$/i.test(id) ? [id, new ObjectIdClass(id)] : [id];
}

/**
 * Counts the active sessions that hold back an update. They are only read, never
 * changed.
 */
export async function countBlockingSessions(db, { now = new Date() } = {}) {
  const sessions = await db
    .collection("sessions")
    .find({ status: ACTIVE_SESSION_STATUS }, { projection: { _id: 1, userId: 1, createdAt: 1 } })
    .toArray();

  const withActivity = await Promise.all(
    sessions.map(async (s) => {
      const ids = s.userId == null ? [] : userIdValues(s.userId);
      if (ids.length === 0) return { _id: s._id, lastActivity: sessionLastActivity({ createdAt: s.createdAt }) };
      const created = toTime(s.createdAt);
      const [event, pending] = await Promise.all([
        db.collection("telemetry_logs").findOne(
          { userId: { $in: ids }, ...(created === null ? {} : { timestamp: { $gte: new Date(created) } }) },
          { sort: { timestamp: -1 }, projection: { timestamp: 1 } }
        ),
        db.collection("annotations").findOne(
          { userId: { $in: ids }, status: "pending" },
          { sort: { date: -1 }, projection: { date: 1 } }
        ),
      ]);
      return {
        _id: s._id,
        lastActivity: sessionLastActivity({
          createdAt: s.createdAt,
          telemetryTimes: event ? [event.timestamp] : [],
          pendingDates: pending ? [pending.date] : [],
        }),
      };
    })
  );
  return blockingSessionCounts(withActivity, now);
}

const sessionsWord = (n) => (n === 1 ? "1 session has" : `${n} sessions have`);

/**
 * Whether an update may be written. An answer is stored with the image's current
 * modelVersion, so a write while someone is answering would label it with the wrong
 * model. With --apply any session in use refuses it, and without it only warns.
 *
 * Returns { refuse, line, message }: `line` is the counts, always printed.
 */
export function activeSessionCheck({ active = 0, blocking = 0, inactive = 0 } = {}, { apply = false } = {}) {
  const h = INACTIVE_SESSION_HOURS;
  const line =
    active > 0
      ? `${active} active session(s): ${blocking} with activity in the last ${h} h, ${inactive} inactive for ${h} h or more (left open, ignored).`
      : "0 active session(s).";
  if (!(blocking > 0)) return { refuse: false, line, message: null };
  if (!apply) {
    return { refuse: false, line, message: `Warning: --apply will refuse to write while ${sessionsWord(blocking)} had activity in the last ${h} h.` };
  }
  return {
    refuse: true,
    line,
    message: `Refusing to write while ${sessionsWord(blocking)} had activity in the last ${h} h. No image was changed. Run again later.`,
  };
}

/** The session fields every logged update carries, so the analysis can find answers given in the ignored sessions */
export function sessionLogFields(sessions) {
  return {
    activeSessions: sessions.active,
    inactiveSessionsIgnored: sessions.inactive,
    inactiveSessionIds: sessions.inactiveSessionIds,
    inactiveSessionHours: INACTIVE_SESSION_HOURS,
  };
}

/**
 * Writes a plan with no problems and logs MODEL_PREDICTIONS_UPDATED. Without `apply`,
 * or while any session is in use, it writes nothing.
 *
 * Returns the session counts and { message, refused, written, modified, unchanged,
 * logged }. `unchanged` images were changed by someone else meanwhile, and left alone.
 */
export async function runPredictionUpdate(db, { data, updates, counts }, { apply = false, partial = false, now = new Date() } = {}) {
  const sessions = await countBlockingSessions(db, { now });
  const { refuse, line, message } = activeSessionCheck(sessions, { apply });
  const result = {
    activeSessions: sessions.active,
    blockingSessions: sessions.blocking,
    inactiveSessions: sessions.inactive,
    inactiveSessionIds: sessions.inactiveSessionIds,
    sessionsLine: line,
    message,
    refused: refuse,
    written: false,
    modified: 0,
    unchanged: 0,
    logged: false,
  };
  if (!apply || refuse) return result;

  result.written = true;
  if (updates.length > 0) {
    const write = await db.collection("Image").bulkWrite(updates.map((u) => updateOperation(u, data.modelVersion, now)), { ordered: false });
    result.modified = write.modifiedCount;
    result.unchanged = Math.max(0, updates.length - write.matchedCount);
  }

  // A run that wrote nothing (every image already at this version) is not a cycle
  if (result.modified > 0) {
    await db.collection("telemetry_logs").insertOne({
      event: "MODEL_PREDICTIONS_UPDATED",
      modelVersion: data.modelVersion,
      decisionThreshold: data.decisionThreshold,
      predictionsInFile: counts.imagesInFile,
      imagesUpdated: result.modified,
      imagesSkippedSameVersion: counts.imagesSkippedSameVersion,
      proposalsWritten: counts.proposalsWritten,
      servedImagesNotInFile: counts.servedImagesNotInFile,
      partial,
      ...sessionLogFields(sessions),
      timestamp: now,
    });
    result.logged = true;
  }
  return result;
}
