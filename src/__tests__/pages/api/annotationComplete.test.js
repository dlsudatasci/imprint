import { describe, it, expect, vi, beforeEach } from "vitest";
import { ObjectId } from "mongodb";
import { createMockReq, createMockRes, createMockCollection, createMockDb, mockAuthSession, MOCK_USER_ID } from "@/test-utils/api-helpers";

vi.mock("@/util/mongodb", () => ({ connectToDatabase: vi.fn() }));
vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("@/pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));
vi.mock("@/util/telemetryLogger", () => ({ logTelemetryEvent: vi.fn() }));
vi.mock("@/util/retrainingNotice", () => ({ notifyRetrainingReady: vi.fn() }));

import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { notifyRetrainingReady } from "@/util/retrainingNotice";
import { logTelemetryEvent } from "@/util/telemetryLogger";
import handler from "@/pages/api/annotationComplete.js";

function setupMocks({ hasSession = true } = {}) {
  getServerSession.mockResolvedValue(
    hasSession ? mockAuthSession({ _id: MOCK_USER_ID }) : null
  );

  const annotationsCol = createMockCollection({
    countDocuments: vi.fn()
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(10),
    updateMany: vi.fn().mockResolvedValue({ modifiedCount: 5 }),
  });

  const sessionsCol = createMockCollection({
    updateOne: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
    findOne: vi.fn().mockResolvedValue({
      _id: new ObjectId("cccccccccccccccccccccccc"),
      userId: MOCK_USER_ID,
      completedAt: new Date(),
      imageIDs: [],
      completedImageIDs: [],
    }),
    countDocuments: vi.fn().mockResolvedValue(1),
  });

  const usersCol = createMockCollection();
  const imageCol = createMockCollection({
    find: vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([]),
    }),
  });

  const db = createMockDb({
    annotations: annotationsCol,
    sessions: sessionsCol,
    users: usersCol,
    Image: imageCol,
  });

  connectToDatabase.mockResolvedValue({ db });
  return { db, annotationsCol, sessionsCol, usersCol, imageCol };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/annotationComplete", () => {
  it("copies only annotators' answers onto reference images", async () => {
    const m = setupMocks();
    m.sessionsCol.findOne.mockResolvedValue({
      _id: new ObjectId("cccccccccccccccccccccccc"),
      userId: MOCK_USER_ID,
      completedAt: new Date(),
      imageIDs: ["ref-oid"],
      completedImageIDs: [7],
    });
    m.imageCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([{ _id: "ref-oid", imageID: 7 }]) });
    const ann = { imageID: 7, source: "annotator", sceneLevel: { surfaceEvenness: 3 }, selectedObjectsID: [{ id: "s1", obstructs: false }], newObjects: [] };
    m.annotationsCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([ann]) });
    m.imageCol.bulkWrite = vi.fn().mockResolvedValue({});

    const res = createMockRes();
    await handler(createMockReq({ body: { total: 10 } }), res);

    expect(res._status).toBe(200);
    expect(m.annotationsCol.find.mock.calls[0][0]).toEqual({ userId: MOCK_USER_ID, imageID: { $in: [7] }, source: "annotator" });
    const [op] = m.imageCol.bulkWrite.mock.calls[0][0];
    expect(op.updateOne.filter).toEqual({ imageID: 7, "referenceGroundTruth.userId": { $ne: MOCK_USER_ID } });
    expect(op.updateOne.update.$push.referenceGroundTruth).toMatchObject({ userId: MOCK_USER_ID, source: "annotator", selectedObjectsID: ann.selectedObjectsID });
  });

  // Guard: the outline on a flagged reference image stays in the annotations
  // collection and never enters the contributors' answer key
  it("leaves the sidewalk outline out of the referenceGroundTruth entry", async () => {
    const m = setupMocks();
    m.sessionsCol.findOne.mockResolvedValue({
      _id: new ObjectId("cccccccccccccccccccccccc"),
      userId: MOCK_USER_ID,
      completedAt: new Date(),
      imageIDs: ["ref-oid"],
      completedImageIDs: [7],
    });
    m.imageCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([{ _id: "ref-oid", imageID: 7, sidewalkAgreement: true }]) });
    const ann = { imageID: 7, source: "annotator", sceneLevel: null, selectedObjectsID: [], newObjects: [], sidewalkMask: { noSidewalk: false, polygons: [{ id: "w1", kind: "walk", points: [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 0, y: 9 }] }] } };
    m.annotationsCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([ann]) });
    m.imageCol.bulkWrite = vi.fn().mockResolvedValue({});

    await handler(createMockReq({ body: { total: 10 } }), createMockRes());

    const [op] = m.imageCol.bulkWrite.mock.calls[0][0];
    expect(op.updateOne.update.$push.referenceGroundTruth).not.toHaveProperty("sidewalkMask");
  });

  // Photo frame fix: reference answers carry the canvas marker so the
  // analysis corrects only the ones drawn on the old, offset canvas
  it("carries canvasVersion into the referenceGroundTruth entry only when the annotation has it", async () => {
    const pushed = async (extra) => {
      vi.clearAllMocks();
      const m = setupMocks();
      m.sessionsCol.findOne.mockResolvedValue({
        _id: new ObjectId("cccccccccccccccccccccccc"),
        userId: MOCK_USER_ID,
        completedAt: new Date(),
        imageIDs: ["ref-oid"],
        completedImageIDs: [7],
      });
      m.imageCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([{ _id: "ref-oid", imageID: 7 }]) });
      const ann = { imageID: 7, source: "annotator", sceneLevel: null, selectedObjectsID: [], newObjects: [], ...extra };
      m.annotationsCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([ann]) });
      m.imageCol.bulkWrite = vi.fn().mockResolvedValue({});
      await handler(createMockReq({ body: { total: 10 } }), createMockRes());
      return m.imageCol.bulkWrite.mock.calls[0][0][0].updateOne.update.$push.referenceGroundTruth;
    };
    expect((await pushed({ canvasVersion: 2 })).canvasVersion).toBe(2);
    expect(await pushed({})).not.toHaveProperty("canvasVersion");
    // The scale its scene answers are on, the same way
    const scene = { sidewalkWidth: "two_people", overallAccessibility: 5, surfaceEvenness: 3, surfaceType: "concrete", surfaceCondition: 3, roadBarrier: false };
    expect(await pushed({ sceneLevel: scene, sceneScale: 2 })).toMatchObject({ sceneLevel: scene, sceneScale: 2 });
    expect(await pushed({ sceneLevel: scene })).not.toHaveProperty("sceneScale");
    // Step 1 beside sceneLevel, null for a row without one (an annotator's)
    expect(await pushed({ sceneLevel: scene, hasSidewalk: false })).toMatchObject({ sceneLevel: scene, hasSidewalk: false });
    expect(await pushed({ sceneLevel: scene, hasSidewalk: true })).toMatchObject({ hasSidewalk: true });
    expect((await pushed({})).hasSidewalk).toBeNull();
  });

  it("writes nothing onto a reference image when a contributor finishes a session", async () => {
    const m = setupMocks();
    m.sessionsCol.findOne.mockResolvedValue({
      _id: new ObjectId("cccccccccccccccccccccccc"),
      userId: MOCK_USER_ID,
      completedAt: new Date(),
      imageIDs: ["ref-oid"],
      completedImageIDs: [7],
    });
    m.imageCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([{ _id: "ref-oid", imageID: 7 }]) });
    // The source filter excludes the contributor's row, so the query returns nothing.
    m.annotationsCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) });
    m.imageCol.bulkWrite = vi.fn().mockResolvedValue({});

    const res = createMockRes();
    await handler(createMockReq({ body: { total: 10 } }), res);

    expect(res._status).toBe(200);
    expect(m.annotationsCol.find.mock.calls[0][0].source).toBe("annotator");
    expect(m.imageCol.bulkWrite).not.toHaveBeenCalled();
  });

  it("returns 200 with previousTotal and newTotal", async () => {
    setupMocks();
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(200);
    expect(res._json).toHaveProperty("previousTotal", 5);
    expect(res._json).toHaveProperty("newTotal", 10);
  });

  it("returns 401 when not authenticated", async () => {
    setupMocks({ hasSession: false });
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(401);
  });

  it("returns 405 for non-POST methods", async () => {
    const req = createMockReq({ method: "GET" });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(405);
  });

  it("promotes the session's pending annotations to completed", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.findOne.mockResolvedValue({ _id: "s1", userId: MOCK_USER_ID, status: "active", imageIDs: ["a", "b"], completedImageIDs: [1, 2] });
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.annotationsCol.updateMany).toHaveBeenCalledWith(
      { userId: MOCK_USER_ID, status: "pending", imageID: { $in: [1, 2] } },
      { $set: { status: "completed" } }
    );
  });

  it("increments annotationCount on session images", async () => {
    const mocks = setupMocks();
    const sessionImageIDs = ["img-id-1", "img-id-2", "img-id-3"];
    mocks.sessionsCol.findOne.mockResolvedValue({
      userId: MOCK_USER_ID,
      completedAt: new Date(),
      imageIDs: sessionImageIDs,
      completedImageIDs: [1, 2, 3],
    });
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.imageCol.updateMany).toHaveBeenCalledWith(
      { _id: { $in: sessionImageIDs } },
      { $inc: { annotationCount: 1 } }
    );
  });

  it("skips annotationCount increment when session has no images", async () => {
    const mocks = setupMocks();
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.imageCol.updateMany).not.toHaveBeenCalledWith(
      expect.anything(),
      { $inc: { annotationCount: 1 } }
    );
  });

  it("marks session as completed", async () => {
    const mocks = setupMocks();
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.sessionsCol.updateOne).toHaveBeenCalledWith(
      { _id: new ObjectId("cccccccccccccccccccccccc"), status: "active" },
      expect.objectContaining({ $set: expect.objectContaining({ status: "completed" }) })
    );
  });

  it("includes sessionNumber in response", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.countDocuments.mockResolvedValue(3);
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._json).toHaveProperty("sessionNumber", 3);
  });

  it("includes shouldShowNasaTlx true for session 1", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.countDocuments.mockResolvedValue(1);
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._json).toHaveProperty("shouldShowNasaTlx", true);
  });

  it("includes shouldShowNasaTlx false for session 2", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.countDocuments.mockResolvedValue(2);
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._json).toHaveProperty("shouldShowNasaTlx", false);
  });

  it("includes sessionId from completed session", async () => {
    setupMocks();
    const req = createMockReq({ body: { total: 10 } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._json).toHaveProperty("sessionId", "cccccccccccccccccccccccc");
  });

  // Annotators are not prompted for the NASA-TLX
  describe("NASA-TLX prompt by role", () => {
    it("does not prompt an annotator after session 1, and still reports the session number", async () => {
      const mocks = setupMocks();
      mocks.sessionsCol.countDocuments.mockResolvedValue(1);
      mocks.usersCol.findOne.mockResolvedValue({ role: "annotator" });
      const res = createMockRes();

      await handler(createMockReq({ body: { total: 10 } }), res);

      expect(res._status).toBe(200);
      expect(res._json.shouldShowNasaTlx).toBe(false);
      expect(res._json.sessionNumber).toBe(1);
      expect(res._json.sessionId).toBe("cccccccccccccccccccccccc");
      expect(mocks.usersCol.findOne).toHaveBeenCalledWith(
        { _id: new ObjectId(MOCK_USER_ID) },
        { projection: { role: 1 } }
      );
    });

    it("still prompts a contributor after session 1 and not after session 2", async () => {
      const first = setupMocks();
      first.sessionsCol.countDocuments.mockResolvedValue(1);
      first.usersCol.findOne.mockResolvedValue({ role: "user", emailVerifiedAt: new Date("2026-10-01T00:00:00Z") });
      const res1 = createMockRes();
      await handler(createMockReq({ body: { total: 10 } }), res1);
      expect(res1._json.shouldShowNasaTlx).toBe(true);

      const second = setupMocks();
      second.sessionsCol.countDocuments.mockResolvedValue(2);
      second.usersCol.findOne.mockResolvedValue({ role: "user", emailVerifiedAt: new Date("2026-10-01T00:00:00Z") });
      const res2 = createMockRes();
      await handler(createMockReq({ body: { total: 10 } }), res2);
      expect(res2._json.shouldShowNasaTlx).toBe(false);
    });

    it("keeps the committed session and skips the prompt when the role lookup throws", async () => {
      const mocks = setupMocks();
      mocks.sessionsCol.countDocuments.mockResolvedValue(1);
      // The email check before the commit reads a confirmed contributor, then
      // the role lookup after the commit throws
      mocks.usersCol.findOne
        .mockResolvedValueOnce({ role: "user", emailVerifiedAt: new Date("2026-10-01T00:00:00Z") })
        .mockRejectedValueOnce(new Error("db down"));
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const res = createMockRes();

      await handler(createMockReq({ body: { total: 10 } }), res);
      errorSpy.mockRestore();

      expect(res._status).toBe(200);
      expect(res._json.shouldShowNasaTlx).toBe(false);
      expect(res._json.sessionNumber).toBe(1);
      expect(mocks.sessionsCol.updateOne).toHaveBeenCalledWith(
        { _id: new ObjectId("cccccccccccccccccccccccc"), status: "active" },
        expect.objectContaining({ $set: expect.objectContaining({ status: "completed" }) })
      );
      expect(mocks.usersCol.updateOne).toHaveBeenCalled();
    });
  });
});

