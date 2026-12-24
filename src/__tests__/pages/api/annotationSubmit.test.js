import { describe, it, expect, vi, beforeEach } from "vitest";
import { createMockReq, createMockRes, createMockCollection, createMockDb, mockAuthSession, MOCK_USER_ID } from "@/test-utils/api-helpers";

vi.mock("@/util/mongodb", () => ({ connectToDatabase: vi.fn() }));
vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("@/pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));
vi.mock("@/util/telemetryLogger", () => ({ logTelemetryEvent: vi.fn() }));

import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { logTelemetryEvent } from "@/util/telemetryLogger";
import handler from "@/pages/api/annotationSubmit.js";

const rect = (x, y, width, height) => ({ type: "RECT", x, y, width, height });

// The suggestion on a contributor's image record. A contributor's suggestions
// are matched to it by id, as annotators' are.
const CONTRIBUTOR_SUGGESTIONS = [
  { id: "c1", comment: "tree", confidence: 0.91, mark: rect(100, 100, 80, 200) },
];

// Every box the tool sends has a label and a position
const BOX = { comment: "tree", mark: rect(10, 20, 30, 40) };

// A contributor's image with a sidewalk: Step 1 and the six Step 3 answers
const validBody = {
  imageID: 42,
  hasSidewalk: true,
  sceneLevel: {
    sidewalkWidth: "two_people",
    overallAccessibility: 3,
    surfaceEvenness: 2,
    surfaceType: "tiles",
    surfaceCondition: 2,
    roadBarrier: true,
  },
  selectedObjectsID: [{ ...BOX, id: "c1", onSidewalk: true, obstructs: true, severity: 3 }],
  newObjects: [{ ...BOX, onSidewalk: true, obstructs: false }],
  currentAnnotationCount: 1,
};

// A 1280 by 960 image with two visible pre-annotations
const ANNOTATOR_IMAGE = {
  city: "makati",
  width: 1280,
  height: 960,
  annotationList: [
    { id: "p1", comment: "tree", mark: rect(100, 100, 80, 200) },
    { id: "p2", comment: "car", mark: rect(400, 300, 200, 120) },
  ],
};

// An annotator's submission after Objects and Obstructions: one suggestion
// kept and answered No, one marked not an object, one drawn box answered Yes
function annotatorBody() {
  return {
    imageID: 42,
    selectedObjectsID: [
      { id: "p1", editable: false, selected: true, isRejected: false, comment: "tree", obstructs: false, severity: null, mark: rect(100, 100, 80, 200) },
      { id: "p2", editable: false, selected: false, isRejected: true, comment: "not_an_object", obstructs: null, severity: null, mark: rect(400, 300, 200, 120) },
    ],
    newObjects: [
      { id: "d1", editable: true, selected: false, comment: "bollard", obstructs: true, severity: null, mark: rect(700, 600, 30, 90) },
    ],
    currentAnnotationCount: 1,
  };
}

function setupMocks({ hasSession = true, userRole = "user" } = {}) {
  getServerSession.mockResolvedValue(
    hasSession ? mockAuthSession({ _id: MOCK_USER_ID }) : null
  );

  const usersCol = createMockCollection({
    // Confirmed address, so the email gate stays open
    findOne: vi.fn().mockResolvedValue({ role: userRole, emailVerifiedAt: new Date("2026-10-01T00:00:00Z") }),
  });
  const sessionsCol = createMockCollection({
    findOne: vi.fn().mockResolvedValue({ _id: "session-1", userId: MOCK_USER_ID, status: "active", imageIDs: [] }),
    findOneAndUpdate: vi.fn().mockResolvedValue({ _id: "session-1", imageIDs: [] }),
    updateOne: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
  });
  const imageCol = createMockCollection({
    findOne: vi.fn().mockResolvedValue({ city: "makati", annotationList: CONTRIBUTOR_SUGGESTIONS }),
  });
  const annotationsCol = createMockCollection({
    countDocuments: vi.fn().mockResolvedValue(5),
  });

  const db = createMockDb({
    users: usersCol,
    sessions: sessionsCol,
    Image: imageCol,
    annotations: annotationsCol,
  });

  connectToDatabase.mockResolvedValue({ db });
  return { db, usersCol, sessionsCol, imageCol, annotationsCol };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/annotationSubmit", () => {
  it("returns 200 for a valid submission", async () => {
    setupMocks();
    const req = createMockReq({ body: validBody });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(200);
    expect(res._json.message).toContain("successfully");
  });

  it("returns 401 when not authenticated", async () => {
    setupMocks({ hasSession: false });
    const req = createMockReq({ body: validBody });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(401);
  });

  it("returns 400 when imageID is missing", async () => {
    setupMocks();
    const req = createMockReq({ body: { ...validBody, imageID: undefined } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(400);
  });

  it("returns 422 when sceneLevel is missing", async () => {
    setupMocks();
    const req = createMockReq({ body: { ...validBody, sceneLevel: null } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(422);
  });

  it("returns 422 for invalid sidewalkWidth", async () => {
    setupMocks();
    const req = createMockReq({
      body: { ...validBody, sceneLevel: { ...validBody.sceneLevel, sidewalkWidth: "maybe" } },
    });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(422);
  });

  it("returns 422 when box missing obstructs", async () => {
    setupMocks();
    const req = createMockReq({
      body: { ...validBody, selectedObjectsID: [{ severity: 3 }] },
    });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(422);
  });

  it("returns 409 when no active session exists", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.findOne.mockResolvedValue(null);
    const req = createMockReq({ body: validBody });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(409);
    // So the tool can tell the session changed
    expect(res._json.code).toBe("NO_ACTIVE_SESSION");
  });

  it("returns 403 when image is not in session", async () => {
    const mocks = setupMocks();
    mocks.imageCol.findOne.mockResolvedValue(null);
    const req = createMockReq({ body: validBody });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(403);
    expect(res._json.code).toBe("IMAGE_NOT_IN_SESSION");
  });

  it("returns 405 for non-POST methods", async () => {
    const req = createMockReq({ method: "GET" });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(405);
  });

  it("tags contributor source correctly", async () => {
    const mocks = setupMocks({ userRole: "user" });
    const req = createMockReq({ body: validBody });
    const res = createMockRes();

    await handler(req, res);

    const updateCall = mocks.annotationsCol.updateOne.mock.calls[0];
    expect(updateCall[1].$set.source).toBe("contributor");
  });

  it("tags annotator source correctly", async () => {
    const mocks = setupMocks({ userRole: "annotator" });
    mocks.imageCol.findOne.mockResolvedValue(ANNOTATOR_IMAGE);
    const req = createMockReq({ body: annotatorBody() });
    const res = createMockRes();

    await handler(req, res);

    const updateCall = mocks.annotationsCol.updateOne.mock.calls[0];
    expect(updateCall[1].$set.source).toBe("annotator");
    expect(updateCall[1].$set.servedModelVersion).toBeNull();
  });

  it("includes cumulativeAnnotationsToDate in telemetry event", async () => {
    const mocks = setupMocks();
    mocks.annotationsCol.countDocuments.mockResolvedValue(12);
    const telemetry = { imageDurationMs: 5000, manualBoxCount: 1 };
    const req = createMockReq({ body: { ...validBody, telemetry } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(200);
    expect(logTelemetryEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "IMAGE_SUBMITTED",
        cumulativeAnnotationsToDate: 12,
        imageDurationMs: 5000,
      })
    );
  });

  // The client's telemetry cannot replace the server's fields
  it("keeps the server's event, userId, username, imageID and timestamp over the client's", async () => {
    setupMocks();
    const telemetry = { imageDurationMs: 5000, event: "FAKE", userId: "someone-else", username: "mallory", imageID: 999, timestamp: "2001-01-01" };
    await handler(createMockReq({ body: { ...validBody, telemetry } }), createMockRes());
    const logged = logTelemetryEvent.mock.calls[0][0];
    expect(logged).toMatchObject({ event: "IMAGE_SUBMITTED", userId: MOCK_USER_ID, imageID: 42, imageDurationMs: 5000 });
    expect(logged.username).toBe("testuser");
    expect(logged).not.toHaveProperty("timestamp");
  });

  it("logs the device fields when valid, drops them when not, and sets the browser family from the header", async () => {
    setupMocks();
    const device = { inputType: "touch", layout: "sheet", deviceClass: "phone", viewportWidth: 390, viewportHeight: 844, photoDisplayWidth: 390, devicePixelRatio: 3, maxZoom: 2, loupeShownCount: 3, boxesAddedWithButton: 1 };
    const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
    await handler(createMockReq({ body: { ...validBody, telemetry: { ...device, browserFamily: "edge" } }, headers: { "user-agent": ua } }), createMockRes());
    const logged = logTelemetryEvent.mock.calls[0][0];
    expect(logged).toMatchObject({ ...device, browserFamily: "safari" });
    expect(JSON.stringify(logged)).not.toContain("iPhone OS");

    vi.clearAllMocks();
    setupMocks();
    await handler(createMockReq({ body: { ...validBody, telemetry: { ...device, inputType: "kinect", maxZoom: 40, viewportWidth: "wide" } } }), createMockRes());
    const second = logTelemetryEvent.mock.calls[0][0];
    expect(second).not.toHaveProperty("inputType");
    expect(second).not.toHaveProperty("maxZoom");
    expect(second).not.toHaveProperty("viewportWidth");
    expect(second).toMatchObject({ layout: "sheet", browserFamily: "other" });
  });

  // The quality-check timing
  it("logs a contributor's idle and answer times, and drops values out of range", async () => {
    setupMocks();
    const qc = {
      msLongestIdle: 660000,
      msFromLastIdleToSubmit: 3000,
      suggestionConfidences: [{ id: "c1", confidence: 0.91, disposition: "accepted", msToAnswer: 700 }],
    };
    await handler(createMockReq({ body: { ...validBody, telemetry: qc } }), createMockRes());
    expect(logTelemetryEvent.mock.calls[0][0]).toMatchObject({ event: "IMAGE_SUBMITTED", ...qc });

    vi.clearAllMocks();
    setupMocks();
    await handler(createMockReq({
      body: {
        ...validBody,
        telemetry: { msLongestIdle: -4, msFromLastIdleToSubmit: "soon", suggestionConfidences: [{ id: "c1", disposition: "accepted", msToAnswer: 1e15 }] },
      },
    }), createMockRes());
    const second = logTelemetryEvent.mock.calls[0][0];
    expect(second).not.toHaveProperty("msLongestIdle");
    expect(second).not.toHaveProperty("msFromLastIdleToSubmit");
    // No proposal on this record
    expect(second.suggestionConfidences).toEqual([{ id: "c1", confidence: 0.91, disposition: "accepted", proposedObstructs: null, proposalShown: false }]);
  });

  // The tour in a contributor's session
  it("logs a contributor's tour opens and time on the photo, and drops values out of range", async () => {
    setupMocks();
    await handler(createMockReq({ body: { ...validBody, telemetry: { tourOpens: 2, msTourOpen: 41000, msObjectStep: 90000 } } }), createMockRes());
    expect(logTelemetryEvent.mock.calls[0][0]).toMatchObject({ event: "IMAGE_SUBMITTED", tourOpens: 2, msTourOpen: 41000, msObjectStep: 90000 });

    // A photo where the tour was never opened sends 0 and 0, which are kept
    vi.clearAllMocks();
    setupMocks();
    await handler(createMockReq({ body: { ...validBody, telemetry: { tourOpens: 0, msTourOpen: 0 } } }), createMockRes());
    expect(logTelemetryEvent.mock.calls[0][0]).toMatchObject({ tourOpens: 0, msTourOpen: 0 });

    for (const [tourOpens, msTourOpen] of [[1001, 7 * 86400000 + 1], [-1, -1], [1.5, 20.5], ["2", "400"], [null, null]]) {
      vi.clearAllMocks();
      setupMocks();
      await handler(createMockReq({ body: { ...validBody, telemetry: { tourOpens, msTourOpen, msObjectStep: 900 } } }), createMockRes());
      const logged = logTelemetryEvent.mock.calls[0][0];
      expect(logged).not.toHaveProperty("tourOpens");
      expect(logged).not.toHaveProperty("msTourOpen");
      expect(logged.msObjectStep).toBe(900);
    }
  });

  it("does not call logTelemetryEvent when telemetry is absent", async () => {
    setupMocks();
    const req = createMockReq({ body: { ...validBody, telemetry: undefined } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(200);
    expect(logTelemetryEvent).not.toHaveBeenCalled();
  });

  it("returns 200 for a submission containing a valid not-an-object suggestion", async () => {
    setupMocks();
    const req = createMockReq({
      body: {
        ...validBody,
        selectedObjectsID: [{ ...BOX, id: "c1", comment: "not_an_object", obstructs: false }],
      },
    });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(200);
  });

  it("returns 422 when a not-an-object box has obstructs true", async () => {
    setupMocks();
    const req = createMockReq({
      body: {
        ...validBody,
        selectedObjectsID: [{ ...BOX, id: "c1", comment: "not_an_object", obstructs: true, severity: 3 }],
      },
    });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(422);
  });

  // Annotators do Objects, then Obstructions: every suggestion kept or marked
  // not an object, and obstructs true or false on every real box
  describe("annotators (Objects and Obstructions)", () => {
    function setupAnnotator(image = ANNOTATOR_IMAGE) {
      const mocks = setupMocks({ userRole: "annotator" });
      mocks.imageCol.findOne.mockResolvedValue(image);
      return mocks;
    }
    const storedSet = (mocks) => mocks.annotationsCol.updateOne.mock.calls[0][1].$set;

    it("stores the true and false answers on real boxes, null on the Not an object box", async () => {
      const mocks = setupAnnotator();
      const res = createMockRes();
      await handler(createMockReq({ body: annotatorBody() }), res);

      expect(res._status).toBe(200);
      const $set = storedSet(mocks);
      expect($set.sceneLevel).toBeNull();
      expect($set.source).toBe("annotator");
      expect($set.selectedObjectsID.map((b) => b.obstructs)).toEqual([false, null]);
      expect($set.newObjects.map((b) => b.obstructs)).toEqual([true]);
      for (const box of [...$set.selectedObjectsID, ...$set.newObjects]) expect(box.severity).toBeNull();
    });

    it("returns 422 for a real box with no obstruction answer", async () => {
      const mocks = setupAnnotator();
      const body = annotatorBody();
      body.selectedObjectsID[0] = { ...body.selectedObjectsID[0], obstructs: null };
      const res = createMockRes();
      await handler(createMockReq({ body }), res);

      expect(res._status).toBe(422);
      expect(res._json.message).toBe("Every object must have an obstruction answer (obstructs: true or false).");
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    });

    it("stores a Not an object box sent with obstructs true as null", async () => {
      const mocks = setupAnnotator();
      const body = annotatorBody();
      body.selectedObjectsID[1] = { ...body.selectedObjectsID[1], obstructs: true };
      const res = createMockRes();
      await handler(createMockReq({ body }), res);

      expect(res._status).toBe(200);
      const stored = storedSet(mocks).selectedObjectsID;
      expect(stored[1].obstructs).toBeNull();
      // The kept suggestion's own answer is kept
      expect(stored[0].obstructs).toBe(false);
    });

    it("stores severities and scene answers sent by the client as null", async () => {
      const mocks = setupAnnotator();
      const body = annotatorBody();
      body.sceneLevel = validBody.sceneLevel;
      // Annotators have no Step 1: one sent is not stored
      body.hasSidewalk = true;
      body.selectedObjectsID[0] = { ...body.selectedObjectsID[0], severity: 4 };
      body.newObjects[0] = { ...body.newObjects[0], severity: 2 };
      const res = createMockRes();
      await handler(createMockReq({ body }), res);

      expect(res._status).toBe(200);
      const $set = storedSet(mocks);
      expect($set.sceneLevel).toBeNull();
      expect($set).not.toHaveProperty("hasSidewalk");
      expect($set.selectedObjectsID[0]).toMatchObject({ obstructs: false, severity: null });
      expect($set.newObjects[0]).toMatchObject({ obstructs: true, severity: null });
    });

    it("returns 422 for a free-text category, checked after the role lookup and before the session", async () => {
      const mocks = setupAnnotator();
      const body = annotatorBody();
      body.newObjects[0] = { ...body.newObjects[0], comment: "truck" };
      const res = createMockRes();
      await handler(createMockReq({ body }), res);

      expect(res._status).toBe(422);
      expect(res._json.message).toBe("Every box must have a category from the list.");
      expect(mocks.usersCol.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ _id: expect.anything() }),
        { projection: { role: 1, emailVerifiedAt: 1 } }
      );
      expect(mocks.sessionsCol.findOne).not.toHaveBeenCalled();
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    });

    it("returns 422 when a visible suggestion is missing", async () => {
      const mocks = setupAnnotator();
      const body = annotatorBody();
      body.selectedObjectsID = body.selectedObjectsID.filter((b) => b.id !== "p2");
      const res = createMockRes();
      await handler(createMockReq({ body }), res);

      expect(res._status).toBe(422);
      expect(res._json.message).toBe("Every suggested box must be kept or marked not an object.");
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    });

    it("returns 422 for a suggestion id that is not in the image's annotationList", async () => {
      const mocks = setupAnnotator();
      const body = annotatorBody();
      body.selectedObjectsID.push({ ...body.selectedObjectsID[0], id: "elsewhere" });
      const res = createMockRes();
      await handler(createMockReq({ body }), res);

      expect(res._status).toBe(422);
      expect(res._json.message).toBe("A suggested box does not belong to this image.");
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    });

    it("logs no quality-check timing for annotators, who are not screened", async () => {
      setupAnnotator();
      const telemetry = {
        msObjectStep: 4000,
        msLongestIdle: 660000,
        msFromLastIdleToSubmit: 3000,
        suggestionConfidences: [{ id: "p1", confidence: null, disposition: "accepted", msToAnswer: 700 }],
      };
      await handler(createMockReq({ body: { ...annotatorBody(), telemetry } }), createMockRes());
      const logged = logTelemetryEvent.mock.calls[0][0];
      expect(logged.msObjectStep).toBe(4000);
      expect(logged).not.toHaveProperty("msLongestIdle");
      expect(logged).not.toHaveProperty("msFromLastIdleToSubmit");
      expect(logged.suggestionConfidences).toEqual([{ id: "p1", confidence: null, disposition: "accepted", proposedObstructs: null, proposalShown: false }]);
    });

    it("logs no tour fields for annotators, whose sessions have no tour", async () => {
      setupAnnotator();
      await handler(createMockReq({ body: { ...annotatorBody(), telemetry: { msObjectStep: 4000, tourOpens: 1, msTourOpen: 5000 } } }), createMockRes());
      const logged = logTelemetryEvent.mock.calls[0][0];
      expect(logged.msObjectStep).toBe(4000);
      expect(logged).not.toHaveProperty("tourOpens");
      expect(logged).not.toHaveProperty("msTourOpen");
    });

    it("allows a suggestion hidden by the confidence threshold to be missing", async () => {
      const hidden = { id: "p3", comment: "bench", confidence: 0.2, mark: rect(500, 500, 40, 40) };
      setupAnnotator({ ...ANNOTATOR_IMAGE, annotationList: [...ANNOTATOR_IMAGE.annotationList, hidden] });
      const res = createMockRes();
      await handler(createMockReq({ body: annotatorBody() }), res);

      expect(res._status).toBe(200);
    });
  });

  // Both roles: marks normalized and clipped to the image
  describe("box geometry", () => {
    it("asks the Image lookup for width, height, annotationList, poolStatus, isReference, sidewalkAgreement and modelVersion", async () => {
      const mocks = setupMocks();
      await handler(createMockReq({ body: validBody }), createMockRes());

      expect(mocks.imageCol.findOne.mock.calls[0][1]).toEqual({
        projection: { city: 1, width: 1, height: 1, annotationList: 1, poolStatus: 1, isReference: 1, sidewalkAgreement: 1, modelVersion: 1 },
      });
    });

    it("stores a contributor box drawn up and to the left with positive width and height", async () => {
      const mocks = setupMocks();
      mocks.imageCol.findOne.mockResolvedValue({ city: "makati", width: 1280, height: 960, annotationList: CONTRIBUTOR_SUGGESTIONS });
      const body = { ...validBody, newObjects: [{ id: "n1", comment: "tree", onSidewalk: true, obstructs: false, mark: rect(300, 200, -100, -50) }] };
      const res = createMockRes();
      await handler(createMockReq({ body }), res);

      expect(res._status).toBe(200);
      expect(mocks.annotationsCol.updateOne.mock.calls[0][1].$set.newObjects[0].mark).toEqual(rect(200, 150, 100, 50));
    });

    it("stores an annotator box past the image edge clipped to the image", async () => {
      const mocks = setupMocks({ userRole: "annotator" });
      mocks.imageCol.findOne.mockResolvedValue(ANNOTATOR_IMAGE);
      const body = annotatorBody();
      body.newObjects[0] = { ...body.newObjects[0], mark: rect(1250, 900, 100, 100) };
      const res = createMockRes();
      await handler(createMockReq({ body }), res);

      expect(res._status).toBe(200);
      expect(mocks.annotationsCol.updateOne.mock.calls[0][1].$set.newObjects[0].mark).toEqual(rect(1250, 900, 30, 60));
    });

    it("returns 422 for a box entirely outside the image", async () => {
      const mocks = setupMocks();
      mocks.imageCol.findOne.mockResolvedValue({ city: "makati", width: 1280, height: 960, annotationList: CONTRIBUTOR_SUGGESTIONS });
      const body = { ...validBody, newObjects: [{ id: "n1", comment: "tree", onSidewalk: true, obstructs: false, mark: rect(1400, 100, 50, 50) }] };
      const res = createMockRes();
      await handler(createMockReq({ body }), res);

      expect(res._status).toBe(422);
      expect(res._json.message).toBe("A box has no area inside the image.");
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    });

    it("leaves the pipeline's initialState box alone, as the record has it", async () => {
      const mocks = setupMocks();
      const pipelineBox = rect(10, 10, 20, 20);
      mocks.imageCol.findOne.mockResolvedValue({ city: "makati", width: 1280, height: 960, annotationList: [{ id: "s1", comment: "tree", mark: pipelineBox }] });
      const body = { ...validBody, selectedObjectsID: [{ id: "s1", comment: "tree", onSidewalk: true, obstructs: false, initialState: { comment: "tree", mark: rect(10, 10, 20, 20) }, mark: rect(40, 40, -20, -20) }] };
      await handler(createMockReq({ body }), createMockRes());

      const stored = mocks.annotationsCol.updateOne.mock.calls[0][1].$set.selectedObjectsID[0];
      expect(stored.initialState).toEqual({ comment: "tree", mark: pipelineBox });
      expect(stored.mark).toEqual(rect(20, 20, 20, 20));
    });
  });

  it("still returns 422 for a contributor with no sceneLevel", async () => {
    const mocks = setupMocks({ userRole: "user" });
    const req = createMockReq({ body: { ...validBody, sceneLevel: undefined } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(422);
    expect(mocks.usersCol.findOne).toHaveBeenCalled();
  });

  it("still requires a contributor's severity on an obstructing box", async () => {
    setupMocks({ userRole: "user" });
    const req = createMockReq({ body: { ...validBody, selectedObjectsID: [{ ...BOX, onSidewalk: true, obstructs: true }] } });
    const res = createMockRes();

    await handler(req, res);

    expect(res._status).toBe(422);
  });

  it("stores a contributor's sceneLevel and severities unchanged", async () => {
    const mocks = setupMocks({ userRole: "user" });
    const req = createMockReq({ body: validBody });
    const res = createMockRes();

    await handler(req, res);

    const $set = mocks.annotationsCol.updateOne.mock.calls[0][1].$set;
    expect($set.sceneLevel).toEqual(validBody.sceneLevel);
    expect($set.hasSidewalk).toBe(true);
    expect($set.selectedObjectsID).toHaveLength(1);
    expect($set.selectedObjectsID[0]).toMatchObject(validBody.selectedObjectsID[0]);
  });

  // The sidewalk question before the obstruction question
  describe("on the sidewalk", () => {
    const send = async (body, annotationList = CONTRIBUTOR_SUGGESTIONS) => {
      const mocks = setupMocks({ userRole: "user" });
      mocks.imageCol.findOne.mockResolvedValue({ city: "makati", annotationList });
      const res = createMockRes();
      await handler(createMockReq({ body: { ...validBody, ...body } }), res);
      return { mocks, res };
    };

    it("stores onSidewalk on every real box, an object off the walking path with obstructs false, and Not an object as today", async () => {
      const { mocks, res } = await send({
        selectedObjectsID: [
          { ...BOX, id: "c1", onSidewalk: true, obstructs: true, severity: 3 },
          { ...BOX, id: "c2", onSidewalk: false, obstructs: false, severity: null, selected: false, isRejected: true },
          { ...BOX, id: "c3", comment: "not_an_object", selected: false, isRejected: true, obstructs: false, severity: null },
        ],
        newObjects: [{ ...BOX, id: "d1", onSidewalk: false, obstructs: false, severity: null }],
      }, ["c1", "c2", "c3"].map((id) => ({ ...CONTRIBUTOR_SUGGESTIONS[0], id })));
      expect(res._status).toBe(200);
      const $set = mocks.annotationsCol.updateOne.mock.calls[0][1].$set;
      expect($set.selectedObjectsID.map((b) => b.onSidewalk)).toEqual([true, false, undefined]);
      expect($set.selectedObjectsID[1]).toMatchObject({ onSidewalk: false, obstructs: false, isRejected: true });
      expect($set.selectedObjectsID[1].comment).not.toBe("not_an_object");
      expect($set.selectedObjectsID[2]).not.toHaveProperty("onSidewalk");
      expect($set.newObjects[0]).toMatchObject({ onSidewalk: false, obstructs: false });
    });

    it("refuses a real box with no sidewalk answer, and writes nothing", async () => {
      const { mocks, res } = await send({ newObjects: [{ ...BOX, obstructs: false }] });
      expect(res._status).toBe(422);
      expect(res._json.message).toBe("Every object must say whether it is on the sidewalk (onSidewalk: true/false).");
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    });

    it("refuses an obstruction off the walking path", async () => {
      const { res } = await send({ selectedObjectsID: [{ ...BOX, id: "c1", onSidewalk: false, obstructs: true, severity: 3 }] });
      expect(res._status).toBe(422);
      expect(res._json.message).toBe("An object not on the sidewalk must have obstructs: false and no severity.");
    });

    it("refuses a Not an object box with a sidewalk answer", async () => {
      const { res } = await send({ selectedObjectsID: [{ ...BOX, id: "c1", comment: "not_an_object", onSidewalk: false, obstructs: false }] });
      expect(res._status).toBe(422);
      expect(res._json.message).toBe("A box marked as not an object has no sidewalk answer.");
    });
  });

  it("returns 500 when the role lookup throws", async () => {
    const mocks = setupMocks();
    mocks.usersCol.findOne.mockRejectedValue(new Error("db down"));
    const req = createMockReq({ body: validBody });
    const res = createMockRes();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await handler(req, res);
    errorSpy.mockRestore();

    expect(res._status).toBe(500);
    expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
  });

  // Sidewalk step on model-development images
  describe("sidewalk outline", () => {
    const DEV_IMAGE = { ...ANNOTATOR_IMAGE, poolStatus: "model_dev", isReference: false };
    const REF_IMAGE = { ...ANNOTATOR_IMAGE, poolStatus: "served", isReference: true };
    const SHAPE_MESSAGE = "A sidewalk shape is not a valid outline. Each shape needs at least three points and its edges must not cross.";
    const walk = (points) => ({ id: "w1", kind: "walk", points });

    function submitAs({ role = "annotator", image = DEV_IMAGE, sidewalkMask, body } = {}) {
      const mocks = setupMocks({ userRole: role });
      mocks.imageCol.findOne.mockResolvedValue(image);
      const payload = body ?? annotatorBody();
      if (sidewalkMask !== undefined) payload.sidewalkMask = sidewalkMask;
      const res = createMockRes();
      return handler(createMockReq({ body: payload }), res).then(() => ({ mocks, res }));
    }
    const stored = (mocks) => mocks.annotationsCol.updateOne.mock.calls[0][1].$set;

    it("stores a valid outline normalized: clamped to the image and rounded", async () => {
      const { mocks, res } = await submitAs({
        sidewalkMask: { noSidewalk: false, polygons: [walk([{ x: -5, y: 900.456 }, { x: 640.123, y: 500 }, { x: 1300, y: 960.4 }])] },
      });
      expect(res._status).toBe(200);
      expect(stored(mocks).sidewalkMask).toEqual({
        noSidewalk: false,
        polygons: [walk([{ x: 0, y: 900.46 }, { x: 640.12, y: 500 }, { x: 1280, y: 960 }])],
      });
    });

    it("returns 422 for an outline with a cut out", async () => {
      const { mocks, res } = await submitAs({
        sidewalkMask: {
          noSidewalk: false,
          polygons: [
            walk([{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400 }, { x: 0, y: 400 }]),
            { id: "c1", kind: "cutout", points: [{ x: 50, y: 50 }, { x: 100, y: 50 }, { x: 100, y: 100 }, { x: 50, y: 100 }] },
          ],
        },
      });
      expect(res._status).toBe(422);
      expect(res._json.message).toBe(SHAPE_MESSAGE);
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    });

    it("stores a valid No sidewalk outline", async () => {
      const { mocks, res } = await submitAs({ sidewalkMask: { noSidewalk: true, polygons: [] } });
      expect(res._status).toBe(200);
      expect(stored(mocks).sidewalkMask).toEqual({ noSidewalk: true, polygons: [] });
    });

    it("returns 422 for a missing outline, No sidewalk with shapes, a crossing shape, or a shape outside the image", async () => {
      const cases = [
        [undefined, "Sidewalk outline is missing."],
        [{ noSidewalk: true, polygons: [walk([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 0, y: 50 }])] }, "Remove the sidewalk shapes or untick No sidewalk."],
        [{ noSidewalk: false, polygons: [walk([{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 100, y: 0 }, { x: 0, y: 100 }])] }, SHAPE_MESSAGE],
        // Far outside the image, every point clamps onto the same corner, leaving no area
        [{ noSidewalk: false, polygons: [walk([{ x: 5000, y: 5000 }, { x: 6000, y: 5000 }, { x: 6000, y: 6000 }])] }, SHAPE_MESSAGE],
      ];
      for (const [sidewalkMask, message] of cases) {
        const { mocks, res } = await submitAs({ sidewalkMask });
        expect(res._status).toBe(422);
        expect(res._json.message).toBe(message);
        expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
      }
    });

    it("stores null on a reference image, whatever the client sent", async () => {
      const { mocks, res } = await submitAs({
        image: REF_IMAGE,
        sidewalkMask: { noSidewalk: false, polygons: [walk([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 0, y: 50 }])] },
      });
      expect(res._status).toBe(200);
      expect(stored(mocks).sidewalkMask).toBeNull();
    });

    // The 30 reference images flagged for outline agreement
    const AGREEMENT_IMAGE = { ...REF_IMAGE, sidewalkAgreement: true };

    it("stores a valid outline normalized on a flagged reference image", async () => {
      const { mocks, res } = await submitAs({
        image: AGREEMENT_IMAGE,
        sidewalkMask: { noSidewalk: false, polygons: [walk([{ x: -5, y: 100.456 }, { x: 640.123, y: 100 }, { x: 300, y: 1000 }])] },
      });
      expect(res._status).toBe(200);
      expect(stored(mocks).sidewalkMask).toEqual({
        noSidewalk: false,
        polygons: [walk([{ x: 0, y: 100.46 }, { x: 640.12, y: 100 }, { x: 300, y: 960 }])],
      });
    });

    it("returns 422 for a missing outline on a flagged reference image", async () => {
      const { mocks, res } = await submitAs({ image: AGREEMENT_IMAGE });
      expect(res._status).toBe(422);
      expect(res._json.message).toBe("Sidewalk outline is missing.");
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    });

    it("writes no sidewalkMask field for a contributor on a flagged reference image", async () => {
      const { mocks, res } = await submitAs({
        role: "user",
        image: { city: "makati", width: 1280, height: 960, annotationList: CONTRIBUTOR_SUGGESTIONS, poolStatus: "served", isReference: true, sidewalkAgreement: true },
        body: { ...validBody, sidewalkMask: { noSidewalk: true, polygons: [] } },
      });
      expect(res._status).toBe(200);
      expect(stored(mocks)).not.toHaveProperty("sidewalkMask");
    });

    it("writes no sidewalkMask field for a contributor", async () => {
      const { mocks, res } = await submitAs({
        role: "user",
        image: { city: "makati", width: 1280, height: 960, annotationList: CONTRIBUTOR_SUGGESTIONS, poolStatus: "model_dev", isReference: false },
        body: { ...validBody, sidewalkMask: { noSidewalk: true, polygons: [] } },
      });
      expect(res._status).toBe(200);
      expect(stored(mocks)).not.toHaveProperty("sidewalkMask");
    });
  });

  // Photo frame fix: pages loaded after it send canvasVersion 2, so the
  // analysis knows these marks need no frame offset correction
  describe("canvas version", () => {
    const CONTRIBUTOR_IMAGE = { city: "makati", width: 1280, height: 960, annotationList: CONTRIBUTOR_SUGGESTIONS };

    async function submit({ role, canvasVersion }) {
      const mocks = setupMocks({ userRole: role });
      mocks.imageCol.findOne.mockResolvedValue(role === "annotator" ? ANNOTATOR_IMAGE : CONTRIBUTOR_IMAGE);
      const body = role === "annotator" ? annotatorBody() : { ...validBody };
      if (canvasVersion !== undefined) body.canvasVersion = canvasVersion;
      const res = createMockRes();
      await handler(createMockReq({ body }), res);
      expect(res._status).toBe(200);
      return mocks.annotationsCol.updateOne.mock.calls[0][1].$set;
    }

    for (const role of ["user", "annotator"]) {
      it(`stores canvasVersion 2, and nothing for 3, "2" or a missing value (${role === "user" ? "contributor" : "annotator"})`, async () => {
        expect((await submit({ role, canvasVersion: 2 })).canvasVersion).toBe(2);
        for (const canvasVersion of [3, "2", undefined]) {
          vi.clearAllMocks();
          expect(await submit({ role, canvasVersion })).not.toHaveProperty("canvasVersion");
        }
      });
    }
  });

  // The scene answers run worst to best, higher is better. Pages loaded after
  // the change send sceneScale 2 (validators/sceneScale.mjs)
  describe("scene scale", () => {
    async function submit({ role = "user", sceneScale } = {}) {
      const mocks = setupMocks({ userRole: role });
      mocks.imageCol.findOne.mockResolvedValue(role === "annotator" ? ANNOTATOR_IMAGE : { city: "makati", width: 1280, height: 960, annotationList: CONTRIBUTOR_SUGGESTIONS });
      const body = role === "annotator" ? annotatorBody() : { ...validBody };
      if (sceneScale !== undefined) body.sceneScale = sceneScale;
      const res = createMockRes();
      await handler(createMockReq({ body }), res);
      expect(res._status).toBe(200);
      return mocks.annotationsCol.updateOne.mock.calls[0][1];
    }

    it("marks a contributor's answers sent on the new scale, and stores the answers as sent", async () => {
      const update = await submit({ sceneScale: 2 });
      expect(update.$set.sceneScale).toBe(2);
      expect(update.$set.sceneLevel).toEqual(validBody.sceneLevel);
      expect(update).not.toHaveProperty("$unset");
    });

    it("leaves answers from a page loaded before the change unmarked, clearing an earlier mark", async () => {
      for (const sceneScale of [undefined, 1, "2", 3]) {
        vi.clearAllMocks();
        const update = await submit({ sceneScale });
        expect(update.$set).not.toHaveProperty("sceneScale");
        expect(update.$unset).toEqual({ sceneScale: "" });
      }
    });

    it("never marks an annotator's row, which has no answers", async () => {
      const update = await submit({ role: "annotator", sceneScale: 2 });
      expect(update.$set.sceneLevel).toBeNull();
      expect(update.$set).not.toHaveProperty("sceneScale");
    });
  });
});

// The detector's own values come from the image record, never the browser
describe("POST /api/annotationSubmit stores the image record's model values", () => {
  const RECORD = {
    city: "makati",
    width: 1280,
    height: 960,
    modelVersion: "v1-xgboost",
    annotationList: [
      { id: "c1", comment: "tree", confidence: 0.91, mark: rect(100, 100, 80, 200) },
      { id: "c2", comment: "car", confidence: 0.64, mark: rect(400, 300, 200, 120) },
      { id: "c3", comment: "bench", confidence: 0.2, mark: rect(700, 600, 40, 40) },
    ],
  };
  const tampered = (overrides = {}) => ({
    id: "c1",
    comment: "tree",
    onSidewalk: true, obstructs: false,
    confidence: 0.99,
    initialState: { comment: "bollard", mark: rect(0, 0, 5, 5) },
    mark: rect(100, 100, 80, 200),
    ...overrides,
  });

  // The record's other suggestion on screen: the tool sends an answer for each
  const other = () => ({ id: "c2", comment: "car", onSidewalk: true, obstructs: false, mark: rect(400, 300, 200, 120) });

  async function submit({ role = "user", image = RECORD, body } = {}) {
    const mocks = setupMocks({ userRole: role });
    mocks.imageCol.findOne.mockResolvedValue(image);
    const res = createMockRes();
    await handler(createMockReq({ body: body ?? { ...validBody, selectedObjectsID: [tampered(), other()] } }), res);
    const $set = mocks.annotationsCol.updateOne.mock.calls[0]?.[1].$set;
    return { mocks, res, $set };
  }

  it("stores the record's confidence over a tampered one", async () => {
    const { res, $set } = await submit();
    expect(res._status).toBe(200);
    expect($set.selectedObjectsID[0].confidence).toBe(0.91);
  });

  it("stores the record's category and box in initialState over a tampered one", async () => {
    const { $set } = await submit();
    expect($set.selectedObjectsID[0].initialState).toEqual({ comment: "tree", mark: rect(100, 100, 80, 200) });
    // The answer and the contributor's own box are kept
    expect($set.selectedObjectsID[0]).toMatchObject({ comment: "tree", obstructs: false, mark: rect(100, 100, 80, 200) });
  });

  it("stores an initialState even when the browser sent none, and null for a record suggestion with no confidence", async () => {
    const image = { ...RECORD, annotationList: [{ id: "c1", comment: "tree", mark: rect(100, 100, 80, 200) }] };
    const { $set } = await submit({ image, body: { ...validBody, selectedObjectsID: [tampered({ initialState: undefined })] } });
    expect($set.selectedObjectsID[0].confidence).toBeNull();
    expect($set.selectedObjectsID[0].initialState).toEqual({ comment: "tree", mark: rect(100, 100, 80, 200) });
  });

  it("stores the record's modelVersion as servedModelVersion over a tampered one", async () => {
    const { $set } = await submit({ body: { ...validBody, selectedObjectsID: [tampered(), other()], servedModelVersion: "v9-fake" } });
    expect($set.servedModelVersion).toBe("v1-xgboost");
  });

  it("stores v0-mapillary for a record with no modelVersion, as annotationGet serves it, whatever the body says", async () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- left out on purpose
    const { modelVersion, ...unversioned } = RECORD;
    const { $set } = await submit({ image: unversioned, body: { ...validBody, selectedObjectsID: [tampered(), other()], servedModelVersion: "v9-fake" } });
    expect($set.servedModelVersion).toBe("v0-mapillary");
  });

  it("stores the record's confidence and initialState for an annotator too, and no servedModelVersion", async () => {
    const body = {
      imageID: 42,
      currentAnnotationCount: 1,
      servedModelVersion: "v9-fake",
      selectedObjectsID: [
        tampered({ selected: true, isRejected: false }),
        { id: "c2", editable: false, selected: true, isRejected: false, comment: "car", obstructs: true, confidence: 0.01, mark: rect(400, 300, 200, 120) },
      ],
      newObjects: [],
    };
    const { res, $set } = await submit({ role: "annotator", body });
    expect(res._status).toBe(200);
    expect($set.selectedObjectsID.map((b) => b.confidence)).toEqual([0.91, 0.64]);
    expect($set.selectedObjectsID[0].initialState).toEqual({ comment: "tree", mark: rect(100, 100, 80, 200) });
    expect($set.servedModelVersion).toBeNull();
  });

  it("stores a suggestion sent as editable as a suggestion, with the record's confidence", async () => {
    const { $set } = await submit({ body: { ...validBody, selectedObjectsID: [tampered({ editable: true }), other()] } });
    expect($set.selectedObjectsID[0]).toMatchObject({ editable: false, confidence: 0.91 });
  });

  it("stores drawn boxes with a null confidence and no initialState", async () => {
    const drawn = { id: "d1", editable: true, comment: "bollard", onSidewalk: true, obstructs: false, confidence: 0.8, initialState: { comment: "tree", mark: rect(1, 1, 2, 2) }, mark: rect(50, 50, 30, 90) };
    const { $set } = await submit({ body: { ...validBody, selectedObjectsID: [tampered(), other()], newObjects: [drawn] } });
    expect($set.newObjects[0].confidence).toBeNull();
    expect($set.newObjects[0]).not.toHaveProperty("initialState");
    expect($set.newObjects[0]).toMatchObject({ id: "d1", comment: "bollard", mark: rect(50, 50, 30, 90) });
  });

  it("refuses a contributor's photo with a suggestion on screen left out, and one sent twice", async () => {
    for (const [boxes, message] of [
      [[tampered()], "Every suggested box must be answered."],
      [[], "Every suggested box must be answered."],
      [[tampered(), other(), tampered()], "A suggested box was sent twice."],
    ]) {
      const { mocks, res } = await submit({ body: { ...validBody, selectedObjectsID: boxes } });
      expect(res._status).toBe(422);
      expect(res._json.message).toBe(message);
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    }
  });

  it("stores a contributor's severity as a number, and none on a No", async () => {
    const { $set } = await submit({ body: { ...validBody, selectedObjectsID: [tampered({ obstructs: true, severity: "4" }), { ...other(), severity: 5 }] } });
    expect($set.selectedObjectsID.map((b) => b.severity)).toEqual([4, null]);
  });

  it("logs whether it is a reference photo from the record, whatever the browser says", async () => {
    for (const isReference of [true, false]) {
      logTelemetryEvent.mockClear();
      await submit({ image: { ...RECORD, isReference }, body: { ...validBody, selectedObjectsID: [tampered(), other()], telemetry: { isReferenceImage: !isReference } } });
      expect(logTelemetryEvent.mock.calls[0][0].isReferenceImage).toBe(isReference);
    }
  });

  it("answers a null body with a 400", async () => {
    setupMocks();
    const res = createMockRes();
    await handler(createMockReq({ body: null }), res);
    expect(res._status).toBe(400);
  });

  it("returns 422 for a contributor's suggestion the record does not have, and writes nothing", async () => {
    const { mocks, res } = await submit({ body: { ...validBody, selectedObjectsID: [tampered({ id: "made-up" })] } });
    expect(res._status).toBe(422);
    expect(res._json.message).toBe("A suggested box does not belong to this image.");
    expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
    expect(logTelemetryEvent).not.toHaveBeenCalled();
  });

  it("logs each suggestion's confidence from the record, the hidden ones' too, and drops ids the record does not have", async () => {
    const telemetry = {
      suggestionConfidences: [
        { id: "c1", confidence: 0.99, disposition: "accepted", obstructs: false },
        { id: "c3", confidence: 0.99, disposition: "hidden_below_tau", obstructs: null },
        { id: "made-up", confidence: 0.5, disposition: "accepted", obstructs: true },
      ],
    };
    await submit({ body: { ...validBody, selectedObjectsID: [tampered(), other()], telemetry } });
    expect(logTelemetryEvent.mock.calls[0][0].suggestionConfidences).toEqual([
      { id: "c1", confidence: 0.91, disposition: "accepted", obstructs: false, proposedObstructs: null, proposalShown: false },
      { id: "c3", confidence: 0.2, disposition: "hidden_below_tau", obstructs: null, proposedObstructs: null, proposalShown: false },
    ]);
  });
});

// The classifier's proposal and whether it was shown come from the image
// record, never the browser
describe("POST /api/annotationSubmit stores the classifier's proposal from the record", () => {
  const RECORD = {
    city: "makati",
    width: 1280,
    height: 960,
    modelVersion: "v1-xgboost",
    annotationList: [
      { id: "c1", comment: "tree", confidence: 0.91, mark: rect(100, 100, 80, 200), proposedObstructs: true, obstructionProbability: 0.74 },
      { id: "c2", comment: "car", confidence: 0.64, mark: rect(400, 300, 200, 120), proposedObstructs: false, obstructionProbability: 0.11 },
      { id: "c3", comment: "bench", confidence: 0.5, mark: rect(700, 600, 40, 40), proposedObstructs: true, obstructionProbability: 0.4 },
      { id: "c4", comment: "tree", confidence: 0.6, mark: rect(900, 600, 40, 80) },
    ],
  };
  // On the path, off the path, Not an object, and no proposal
  const BOXES = [
    { id: "c1", comment: "tree", onSidewalk: true, obstructs: true, severity: 3, mark: rect(100, 100, 80, 200) },
    { id: "c2", comment: "car", onSidewalk: false, obstructs: false, isRejected: true, mark: rect(400, 300, 200, 120) },
    { id: "c3", comment: "not_an_object", obstructs: false, isRejected: true, mark: rect(700, 600, 40, 40) },
    { id: "c4", comment: "tree", onSidewalk: true, obstructs: false, isRejected: true, mark: rect(900, 600, 40, 80) },
  ];
  const DRAWN = { id: "d1", editable: true, comment: "bollard", onSidewalk: true, obstructs: false, mark: rect(50, 50, 30, 90) };
  // Every field a request could use to change what is stored
  const tamper = (box) => ({
    ...box,
    proposedObstructs: !RECORD.annotationList.find((e) => e.id === box.id)?.proposedObstructs,
    obstructionProbability: 0.5,
    proposalShown: !(box.onSidewalk === true),
    initialState: { comment: "x", mark: rect(0, 0, 5, 5), proposedObstructs: false, obstructionProbability: 0.01 },
  });

  async function submit(body, { role = "user" } = {}) {
    const mocks = setupMocks({ userRole: role });
    mocks.imageCol.findOne.mockResolvedValue(RECORD);
    const res = createMockRes();
    await handler(createMockReq({ body: { ...validBody, ...body } }), res);
    const $set = mocks.annotationsCol.updateOne.mock.calls[0]?.[1].$set;
    return { res, $set };
  }
  const summary = (boxes) => boxes.map((b) => ({
    id: b.id,
    proposedObstructs: b.initialState?.proposedObstructs,
    obstructionProbability: b.initialState?.obstructionProbability,
    proposalShown: b.proposalShown,
  }));
  const EXPECTED = [
    { id: "c1", proposedObstructs: true, obstructionProbability: 0.74, proposalShown: true },
    // Off the path: Question 2 never showed
    { id: "c2", proposedObstructs: false, obstructionProbability: 0.11, proposalShown: false },
    // Not an object: no sidewalk answer
    { id: "c3", proposedObstructs: true, obstructionProbability: 0.4, proposalShown: false },
    // No proposal on the record
    { id: "c4", proposedObstructs: undefined, obstructionProbability: undefined, proposalShown: false },
  ];

  it("stores initialState.proposedObstructs, obstructionProbability and proposalShown from the record", async () => {
    const { res, $set } = await submit({ selectedObjectsID: BOXES, newObjects: [DRAWN] });
    expect(res._status).toBe(200);
    expect(summary($set.selectedObjectsID)).toEqual(EXPECTED);
    expect($set.selectedObjectsID[0].initialState).toEqual({ comment: "tree", mark: rect(100, 100, 80, 200), proposedObstructs: true, obstructionProbability: 0.74 });
    expect($set.selectedObjectsID[3].initialState).toEqual({ comment: "tree", mark: rect(900, 600, 40, 80) });
    // A drawn box: none shown
    expect($set.newObjects[0].proposalShown).toBe(false);
    expect($set.newObjects[0]).not.toHaveProperty("initialState");
  });

  it("stores the same whatever a tampered body says", async () => {
    const { res, $set } = await submit({
      selectedObjectsID: BOXES.map(tamper),
      newObjects: [{ ...DRAWN, proposedObstructs: true, obstructionProbability: 0.9, proposalShown: true }],
    });
    expect(res._status).toBe(200);
    expect(summary($set.selectedObjectsID)).toEqual(EXPECTED);
    for (const box of [...$set.selectedObjectsID, ...$set.newObjects]) {
      expect(box).not.toHaveProperty("proposedObstructs");
      expect(box).not.toHaveProperty("obstructionProbability");
    }
    expect($set.newObjects[0].proposalShown).toBe(false);
  });

  it("logs each suggestion's proposal and whether it was shown from the record, over tampered values", async () => {
    const entry = (id, extra = {}) => ({ id, confidence: 0.99, disposition: "accepted", obstructs: false, proposedObstructs: true, proposalShown: true, ...extra });
    const telemetry = { suggestionConfidences: [entry("c1"), entry("c2", { disposition: "off_sidewalk" }), entry("c3", { disposition: "removed" }), entry("c4", { proposedObstructs: false })] };
    await submit({ selectedObjectsID: BOXES.map(tamper), newObjects: [DRAWN], telemetry });
    const logged = logTelemetryEvent.mock.calls[0][0].suggestionConfidences;
    expect(logged.map((e) => [e.id, e.proposedObstructs, e.proposalShown])).toEqual([
      ["c1", true, true],
      ["c2", false, false],
      ["c3", true, false],
      ["c4", null, false],
    ]);
  });

  it("stores the record's proposal for an annotator, never shown", async () => {
    const body = {
      imageID: 42,
      currentAnnotationCount: 1,
      selectedObjectsID: RECORD.annotationList.map((e) => ({
        id: e.id, editable: false, selected: true, isRejected: false, comment: e.comment, obstructs: false, onSidewalk: true, mark: e.mark,
      })),
      newObjects: [],
    };
    const { res, $set } = await submit(body, { role: "annotator" });
    expect(res._status).toBe(200);
    expect($set.selectedObjectsID.map((b) => b.proposalShown)).toEqual([false, false, false, false]);
    expect($set.selectedObjectsID[0].initialState.proposedObstructs).toBe(true);
  });
});

// The suggestion threshold τ is a setting: the server checks with the
// session's, never one the client sends
describe("POST /api/annotationSubmit suggestion threshold", () => {
  // A third suggestion at confidence 0.4: shown under τ 0.3, hidden under 0.5
  const IMAGE = {
    ...ANNOTATOR_IMAGE,
    annotationList: [...ANNOTATOR_IMAGE.annotationList, { id: "p3", comment: "bench", confidence: 0.4, mark: rect(800, 100, 60, 60) }],
  };
  const MISSING = "Every suggested box must be kept or marked not an object.";

  async function submit({ sessionTau, storedTau, body = annotatorBody() } = {}) {
    const mocks = setupMocks({ userRole: "annotator" });
    mocks.imageCol.findOne.mockResolvedValue(IMAGE);
    mocks.sessionsCol.findOne.mockResolvedValue({
      userId: MOCK_USER_ID, status: "active", imageIDs: [],
      ...(sessionTau === undefined ? {} : { tau: sessionTau }),
    });
    const settings = createMockCollection({
      findOne: vi.fn().mockResolvedValue(storedTau === undefined ? null : { _id: "tau", value: storedTau }),
    });
    const others = mocks.db.collection.getMockImplementation();
    mocks.db.collection.mockImplementation((name) => (name === "settings" ? settings : others(name)));
    const res = createMockRes();
    await handler(createMockReq({ body }), res);
    return { mocks, res, settings };
  }

  it("requires the suggestions at or above the session's τ", async () => {
    const { res, mocks } = await submit({ sessionTau: 0.3 });
    expect(res._status).toBe(422);
    expect(res._json.message).toBe(MISSING);
    expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
  });

  it("lets the suggestions below the session's τ be missing", async () => {
    const { res } = await submit({ sessionTau: 0.5, storedTau: 0.3 });
    expect(res._status).toBe(200);
  });

  it("uses the session's τ even when the client sends another", async () => {
    const body = { ...annotatorBody(), tau: 0.9, tauThreshold: 0.9, telemetry: { tauThreshold: 0.9 } };
    const { res } = await submit({ sessionTau: 0.3, body });
    expect(res._status).toBe(422);
    expect(res._json.message).toBe(MISSING);
  });

  it("uses the stored τ for a session that has none, and 0.5 when none is stored", async () => {
    expect((await submit({ storedTau: 0.3 })).res._status).toBe(422);
    vi.clearAllMocks();
    expect((await submit({})).res._status).toBe(200);
  });

  it("logs the server's τ as tauThreshold, over the client's", async () => {
    await submit({ sessionTau: 0.5, body: { ...annotatorBody(), telemetry: { tauThreshold: 0.1, imageDurationMs: 4000 } } });
    expect(logTelemetryEvent.mock.calls[0][0]).toMatchObject({ event: "IMAGE_SUBMITTED", tauThreshold: 0.5, imageDurationMs: 4000 });
  });

  it("logs the contributor's session τ too", async () => {
    const mocks = setupMocks();
    mocks.sessionsCol.findOne.mockResolvedValue({ userId: MOCK_USER_ID, status: "active", imageIDs: [], tau: 0.38 });
    await handler(createMockReq({ body: { ...validBody, telemetry: { tauThreshold: 0.5 } } }), createMockRes());
    expect(logTelemetryEvent.mock.calls[0][0].tauThreshold).toBe(0.38);
  });
});

describe("POST /api/annotationSubmit email verification", () => {
  it("refuses a contributor whose address is not confirmed, before validating or writing anything", async () => {
    const mocks = setupMocks();
    mocks.usersCol.findOne.mockResolvedValue({ role: "user", emailVerifiedAt: null });
    const res = createMockRes();
    await handler(createMockReq({ body: validBody }), res);
    expect(res._status).toBe(403);
    expect(res._json.code).toBe("EMAIL_NOT_VERIFIED");
    expect(mocks.sessionsCol.findOne).not.toHaveBeenCalled();
    expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
  });

  it("never refuses an annotator, confirmed or not", async () => {
    const mocks = setupMocks({ userRole: "annotator" });
    mocks.usersCol.findOne.mockResolvedValue({ role: "annotator", emailVerifiedAt: null });
    const res = createMockRes();
    await handler(createMockReq({ body: validBody }), res);
    expect(res._status).not.toBe(403);
  });

  it("reads the role and the confirmation together from the database", async () => {
    const mocks = setupMocks();
    await handler(createMockReq({ body: validBody }), createMockRes());
    expect(mocks.usersCol.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: expect.anything() }),
      { projection: { role: 1, emailVerifiedAt: 1 } }
    );
  });
});

