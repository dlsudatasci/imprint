export const ALLOWED_SESSION_SIZES = [5, 10, 20, 40];
export const ANNOTATOR_SESSION_SIZES = [10, 25, 50];

/** One reference image in this many, over all of a contributor's images. */
export const REFERENCE_RATE = 8;

/** The model behind images whose record names none: the original Mapillary detections. */
export const DEFAULT_MODEL_VERSION = "v0-mapillary";

export function ensureModelVersion(imgRecords) {
  for (const img of imgRecords) {
    if (!img.modelVersion) img.modelVersion = DEFAULT_MODEL_VERSION;
  }
}

function toCount(n) {
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/**
 * How many reference images a new session of `totalCount` images gets, after
 * `priorServed` earlier ones. It is the change in round(served / 8), so the running
 * total stays at one in eight whatever sizes the person picks. A short session may get
 * none.
 */
export function calculateReferenceCount(totalCount, priorServed = 0) {
  const size = toCount(totalCount);
  const prior = toCount(priorServed);
  const cumulative = (n) => Math.floor((n + REFERENCE_RATE / 2) / REFERENCE_RATE);
  return cumulative(prior + size) - cumulative(prior);
}

/** Who gets which images: see annotationGet. Nobody gets reserve images. */
export const REFERENCE_MATCH = { isReference: true, poolStatus: "served" };
export const ANNOTATOR_MODEL_DEV_MATCH = { isReference: { $ne: true }, poolStatus: "model_dev" };
export const CONTRIBUTOR_DEPLOYMENT_MATCH = { isReference: false, poolStatus: "served" };

/** Fields of an Image record that never leave the server (see toClientImage). */
export const SERVER_ONLY_FIELDS = Object.freeze({ referenceGroundTruth: 0, step3AnnotationList: 0 });

/**
 * Draws up to `limit` images that `match` allows, least annotated first and at random
 * among ties.
 *
 * Only the ids are sorted, and the chosen records looked up after, since a whole record
 * is about 7 KB.
 */
export function leastAnnotatedPipeline(match, limit) {
  return [
    { $match: match },
    { $project: { annotationCount: { $ifNull: ["$annotationCount", 0] } } },
    { $addFields: { rand: { $rand: {} } } },
    { $sort: { annotationCount: 1, rand: 1 } },
    { $limit: limit },
    { $lookup: { from: "Image", localField: "_id", foreignField: "_id", pipeline: [{ $project: SERVER_ONLY_FIELDS }], as: "doc" } },
    { $unwind: "$doc" },
    { $replaceRoot: { newRoot: { $mergeObjects: ["$doc", { annotationCount: "$annotationCount" }] } } },
  ];
}

/**
 * The same rules for one image. Checked again after drawing, so a wrong query can never
 * give a contributor a model-development image.
 */
export function canServeImage(img, isAnnotator) {
  if (!img || typeof img !== "object") return false;
  if (img.isReference === true) return img.poolStatus === "served";
  if (isAnnotator) return img.poolStatus === "model_dev";
  return img.poolStatus === "served" && img.isReference === false;
}

/**
 * An Image record that is safe to send to the browser. referenceGroundTruth is the
 * annotators' answers, which nobody being scored may see. step3AnnotationList is kept
 * on record only. A contributor's copy also leaves out what would tell a reference
 * photo from any other.
 */
export function toClientImage(image, { isAnnotator = false } = {}) {
  if (!image || typeof image !== "object") return image;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose
  const { referenceGroundTruth, step3AnnotationList, ...rest } = image;
  if (isAnnotator) return rest;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose
  const { isReference, poolStatus, annotationCount, sidewalkAgreement, ...shown } = rest;
  return shown;
}

/**
 * The furthest image reached in a resumed session, 1-based: one past the last one sent,
 * at least the current one. The strip can open any image up to it.
 */
export function reachedCountOf(imageIDs, completedImageIDs, currentCount, totalCount) {
  const done = new Set((Array.isArray(completedImageIDs) ? completedImageIDs : []).map(String));
  let last = 0;
  (Array.isArray(imageIDs) ? imageIDs : []).forEach((id, i) => {
    if (done.has(String(id))) last = i + 1;
  });
  const current = Number.isInteger(currentCount) && currentCount > 0 ? currentCount : 1;
  const reached = Math.max(current, last + 1);
  return Number.isInteger(totalCount) && totalCount > 0 ? Math.min(totalCount, reached) : reached;
}

/**
 * A saved suggestion with the proposal from the record's suggestion of the same id,
 * since proposals change with each cycle. What the person saw stays in its
 * initialState.
 */
export function withRecordProposal(saved, recordBox) {
  if (!saved || typeof saved !== "object") return saved;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- replaced from the record
  const { proposedObstructs, obstructionProbability, ...rest } = saved;
  if (typeof recordBox?.proposedObstructs !== "boolean") return rest;
  return {
    ...rest,
    proposedObstructs: recordBox.proposedObstructs,
    ...(typeof recordBox.obstructionProbability === "number" ? { obstructionProbability: recordBox.obstructionProbability } : {}),
  };
}

/**
 * Local testing only: with ANNOTATOR_MODEL_DEV_FIRST=true, annotators get
 * model-development images first, to try all three steps without doing the reference
 * images. Ignored in a production build.
 */
export function annotatorModelDevFirst(env = process.env) {
  return env.NODE_ENV !== "production" && env.ANNOTATOR_MODEL_DEV_FIRST === "true";
}

function shuffled(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The model-development images an annotator may get, each with:
 *
 *   doneCount      completed annotator annotations, read from `annotations`, since annotationCount
 *                  moves only when a session completes
 *   openElsewhere  in another person's active session
 *   completedByMe  completed by this annotator, so never picked
 */
export function toModelDevCandidates({ images = [], doneCounts = new Map(), openImageIds = [], completedImageIDs = [] } = {}) {
  const open = new Set(openImageIds.map(String));
  const mine = new Set(completedImageIDs);
  return images
    .filter(Boolean)
    .map((img) => ({
      ...img,
      doneCount: doneCounts.get(img.imageID) ?? 0,
      openElsewhere: open.has(String(img._id)),
      completedByMe: mine.has(img.imageID),
    }));
}

/**
 * Which model-development images go into an annotator's session, so that every image is
 * done once before any is done twice:
 *
 *   (a) images nobody has done and nobody else has open, in random order
 *   (b) images nobody has done but someone else has open
 *   (c) the least-done images, at random among ties
 *
 * Returns at most `requested`. `random` is there for tests.
 */
export function pickAnnotatorModelDev({ candidates = [], requested = 0, random = Math.random } = {}) {
  const want = toCount(requested);
  const pool = candidates.filter((c) => c && !c.completedByMe);

  const untouchedFree = pool.filter((c) => !c.doneCount && !c.openElsewhere);
  const untouchedOpen = pool.filter((c) => !c.doneCount && c.openElsewhere);
  // Shuffled first, then a stable sort, so ties stay in random order
  const done = shuffled(pool.filter((c) => c.doneCount > 0), random)
    .sort((a, b) => a.doneCount - b.doneCount);

  return [
    ...shuffled(untouchedFree, random),
    ...shuffled(untouchedOpen, random),
    ...done,
  ].slice(0, want);
}
