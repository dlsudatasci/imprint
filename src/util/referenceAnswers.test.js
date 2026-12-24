import { describe, it, expect, vi } from "vitest";
import { createMockCollection, createMockDb } from "@/test-utils/api-helpers";
import { SCENE_SCALE } from "@/util/validators/sceneScale.mjs";
import { saveReferenceAnswers } from "./referenceAnswers";

const list = (rows) => vi.fn(() => ({ toArray: async () => rows }));

function setup({ images, annotations }) {
  const Image = createMockCollection({ find: list(images), bulkWrite: vi.fn() });
  const rows = createMockCollection({ find: list(annotations) });
  return { Image, rows, db: createMockDb({ Image, annotations: rows }) };
}

const submittedAt = new Date("2030-01-01T00:00:00Z");
const answer = (imageID, extra = {}) => ({
  imageID,
  source: "annotator",
  sceneLevel: { overallAccessibility: 3 },
  selectedObjectsID: [{ id: "a" }],
  newObjects: [],
  sidewalkMask: { polygons: [] },
  ...extra,
});

describe("saveReferenceAnswers", () => {
  it("adds each annotator answer to its image, without the sidewalk outline", async () => {
    const { db, Image, rows } = setup({ images: [{ imageID: 1 }], annotations: [answer(1, { sceneScale: SCENE_SCALE, canvasVersion: 2 })] });
    await saveReferenceAnswers(db, { userId: "u", sessionImageIDs: ["x"], submittedAt });

    expect(rows.find).toHaveBeenCalledWith({ userId: "u", imageID: { $in: [1] }, source: "annotator" });
    const [{ updateOne }] = Image.bulkWrite.mock.calls[0][0];
    // Once per annotator, so a session's end can be tried again
    expect(updateOne.filter).toEqual({ imageID: 1, "referenceGroundTruth.userId": { $ne: "u" } });
    expect(updateOne.update.$push.referenceGroundTruth).toEqual({
      userId: "u",
      source: "annotator",
      sceneLevel: { overallAccessibility: 3 },
      hasSidewalk: null,
      sceneScale: SCENE_SCALE,
      selectedObjectsID: [{ id: "a" }],
      newObjects: [],
      canvasVersion: 2,
      submittedAt,
    });
  });

  it("copies only the photos that were sent when the session stopped early", async () => {
    const { db, rows } = setup({ images: [{ imageID: 1 }, { imageID: 2 }], annotations: [answer(2)] });
    await saveReferenceAnswers(db, { userId: "u", sessionImageIDs: ["x", "y"], sentImageIDs: [2, 3] });
    expect(rows.find).toHaveBeenCalledWith({ userId: "u", imageID: { $in: [2] }, status: "completed", source: "annotator" });
  });

  it("writes nothing with no reference images or no annotator answers", async () => {
    const none = setup({ images: [], annotations: [] });
    await saveReferenceAnswers(none.db, { userId: "u", sessionImageIDs: ["x"] });
    expect(none.rows.find).not.toHaveBeenCalled();
    const unanswered = setup({ images: [{ imageID: 1 }], annotations: [] });
    await saveReferenceAnswers(unanswered.db, { userId: "u", sessionImageIDs: ["x"] });
    expect(unanswered.Image.bulkWrite).not.toHaveBeenCalled();
  });
});