// A photo sent again in the same session is IMAGE_RESUBMITTED, and the stored
// position never passes the next unfinished photo
describe("POST /api/annotationSubmit, a photo sent again", () => {
  const telemetry = { imageDurationMs: 1200, msObjectStep: 900, tourOpens: 1, msTourOpen: 6000, suggestionConfidences: [{ id: "c1", confidence: 0.5, disposition: "accepted" }] };
  // A five-photo session, photo 42 the second, photos before `sent` already sent
  function sessionBefore(sentIds) {
    return { imageIDs: ["i1", "i2", "i3", "i4", "i5"], completedImageIDs: sentIds, totalCount: 5 };
  }
  async function submit({ before, count = 3 } = {}) {
    const mocks = setupMocks();
    mocks.sessionsCol.findOneAndUpdate = vi.fn().mockResolvedValue(before);
    const res = createMockRes();
    await handler(createMockReq({ body: { ...validBody, currentAnnotationCount: count, telemetry } }), res);
    return { mocks, res, logged: logTelemetryEvent.mock.calls[0]?.[0] };
  }
  const storedPosition = (mocks) => mocks.sessionsCol.updateOne.mock.calls.find(([, u]) => u.$set && "currentCount" in u.$set)?.[1].$set.currentCount;

  it("adds the photo and reads the session as it was before, in one update", async () => {
    const { mocks } = await submit({ before: sessionBefore([7]) });
    expect(mocks.sessionsCol.findOneAndUpdate).toHaveBeenCalledWith(
      // This session, never one started since
      { _id: "session-1", status: "active" },
      { $addToSet: { completedImageIDs: 42 } },
      { returnDocument: "before", projection: { completedImageIDs: 1, imageIDs: 1, totalCount: 1 } }
    );
  });

  it("logs a first send as IMAGE_SUBMITTED", async () => {
    const { res, logged } = await submit({ before: sessionBefore([7]) });
    expect(res._status).toBe(200);
    expect(logged.event).toBe("IMAGE_SUBMITTED");
  });

  it("logs a second send of the same photo as IMAGE_RESUBMITTED with the same payload, ids compared as text", async () => {
    const first = (await submit({ before: sessionBefore([7]) })).logged;
    vi.clearAllMocks();
    const { res, logged } = await submit({ before: sessionBefore([7, "42"]) });
    expect(res._status).toBe(200);
    expect(logged.event).toBe("IMAGE_RESUBMITTED");
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- only the name differs
    const { event: a, ...restFirst } = first;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- only the name differs
    const { event: b, ...restSecond } = logged;
    expect(restSecond).toEqual(restFirst);
    // The tour's fields with the other timing
    expect(logged).toMatchObject({ imageDurationMs: 1200, msObjectStep: 900, tourOpens: 1, msTourOpen: 6000, imageID: 42, tauThreshold: expect.any(Number), cumulativeAnnotationsToDate: 5 });
  });

  // The session was stopped or finished between the check and the save
  async function submitAsItEnds(completedImageIDs) {
    const mocks = setupMocks();
    mocks.sessionsCol.findOneAndUpdate.mockResolvedValue(null);
    mocks.sessionsCol.findOne
      .mockResolvedValueOnce({ _id: "session-1", userId: MOCK_USER_ID, status: "active", imageIDs: [] })
      .mockResolvedValueOnce({ _id: "session-1", completedImageIDs });
    const res = createMockRes();
    await handler(createMockReq({ body: { ...validBody, currentAnnotationCount: 3, telemetry } }), res);
    return { mocks, res, logged: logTelemetryEvent.mock.calls[0]?.[0] };
  }

  it("refuses a new photo when its session ended meanwhile, and leaves no answer without a session", async () => {
    const { mocks, res, logged } = await submitAsItEnds([7]);
    expect(res._status).toBe(409);
    expect(res._json.code).toBe("NO_ACTIVE_SESSION");
    expect(mocks.annotationsCol.deleteOne).toHaveBeenCalledWith({ userId: MOCK_USER_ID, imageID: 42, status: "pending" });
    expect(logged).toBeUndefined();
  });

  it("keeps a photo sent again as its session ended, finished like the rest", async () => {
    const { mocks, res, logged } = await submitAsItEnds([7, 42]);
    expect(res._status).toBe(200);
    expect(mocks.annotationsCol.deleteOne).not.toHaveBeenCalled();
    expect(mocks.annotationsCol.updateMany).toHaveBeenCalledWith(
      { userId: MOCK_USER_ID, status: "pending", imageID: { $in: [42] } },
      { $set: { status: "completed" } }
    );
    expect(logged.event).toBe("IMAGE_RESUBMITTED");
    expect(storedPosition(mocks)).toBeUndefined();
  });

  it("replaces the annotation either way", async () => {
    for (const before of [sessionBefore([7]), sessionBefore([7, 42])]) {
      vi.clearAllMocks();
      const { mocks } = await submit({ before });
      expect(mocks.annotationsCol.updateOne).toHaveBeenCalledWith({ imageID: 42, userId: MOCK_USER_ID }, expect.any(Object), { upsert: true });
    }
  });

  it("stores the position asked for up to the next unfinished photo, counting the photo just sent", async () => {
    // Photos 7 and 42 sent after this one: the next unfinished is the third
    expect(storedPosition((await submit({ before: sessionBefore([7]), count: 3 })).mocks)).toBe(3);
    vi.clearAllMocks();
    expect(storedPosition((await submit({ before: sessionBefore([7]), count: 5 })).mocks)).toBe(3);
    vi.clearAllMocks();
    // A resend going back: passes through
    expect(storedPosition((await submit({ before: sessionBefore([7, 42, 8]), count: 1 })).mocks)).toBe(1);
    vi.clearAllMocks();
    // A resend does not count the photo twice
    expect(storedPosition((await submit({ before: sessionBefore([7, 42]), count: 5 })).mocks)).toBe(3);
  });

  it("stores the finished screen after the last photo", async () => {
    const { mocks } = await submit({ before: sessionBefore([1, 2, 3, 4]), count: 6 });
    expect(storedPosition(mocks)).toBe(6);
  });
});

