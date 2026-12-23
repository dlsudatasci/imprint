/**
 * How far the contributors are toward the next retraining cycle, for the admin
 * Retraining tab and the "cycle ready" email.
 *
 * It counts with the export's own buildRetrainingRows, so the two never disagree.
 * Contributors flagged by quality control are not taken out here. Only counts are
 * returned.
 */
import { buildRetrainingRows } from "@/util/validators/retrainingExport.mjs";

/**
 * A cycle runs every 1,750 judgments. The tab, the email and the tests all read it from
 * here.
 */
export const RETRAINING_INCREMENT = 1750;

/** The starting model, trained on the annotators' data, so not a retraining cycle. */
export const INITIAL_MODEL_VERSION = "v1-xgboost";

/** What buildRetrainingRows reads from an annotation, and nothing else. */
const ANNOTATION_PROJECTION = {
  _id: 0, imageID: 1, userId: 1, source: 1, selectedObjectsID: 1,
  newObjects: 1, hasSidewalk: 1, servedModelVersion: 1,
};
const IMAGE_PROJECTION = { _id: 0, imageID: 1, isReference: 1, width: 1, height: 1 };

/**
 * Cycles run are the distinct model versions written, without the starting model. The
 * next one is at (cycles run + 1) increments.
 */
export function retrainingProgress(judgments, cycleVersions) {
  const versions = new Set(cycleVersions.filter((v) => v && v !== INITIAL_MODEL_VERSION));
  const retrainingCyclesRun = versions.size;
  const nextRetrainingAt = (retrainingCyclesRun + 1) * RETRAINING_INCREMENT;
  return {
    retrainingCyclesRun,
    retrainingIncrement: RETRAINING_INCREMENT,
    nextRetrainingAt,
    judgmentsUntilNext: Math.max(0, nextRetrainingAt - judgments),
  };
}

/** The contributor judgments the retraining export would use, as counts only. */
export async function countContributorJudgments(db) {
  const annotations = await db.collection("annotations")
    .find({ status: "completed", source: { $ne: "annotator" } }, { projection: ANNOTATION_PROJECTION })
    .toArray();
  const imageIDs = [...new Set(annotations.map((a) => a.imageID))];
  const images = imageIDs.length === 0 ? [] : await db.collection("Image")
    .find({ imageID: { $in: imageIDs } }, { projection: IMAGE_PROJECTION })
    .toArray();
  const imageMap = new Map(images.map((img) => [img.imageID, img]));

  // The demographic columns do not decide which rows are kept
  const { rows, summary } = buildRetrainingRows({ annotations, userMap: new Map(), imageMap });
  return {
    contributorJudgments: rows.length,
    contributorAnnotations: annotations.length,
    contributorAnnotationsOnReference: summary.excludedReferenceAnnotations,
  };
}

/** The counts and the progress together, as the Retraining tab shows them. */
export async function readRetrainingProgress(db) {
  const [judgments, cycles] = await Promise.all([
    countContributorJudgments(db),
    db.collection("telemetry_logs")
      .find({ event: "MODEL_PREDICTIONS_UPDATED" }, { projection: { _id: 0, modelVersion: 1 } })
      .toArray(),
  ]);
  return {
    ...judgments,
    ...retrainingProgress(judgments.contributorJudgments, cycles.map((c) => c.modelVersion)),
  };
}