// Email verification before annotation
describe("POST /api/annotationComplete email verification", () => {
  it("refuses a contributor whose address is not confirmed, before anything is changed", async () => {
    const mocks = setupMocks();
    mocks.usersCol.findOne.mockResolvedValue({ role: "user", emailVerifiedAt: null });
    const res = createMockRes();
    await handler(createMockReq({ body: { total: 10 } }), res);
    expect(res._status).toBe(403);
    expect(res._json.code).toBe("EMAIL_NOT_VERIFIED");
    expect(mocks.sessionsCol.updateOne).not.toHaveBeenCalled();
    expect(mocks.annotationsCol.updateMany).not.toHaveBeenCalled();
    expect(mocks.usersCol.updateOne).not.toHaveBeenCalled();
  });

  it("never refuses an annotator, confirmed or not", async () => {
    const mocks = setupMocks();
    mocks.usersCol.findOne.mockResolvedValue({ role: "annotator", emailVerifiedAt: null });
    const res = createMockRes();
    await handler(createMockReq({ body: { total: 10 } }), res);
    expect(res._status).toBe(200);
  });

  it("checks before the commit, and a failed check changes nothing", async () => {
    const mocks = setupMocks();
    mocks.usersCol.findOne.mockRejectedValue(new Error("db down"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = createMockRes();
    await handler(createMockReq({ body: { total: 10 } }), res);
    errorSpy.mockRestore();
    expect(res._status).toBe(500);
    expect(mocks.sessionsCol.updateOne).not.toHaveBeenCalled();
    expect(mocks.annotationsCol.updateMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/annotationComplete, the retraining-ready email", () => {
  async function finish() {
    const res = createMockRes();
    await handler(createMockReq({ body: { total: 10 } }), res);
    return res;
  }

  it("a contributor's session end checks the notice, after the answers are promoted", async () => {
    const m = setupMocks();
    m.usersCol.findOne.mockResolvedValue({ role: "user", emailVerifiedAt: new Date("2026-10-01T00:00:00Z") });
    notifyRetrainingReady.mockImplementation(async () => {
      // Everything is saved before the check runs
      expect(m.annotationsCol.updateMany).toHaveBeenCalledWith(
        { userId: MOCK_USER_ID, status: "pending" }, { $set: { status: "completed" } }
      );
      expect(m.sessionsCol.updateOne).toHaveBeenCalled();
      expect(m.usersCol.updateOne).toHaveBeenCalled();
      return { sent: true, target: 2000 };
    });

    const res = await finish();
    expect(res._status).toBe(200);
    expect(notifyRetrainingReady).toHaveBeenCalledTimes(1);
    expect(notifyRetrainingReady).toHaveBeenCalledWith(m.db);
  });

  it("an annotator's session end does not", async () => {
    const m = setupMocks();
    m.usersCol.findOne.mockResolvedValue({ role: "annotator" });
    const res = await finish();
    expect(res._status).toBe(200);
    expect(notifyRetrainingReady).not.toHaveBeenCalled();
  });

  it("a notice that throws leaves the status and body as they are", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    setupMocks();
    notifyRetrainingReady.mockResolvedValue({ sent: false, reason: "not-ready" });
    const normal = await finish();

    setupMocks();
    notifyRetrainingReady.mockRejectedValue(new Error("mail server down"));
    const failing = await finish();

    expect(notifyRetrainingReady).toHaveBeenCalledTimes(2);
    expect(failing._status).toBe(200);
    expect(failing._status).toBe(normal._status);
    expect(failing._json).toEqual(normal._json);
    expect(console.error).toHaveBeenCalledWith("Retraining notice check failed:", expect.any(Error));
    console.error.mockRestore();
  });
});

describe("POST /api/annotationComplete, only a finished session", () => {
  const session = (extra) => ({ _id: new ObjectId("cccccccccccccccccccccccc"), userId: MOCK_USER_ID, status: "active", imageIDs: ["a", "b", "c"], completedImageIDs: [1, 2, 3], ...extra });
  const finish = async (mocks) => {
    const res = createMockRes();
    await handler(createMockReq({ body: { total: 3 } }), res);
    return { res, ...mocks };
  };

  it("refuses a session with photos not sent yet, and changes nothing", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.findOne.mockResolvedValue(session({ completedImageIDs: [1, 2] }));
    const { res } = await finish(mocks);
    expect(res._status).toBe(409);
    expect(res._json.code).toBe("SESSION_NOT_FINISHED");
    expect(mocks.sessionsCol.updateOne).not.toHaveBeenCalled();
    expect(mocks.annotationsCol.updateMany).not.toHaveBeenCalled();
    expect(mocks.imageCol.updateMany).not.toHaveBeenCalled();
    expect(mocks.usersCol.updateOne).not.toHaveBeenCalled();
    expect(logTelemetryEvent).not.toHaveBeenCalled();
  });

  it("answers a second finish of the same session without counting it again", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.findOne.mockResolvedValue(null);
    mocks.annotationsCol.countDocuments.mockReset().mockResolvedValue(10);
    const { res } = await finish(mocks);
    expect(res._status).toBe(200);
    expect(res._json).toMatchObject({ previousTotal: 10, newTotal: 10, shouldShowNasaTlx: false, sessionId: null });
    expect(mocks.usersCol.updateOne).not.toHaveBeenCalled();
    expect(mocks.imageCol.updateMany).not.toHaveBeenCalled();
    expect(logTelemetryEvent).not.toHaveBeenCalled();
  });

  it("counts once when two finishes arrive together and the other one closed the session", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.findOne.mockResolvedValue(session());
    mocks.sessionsCol.updateOne.mockResolvedValue({ modifiedCount: 0 });
    const { res } = await finish(mocks);
    expect(res._status).toBe(200);
    expect(res._json.sessionId).toBeNull();
    expect(mocks.imageCol.updateMany).not.toHaveBeenCalled();
    expect(logTelemetryEvent).not.toHaveBeenCalled();
  });

  it("saves the recounted total, so a retried finish cannot leave it wrong", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.findOne.mockResolvedValue(session());
    await finish(mocks);
    expect(mocks.usersCol.updateOne.mock.calls[0][1].$set).toEqual({ totalAnnotations: 10 });
  });

  it("completes the answers before it closes the session, so a stop in between can be retried", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.findOne.mockResolvedValue(session());
    await finish(mocks);
    const closedAt = mocks.sessionsCol.updateOne.mock.invocationCallOrder[0];
    const [before, after] = mocks.annotationsCol.updateMany.mock.invocationCallOrder;
    expect(before).toBeLessThan(closedAt);
    // And once more after, for a photo sent again as it closed
    expect(after).toBeGreaterThan(closedAt);
  });

  it("logs the number of photos the server has, not the one in the request", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.findOne.mockResolvedValue(session());
    const res = createMockRes();
    await handler(createMockReq({ body: { total: { $gt: 0 } } }), res);
    expect(res._status).toBe(200);
    expect(logTelemetryEvent).toHaveBeenCalledWith(expect.objectContaining({ event: "SESSION_END", imagesCompleted: 3 }));
  });
});