// Step 1 (hasSidewalk), Step 3's six questions, and a path's boxes with no
// sidewalk answer
describe("POST /api/annotationSubmit, Step 1 and Step 3", () => {
  const PATH_SCENE = { sidewalkWidth: null, overallAccessibility: 4, surfaceEvenness: 2, surfaceType: null, surfaceCondition: null, roadBarrier: null };
  const pathBody = {
    ...validBody,
    hasSidewalk: false,
    sceneLevel: PATH_SCENE,
    selectedObjectsID: [{ ...BOX, id: "c1", obstructs: true, severity: 3 }],
    newObjects: [{ ...BOX, obstructs: false }],
  };
  const send = async (body) => {
    const mocks = setupMocks();
    const res = createMockRes();
    await handler(createMockReq({ body }), res);
    const call = mocks.annotationsCol.updateOne.mock.calls[0];
    return { res, mocks, $set: call ? call[1].$set : null };
  };

  it("stores a sidewalk's hasSidewalk and its six answers", async () => {
    const { res, $set } = await send(validBody);
    expect(res._status).toBe(200);
    expect($set.hasSidewalk).toBe(true);
    expect($set.sceneLevel).toEqual(validBody.sceneLevel);
    expect(Object.keys($set.sceneLevel)).toEqual(["sidewalkWidth", "overallAccessibility", "surfaceEvenness", "surfaceType", "surfaceCondition", "roadBarrier"]);
  });

  it("stores a path's two answers with the four others null, and its boxes without onSidewalk", async () => {
    const { res, $set } = await send({ ...pathBody, sceneLevel: { overallAccessibility: 4, surfaceEvenness: 2 } });
    expect(res._status).toBe(200);
    expect($set.hasSidewalk).toBe(false);
    expect($set.sceneLevel).toEqual(PATH_SCENE);
    expect($set.selectedObjectsID[0]).not.toHaveProperty("onSidewalk");
    expect($set.newObjects[0]).not.toHaveProperty("onSidewalk");
  });

  it("stores the normalised answers, not the request's", async () => {
    const { $set } = await send({ ...validBody, sceneLevel: { ...validBody.sceneLevel, overallAccessibility: "4" } });
    expect($set.sceneLevel.overallAccessibility).toBe(4);
  });

  it("refuses a contributor's body with no Step 1 answer, asking for a reload", async () => {
    for (const hasSidewalk of [undefined, null, "true", 1]) {
      const { res, $set } = await send({ ...validBody, hasSidewalk });
      expect(res._status).toBe(422);
      expect(res._json.message).toBe("IMPRINT was updated. Please reload the page to see the new questions.");
      expect($set).toBeNull();
    }
  });

  it("refuses walkability, no_sidewalk, a missing key, a sidewalk-only answer on a path, a string roadBarrier and an unknown surfaceType", async () => {
    const refused = [
      { ...validBody, sceneLevel: { ...validBody.sceneLevel, walkability: 2 } },
      { ...validBody, sceneLevel: { ...validBody.sceneLevel, sidewalkWidth: "no_sidewalk" } },
      { ...validBody, sceneLevel: { ...validBody.sceneLevel, surfaceEvenness: null } },
      { ...pathBody, sceneLevel: { ...PATH_SCENE, roadBarrier: false } },
      { ...pathBody, sceneLevel: { ...PATH_SCENE, sidewalkWidth: "one_person" } },
      { ...validBody, sceneLevel: { ...validBody.sceneLevel, roadBarrier: "true" } },
      { ...validBody, sceneLevel: { ...validBody.sceneLevel, surfaceType: "marble" } },
    ];
    for (const body of refused) {
      const { res, $set } = await send(body);
      expect(res._status).toBe(422);
      expect($set).toBeNull();
    }
  });

  // Evenness is Sloped (2) or Flat (3). Uneven (1) stays in stored rows only.
  it("stores Evenness 2 and 3, \"3\" as text as 3, and refuses 1 with nothing stored", async () => {
    for (const v of [2, 3]) {
      const { res, $set } = await send({ ...validBody, sceneLevel: { ...validBody.sceneLevel, surfaceEvenness: v } });
      expect(res._status).toBe(200);
      expect($set.sceneLevel.surfaceEvenness).toBe(v);
    }
    const asText = await send({ ...validBody, sceneLevel: { ...validBody.sceneLevel, surfaceEvenness: "3" } });
    expect(asText.res._status).toBe(200);
    expect(asText.$set.sceneLevel.surfaceEvenness).toBe(3);
    for (const body of [{ ...validBody, sceneLevel: { ...validBody.sceneLevel, surfaceEvenness: 1 } }, { ...pathBody, sceneLevel: { ...PATH_SCENE, surfaceEvenness: 1 } }]) {
      const { res, $set } = await send(body);
      expect(res._status).toBe(422);
      expect(res._json.message).toBe("sceneLevel.surfaceEvenness must be 2 (Sloped) or 3 (Flat).");
      expect($set).toBeNull();
    }
  });

  it("refuses a path's box with a sidewalk answer", async () => {
    const { res, $set } = await send({ ...pathBody, newObjects: [{ ...BOX, onSidewalk: true, obstructs: false }] });
    expect(res._status).toBe(422);
    expect(res._json.message).toBe("With only a path, objects have no sidewalk answer.");
    expect($set).toBeNull();
  });

  it("still refuses a sidewalk's box without a sidewalk answer", async () => {
    const { res } = await send({ ...validBody, newObjects: [{ ...BOX, obstructs: false }] });
    expect(res._status).toBe(422);
  });

  it("logs hasSidewalk with IMAGE_SUBMITTED, from the checked body", async () => {
    await send({ ...pathBody, telemetry: { imageDurationMs: 5000, hasSidewalk: true } });
    expect(logTelemetryEvent.mock.calls[0][0]).toMatchObject({ event: "IMAGE_SUBMITTED", hasSidewalk: false });
    vi.clearAllMocks();
    await send({ ...validBody, telemetry: { imageDurationMs: 5000 } });
    expect(logTelemetryEvent.mock.calls[0][0]).toMatchObject({ event: "IMAGE_SUBMITTED", hasSidewalk: true });
  });

  it("records proposalShown for a path's suggestion proposed to obstruct", async () => {
    const mocks = setupMocks();
    mocks.imageCol.findOne.mockResolvedValue({ city: "makati", annotationList: [{ ...CONTRIBUTOR_SUGGESTIONS[0], proposedObstructs: true }] });
    const res = createMockRes();
    await handler(createMockReq({ body: pathBody }), res);
    expect(res._status).toBe(200);
    expect(mocks.annotationsCol.updateOne.mock.calls[0][1].$set.selectedObjectsID[0].proposalShown).toBe(true);
  });
});

