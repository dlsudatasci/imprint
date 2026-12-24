/**
 * Marks a session's sent photos as finished. Called before the session is closed, so a
 * stop in between can be tried again, and once more after, for a photo sent meanwhile.
 *
 * @param {import("mongodb").Db} db
 * @param {{ userId: string, imageIDs: unknown[] }} options
 */
export async function finishAnswers(db, { userId, imageIDs }) {
  if (imageIDs.length === 0) return;
  await db.collection("annotations").updateMany(
    { userId, status: "pending", imageID: { $in: imageIDs } },
    { $set: { status: "completed" } }
  );
}

/**
 * How many photos a person has finished in all. The session's sent photos count even if
 * one is being saved again at this moment and is briefly pending.
 *
 * @param {import("mongodb").Db} db
 * @param {{ userId: string, imageIDs: unknown[] }} options
 */
export async function countFinished(db, { userId, imageIDs }) {
  return db.collection("annotations").countDocuments({
    userId,
    $or: [{ status: "completed" }, { imageID: { $in: imageIDs } }],
  });
}
