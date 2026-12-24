import { SCENE_SCALE } from "@/util/validators/sceneScale.mjs";

/**
 * Copies an annotator's answers on reference images onto the Image records
 * (referenceGroundTruth), which contributors are scored against. Called when a session
 * ends, before it is closed. The sidewalk outline is not copied, since contributors are never scored on it.
 *
 * @param {import("mongodb").Db} db
 * @param {{ userId: string, sessionImageIDs: unknown[], sentImageIDs?: unknown[], submittedAt?: Date }} options
 *   `sentImageIDs` is given for a session stopped early, and only those photos
 *   are copied.
 */
export async function saveReferenceAnswers(db, { userId, sessionImageIDs, sentImageIDs, submittedAt = new Date() }) {
  const images = await db
    .collection("Image")
    .find({ _id: { $in: sessionImageIDs }, isReference: true }, { projection: { _id: 1, imageID: 1 } })
    .toArray();
  const imageIDs = images.map((image) => image.imageID).filter((id) => !sentImageIDs || sentImageIDs.includes(id));
  if (imageIDs.length === 0) return;

  const annotations = await db
    .collection("annotations")
    .find({
      userId,
      imageID: { $in: imageIDs },
      ...(sentImageIDs ? { status: "completed" } : {}),
      source: "annotator",
    })
    .toArray();
  if (annotations.length === 0) return;

  await db.collection("Image").bulkWrite(
    annotations.map((ann) => ({
      updateOne: {
        // Once per annotator, so a session's end can be tried again
        filter: { imageID: ann.imageID, "referenceGroundTruth.userId": { $ne: userId } },
        update: {
          $push: {
            referenceGroundTruth: {
              userId,
              source: ann.source,
              sceneLevel: ann.sceneLevel,
              // Contributors' Step 1, null for an annotator's row
              hasSidewalk: ann.hasSidewalk ?? null,
              // The scale the answers are on (validators/sceneScale.mjs)
              ...(ann.sceneScale === SCENE_SCALE ? { sceneScale: SCENE_SCALE } : {}),
              selectedObjectsID: ann.selectedObjectsID,
              newObjects: ann.newObjects,
              // Made on the fixed canvas
              ...(ann.canvasVersion === 2 ? { canvasVersion: 2 } : {}),
              submittedAt,
            },
          },
        },
      },
    }))
  );
}