// A photo answered on suggestions that have since been updated is refused, so
// no answer is stored under a model its contributor was not shown
describe("POST /api/annotationSubmit, a photo whose suggestions were updated", () => {
  const RECORD = { city: "makati", width: 1280, height: 960, modelVersion: "v1-xgboost", annotationList: CONTRIBUTOR_SUGGESTIONS };

  async function submit({ role = "user", image = RECORD, body = validBody } = {}) {
    const mocks = setupMocks({ userRole: role });
    mocks.imageCol.findOne.mockResolvedValue(image);
    const res = createMockRes();
    await handler(createMockReq({ body: { ...body, telemetry: { imageDurationMs: 4000 } } }), res);
    return { mocks, res };
  }

  const sessionWrites = (mocks) => [
    ...mocks.sessionsCol.updateOne.mock.calls,
    ...mocks.sessionsCol.findOneAndUpdate.mock.calls,
    ...mocks.sessionsCol.updateMany.mock.calls,
  ];

  it("saves a contributor's answer given on the record's model", async () => {
    const { mocks, res } = await submit({ body: { ...validBody, modelVersion: "v1-xgboost" } });
    expect(res._status).toBe(200);
    expect(mocks.annotationsCol.updateOne.mock.calls[0][1].$set.servedModelVersion).toBe("v1-xgboost");
  });

  it("refuses with 409 MODEL_UPDATED an answer given on another model, saves nothing, logs it and leaves the session", async () => {
    const date = new Date("2026-11-19T08:00:00Z");
    vi.useFakeTimers({ now: date, toFake: ["Date"] });
    try {
      const { mocks, res } = await submit({ body: { ...validBody, modelVersion: "v0-mapillary" } });
      expect(res._status).toBe(409);
      expect(res._json.code).toBe("MODEL_UPDATED");
      expect(mocks.annotationsCol.updateOne).not.toHaveBeenCalled();
      expect(sessionWrites(mocks)).toEqual([]);
      expect(logTelemetryEvent).toHaveBeenCalledTimes(1);
      expect(logTelemetryEvent).toHaveBeenCalledWith({
        event: "SUBMIT_REFUSED_MODEL_UPDATED",
        userId: MOCK_USER_ID,
        username: "testuser",
        imageID: 42,
        shownModelVersion: "v0-mapillary",
        currentModelVersion: "v1-xgboost",
        timestamp: date,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("compares a record with no modelVersion as the default model", async () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- left out on purpose
    const { modelVersion, ...unversioned } = RECORD;
    expect((await submit({ image: unversioned, body: { ...validBody, modelVersion: "v0-mapillary" } })).res._status).toBe(200);
    const refused = await submit({ image: unversioned, body: { ...validBody, modelVersion: "v1-xgboost" } });
    expect(refused.res._status).toBe(409);
    expect(logTelemetryEvent.mock.calls.at(-1)[0]).toMatchObject({ shownModelVersion: "v1-xgboost", currentModelVersion: "v0-mapillary" });
  });

  it("saves an answer with no modelVersion as before, from a page loaded before the check", async () => {
    const { mocks, res } = await submit({ body: validBody });
    expect(res._status).toBe(200);
    expect(mocks.annotationsCol.updateOne).toHaveBeenCalledTimes(1);
    expect(logTelemetryEvent.mock.calls[0][0].event).toBe("IMAGE_SUBMITTED");
  });

  it("never refuses an annotator for it", async () => {
    const image = { ...ANNOTATOR_IMAGE, modelVersion: "v1-xgboost" };
    const { mocks, res } = await submit({ role: "annotator", image, body: { ...annotatorBody(), modelVersion: "v0-mapillary" } });
    expect(res._status).toBe(200);
    expect(mocks.annotationsCol.updateOne).toHaveBeenCalledTimes(1);
    expect(logTelemetryEvent.mock.calls.map((c) => c[0].event)).not.toContain("SUBMIT_REFUSED_MODEL_UPDATED");
  });
});

describe("POST /api/annotationSubmit imageID", () => {
  it.each([[{ $gt: 0 }], [[1, 2]], [true]])("refuses %j, which could match a different photo", async (imageID) => {
    getServerSession.mockResolvedValue(mockAuthSession());
    const db = createMockDb();
    connectToDatabase.mockResolvedValue({ db });
    const res = createMockRes();
    await handler(createMockReq({ body: { imageID } }), res);
    expect(res._status).toBe(400);
    expect(db.collection).not.toHaveBeenCalled();
  });
});
