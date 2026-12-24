import { describe, it, expect, vi, beforeEach } from "vitest";
import { createMockReq, createMockRes, createMockCollection, createMockDb, mockAuthSession, MOCK_USER_ID } from "@/test-utils/api-helpers";

vi.mock("@/util/mongodb", () => ({ connectToDatabase: vi.fn() }));
vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("@/pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));
vi.mock("@/util/telemetryLogger", () => ({ logTelemetryEvent: vi.fn() }));
vi.mock("@/util/retrainingNotice", () => ({ notifyRetrainingReady: vi.fn() }));

import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { notifyRetrainingReady } from "@/util/retrainingNotice";
import handler from "@/pages/api/annotationAbandon.js";

function setupMocks({ hasSession = true, activeSession = undefined } = {}) {
  getServerSession.mockResolvedValue(
    hasSession ? mockAuthSession({ _id: MOCK_USER_ID }) : null
  );

  const defaultActiveSession = {
    _id: "session-1",
    userId: MOCK_USER_ID,
    status: "active",
    imageIDs: [],
    completedImageIDs: [42, 43],
  };

  const sessionsCol = createMockCollection({
    findOne: vi.fn().mockResolvedValue(
      activeSession === undefined ? defaultActiveSession : activeSession
    ),
    // The session as it was closed
    findOneAndUpdate: vi.fn().mockResolvedValue(
      activeSession === undefined ? defaultActiveSession : activeSession
    ),
  });

  const annotationsCol = createMockCollection({
    updateMany: vi.fn().mockResolvedValue({ modifiedCount: 2 }),
    deleteMany: vi.fn().mockResolvedValue({ deletedCount: 1 }),
  });

  const usersCol = createMockCollection();
  const imageCol = createMockCollection({
    find: vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([{ imageID: 42 }, { imageID: 43 }, { imageID: 44 }]),
    }),
  });

  const db = createMockDb({
    sessions: sessionsCol,
    annotations: annotationsCol,
    users: usersCol,
    Image: imageCol,
  });

  connectToDatabase.mockResolvedValue({ db });
  return { db, sessionsCol, annotationsCol, usersCol, imageCol };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/annotationAbandon", () => {
  it("copies only annotators' answers onto reference images they finished", async () => {
    const m = setupMocks({
      activeSession: { _id: "session-1", userId: MOCK_USER_ID, status: "active", imageIDs: ["ref-oid"], completedImageIDs: [42] },
    });
    m.imageCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([{ _id: "ref-oid", imageID: 42 }]) });
    const ann = { imageID: 42, source: "annotator", sceneLevel: {}, selectedObjectsID: [], newObjects: [{ id: "n1", obstructs: true, severity: 2 }] };
    m.annotationsCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([ann]) });
    m.imageCol.bulkWrite = vi.fn().mockResolvedValue({});

    const res = createMockRes();
    await handler(createMockReq({ body: {} }), res);

    expect(res._status).toBe(200);
    const filter = m.annotationsCol.find.mock.calls[0][0];
    expect(filter).toEqual({ userId: MOCK_USER_ID, imageID: { $in: [42] }, status: "completed", source: "annotator" });
    const [op] = m.imageCol.bulkWrite.mock.calls[0][0];
    expect(op.updateOne.update.$push.referenceGroundTruth).toMatchObject({ source: "annotator", newObjects: ann.newObjects });
  });

  // Guard: the outline on a flagged reference image stays in the annotations
  // collection and never enters the contributors' answer key
  it("leaves the sidewalk outline out of the referenceGroundTruth entry", async () => {
    const m = setupMocks({
      activeSession: { _id: "session-1", userId: MOCK_USER_ID, status: "active", imageIDs: ["ref-oid"], completedImageIDs: [42] },
    });
    m.imageCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([{ _id: "ref-oid", imageID: 42, sidewalkAgreement: true }]) });
    const ann = { imageID: 42, source: "annotator", sceneLevel: null, selectedObjectsID: [], newObjects: [], sidewalkMask: { noSidewalk: false, polygons: [{ id: "w1", kind: "walk", points: [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 0, y: 9 }] }] } };
    m.annotationsCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([ann]) });
    m.imageCol.bulkWrite = vi.fn().mockResolvedValue({});

    await handler(createMockReq({ body: {} }), createMockRes());

    const [op] = m.imageCol.bulkWrite.mock.calls[0][0];
    expect(op.updateOne.update.$push.referenceGroundTruth).not.toHaveProperty("sidewalkMask");
  });

  // Photo frame fix: same marker as annotationComplete
  it("carries canvasVersion into the referenceGroundTruth entry only when the annotation has it", async () => {
    const pushed = async (extra) => {
      vi.clearAllMocks();
      const m = setupMocks({
        activeSession: { _id: "session-1", userId: MOCK_USER_ID, status: "active", imageIDs: ["ref-oid"], completedImageIDs: [42] },
      });
      m.imageCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([{ _id: "ref-oid", imageID: 42 }]) });
      const ann = { imageID: 42, source: "annotator", sceneLevel: null, selectedObjectsID: [], newObjects: [], ...extra };
      m.annotationsCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([ann]) });
      m.imageCol.bulkWrite = vi.fn().mockResolvedValue({});
      await handler(createMockReq({ body: {} }), createMockRes());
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

  it("returns 200 when abandoning a session with completed images", async () => {
    setupMocks();
    const req = createMockReq({ body: {} });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(200);
    expect(res._json.message).toContain("abandoned");
  });

  it("returns 401 when not authenticated", async () => {
    setupMocks({ hasSession: false });
    const req = createMockReq({ body: {} });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(401);
  });

  it("returns 404 when no active session exists", async () => {
    setupMocks({ activeSession: null });
    const req = createMockReq({ body: {} });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(404);
  });

  it("returns 405 for non-POST methods", async () => {
    const req = createMockReq({ method: "GET" });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(405);
  });

  it("marks session as abandoned", async () => {
    const mocks = setupMocks();
    const req = createMockReq({ body: {} });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.sessionsCol.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: "session-1", status: "active" },
      { $set: { status: "abandoned", abandonedAt: expect.any(Date) } },
      { returnDocument: "after" }
    );
  });

  it("promotes completed images to completed status", async () => {
    const mocks = setupMocks();
    const req = createMockReq({ body: {} });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.annotationsCol.updateMany).toHaveBeenCalledWith(
      { userId: MOCK_USER_ID, status: "pending", imageID: { $in: [42, 43] } },
      { $set: { status: "completed" } }
    );
  });

  it("deletes only this session's remaining pending annotations", async () => {
    const mocks = setupMocks();
    const req = createMockReq({ body: {} });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.annotationsCol.deleteMany).toHaveBeenCalledWith({
      userId: MOCK_USER_ID,
      status: "pending",
      // Never one that was sent, which may be on its way again
      imageID: { $in: [42, 43, 44], $nin: [42, 43] },
    });
  });

  it("increments annotationCount on completed images", async () => {
    const mocks = setupMocks();
    const req = createMockReq({ body: {} });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.imageCol.updateMany).toHaveBeenCalledWith(
      { imageID: { $in: [42, 43] } },
      { $inc: { annotationCount: 1 } }
    );
  });

  it("does not increment annotationCount when no images were completed", async () => {
    const mocks = setupMocks({
      activeSession: {
        _id: "session-1",
        userId: MOCK_USER_ID,
        status: "active",
        imageIDs: [],
        completedImageIDs: [],
      },
    });
    const req = createMockReq({ body: {} });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.imageCol.updateMany).not.toHaveBeenCalled();
  });

  it("saves the recounted total", async () => {
    const mocks = setupMocks();
    mocks.annotationsCol.countDocuments.mockResolvedValue(12);
    const req = createMockReq({ body: {} });
    const res = createMockRes();

    await handler(req, res);

    expect(mocks.usersCol.updateOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ $set: { totalAnnotations: 12 } })
    );
    // A sent photo that is being saved again right now is still counted
    expect(mocks.annotationsCol.countDocuments).toHaveBeenCalledWith({
      userId: MOCK_USER_ID,
      $or: [{ status: "completed" }, { imageID: { $in: [42, 43] } }],
    });
  });

  it("saves the answers before it closes the session, so a stop in between can be tried again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const m = setupMocks();
    m.annotationsCol.updateMany.mockRejectedValueOnce(new Error("connection lost"));
    const first = createMockRes();
    await handler(createMockReq({ body: {} }), first);
    expect(first._status).toBe(500);
    expect(m.sessionsCol.findOneAndUpdate).not.toHaveBeenCalled();
    expect(m.annotationsCol.deleteMany).not.toHaveBeenCalled();

    const second = createMockRes();
    await handler(createMockReq({ body: {} }), second);
    expect(second._status).toBe(200);
    const closedAt = m.sessionsCol.findOneAndUpdate.mock.invocationCallOrder[0];
    // The failed try, then before and after the close
    const [, before, after] = m.annotationsCol.updateMany.mock.invocationCallOrder;
    expect(before).toBeLessThan(closedAt);
    expect(after).toBeGreaterThan(closedAt);
    // Nothing is deleted while a photo can still be sent
    expect(m.annotationsCol.deleteMany.mock.invocationCallOrder[0]).toBeGreaterThan(after);
    console.error.mockRestore();
  });

  it("finishes a photo sent after the session was read", async () => {
    const m = setupMocks();
    m.sessionsCol.findOneAndUpdate.mockResolvedValue({ _id: "session-1", completedImageIDs: [42, 43, 44] });
    await handler(createMockReq({ body: {} }), createMockRes());
    expect(m.annotationsCol.updateMany).toHaveBeenLastCalledWith(
      { userId: MOCK_USER_ID, status: "pending", imageID: { $in: [42, 43, 44] } },
      { $set: { status: "completed" } }
    );
    expect(m.imageCol.updateMany).toHaveBeenCalledWith({ imageID: { $in: [42, 43, 44] } }, { $inc: { annotationCount: 1 } });
  });

  it("can be tried again when saving a reference photo's answers fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const m = setupMocks({ activeSession: { _id: "session-1", userId: MOCK_USER_ID, status: "active", imageIDs: ["ref-oid"], completedImageIDs: [42] } });
    m.annotationsCol.find.mockReturnValue({ toArray: vi.fn().mockResolvedValue([{ imageID: 42, source: "annotator" }]) });
    m.imageCol.bulkWrite.mockRejectedValueOnce(new Error("connection lost"));
    const res = createMockRes();
    await handler(createMockReq({ body: {} }), res);
    expect(res._status).toBe(500);
    expect(m.sessionsCol.findOneAndUpdate).not.toHaveBeenCalled();
    console.error.mockRestore();
  });
});

describe("POST /api/annotationAbandon, the retraining-ready email", () => {
  async function abandon() {
    const res = createMockRes();
    await handler(createMockReq(), res);
    return res;
  }

  it("a contributor's session end with sent photos checks the notice, after they are completed", async () => {
    const m = setupMocks();
    m.usersCol.findOne.mockResolvedValue({ role: "user" });
    notifyRetrainingReady.mockImplementation(async () => {
      // Everything is saved before the check runs
      expect(m.annotationsCol.updateMany).toHaveBeenCalledWith(
        { userId: MOCK_USER_ID, status: "pending", imageID: { $in: [42, 43] } }, { $set: { status: "completed" } }
      );
      expect(m.annotationsCol.deleteMany).toHaveBeenCalled();
      return { sent: true, target: 2000 };
    });

    const res = await abandon();
    expect(res._status).toBe(200);
    expect(notifyRetrainingReady).toHaveBeenCalledTimes(1);
    expect(notifyRetrainingReady).toHaveBeenCalledWith(m.db);
    // The role is read from the database, not the session
    expect(m.usersCol.findOne).toHaveBeenCalledWith(expect.anything(), { projection: { role: 1 } });
  });

  it("an annotator's session end does not", async () => {
    const m = setupMocks();
    m.usersCol.findOne.mockResolvedValue({ role: "annotator" });
    const res = await abandon();
    expect(res._status).toBe(200);
    expect(notifyRetrainingReady).not.toHaveBeenCalled();
  });

  it("a session stopped with no photo sent does not, nothing became completed", async () => {
    setupMocks({ activeSession: { _id: "session-1", userId: MOCK_USER_ID, status: "active", imageIDs: [], completedImageIDs: [] } });
    const res = await abandon();
    expect(res._status).toBe(200);
    expect(notifyRetrainingReady).not.toHaveBeenCalled();
  });

  it("a notice or role lookup that throws leaves the status and body as they are", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    setupMocks();
    notifyRetrainingReady.mockResolvedValue({ sent: false, reason: "not-ready" });
    const normal = await abandon();

    setupMocks();
    notifyRetrainingReady.mockRejectedValue(new Error("mail server down"));
    const failingNotice = await abandon();

    const m3 = setupMocks();
    m3.usersCol.findOne.mockRejectedValue(new Error("users unreachable"));
    const failingRole = await abandon();

    expect(normal._status).toBe(200);
    for (const res of [failingNotice, failingRole]) {
      expect(res._status).toBe(normal._status);
      expect(res._json).toEqual(normal._json);
    }
    expect(console.error).toHaveBeenCalledTimes(2);
    console.error.mockRestore();
  });
});

describe("POST /api/annotationAbandon, two requests at once", () => {
  it("counts once: the request that did not close the session counts nothing", async () => {
    const m = setupMocks();
    m.sessionsCol.findOneAndUpdate.mockResolvedValue(null);
    const res = createMockRes();
    await handler(createMockReq({ body: {} }), res);
    expect(res._status).toBe(404);
    expect(m.imageCol.updateMany).not.toHaveBeenCalled();
    expect(m.usersCol.updateOne).not.toHaveBeenCalled();
  });
});
