import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth/[...nextauth]";
import { logTelemetryEvent } from "@/util/telemetryLogger";
import { normalizeCityName } from "@/util/cities";
import { ObjectId } from "mongodb";
import {
  ALLOWED_SESSION_SIZES,
  ANNOTATOR_SESSION_SIZES,
  ensureModelVersion as ensureModelVersionUtil,
  calculateReferenceCount,
  canServeImage,
  REFERENCE_MATCH,
  ANNOTATOR_MODEL_DEV_MATCH,
  CONTRIBUTOR_DEPLOYMENT_MATCH,
  toClientImage,
  annotatorModelDevFirst,
  toModelDevCandidates,
  pickAnnotatorModelDev,
  leastAnnotatedPipeline,
  withRecordProposal,
  reachedCountOf,
} from "@/util/validators/annotationGet";
import { SCENE_SCALE, toCurrentScale } from "@/util/validators/sceneScale.mjs";
import { needsEmailVerification, EMAIL_NOT_VERIFIED_RESPONSE } from "@/util/validators/emailVerification.mjs";
import { readTau, sessionTau } from "@/util/validators/tauSetting.mjs";
import { serverTimer } from "@/util/serverTiming";
import { capPosition, completedCount as sentCount } from "@/util/validators/sessionPosition";

/**
 * POST /api/annotationGet — gives the annotate page a batch of images to work
 * through.
 *
 * Called in two ways, told apart by whether the request carries a count:
 *
 *   {}                            "is anything already in progress?" Used by
 *                                 the navbar and dashboard to decide whether to
 *                                 offer Resume. Never creates a session.
 *   { annotationTotalCount: 10 }  "start a new batch of this size"
 *
 * A contributor has at most one active session, and an existing one always
 * wins — the requested count is ignored until the current batch is finished or
 * abandoned.
 *
 * Because the images and the progress position are stored server-side, a
 * session survives signing out or moving to another computer.
 *
 * Who sees what (Step 5, decided 30 Sep 2026):
 *   annotators    reference images first, then model-development images
 *                 (poolStatus "model_dev": the training, validation and test data),
 *                 the ones no annotator has done before any image twice, with no
 *                 city shares (S14, 28 Oct 2026, see drawAnnotatorModelDev)
 *   contributors  deployment images (poolStatus "served", not reference) with
 *                 reference images mixed in at one in eight
 *   nobody        reserve images (poolStatus "reserve") until promoted
 * Annotators see the pre-annotation suggestions on every image they are served,
 * reference images included (decided 1 Oct 2026; until then reference images
 * were served to annotators with no suggestions).
 * Contributors must never be served a model-development image (Chapter 4,
 * Datasets and Splits), so every new session is also checked image by image
 * with canServeImage after the draw.
 *
 * A contributor whose email address is not confirmed gets 403 { code:
 * "EMAIL_NOT_VERIFIED" } for both kinds of call (S9), read from the database on
 * every request. Annotators and admins are never refused.
 *
 * S16 (3 Nov 2026), after the first pilot sessions found a session slow to
 * start: the answers carry a Server-Timing header (auth, check, draw,
 * prepare, save; durations only), every draw sorts ids rather than whole
 * records (leastAnnotatedPipeline), and the reads that do not depend on each
 * other run together. Which images can be drawn, and what is saved, is
 * unchanged.
 */

function ensureModelVersion(imgRecords) {
  ensureModelVersionUtil(imgRecords);
}

async function mergeUserAnnotations(db, userId, imgRecords) {
  const imageNumberIDs = imgRecords.map((img) => img.imageID);

  const userAnnotations = await db
    .collection("annotations")
    .find({ userId, imageID: { $in: imageNumberIDs } })
    .toArray();

  const byImageID = new Map(userAnnotations.map((a) => [a.imageID, a]));

  for (const img of imgRecords) {
    const annotation = byImageID.get(img.imageID);
    if (!annotation) continue;

    // Their edits win over the original suggestion of the same id, with the
    // record's proposal (S3)
    const edits = new Map(
      (annotation.selectedObjectsID || []).map((box) => [box.id, box])
    );

    img.annotationList = [
      ...(img.annotationList || []).map((box) => (edits.has(box.id) ? withRecordProposal(edits.get(box.id), box) : box)),
      ...(annotation.newObjects || []),
    ];
    img.userSliderValue = annotation.accessibilityRating;
    img.userPavementType = annotation.pavementType;
    // On the scale where higher is better (22 Oct 2026), and marked so, so
    // the tool does not turn it round again
    img.userSceneLevel = toCurrentScale(annotation.sceneLevel, annotation.sceneScale);
    img.userSceneScale = SCENE_SCALE;
    // Contributors' Step 1 (S15), restored with the other answers
    img.userHasSidewalk = annotation.hasSidewalk ?? null;
    // The annotator's sidewalk outline (6 Oct 2026), so Previous and resumed
    // sessions restore it
    img.userSidewalkMask = annotation.sidewalkMask ?? null;
  }

  return imgRecords;
}

/**
 * The model-development part of a new annotator session (S14, 28 Oct 2026).
 * The earlier draw gave every city a share of each session, so finished cities
 * handed out images a second and third time while 187 images nobody had done
 * waited in the big cities. Now the images no annotator has completed come
 * first, those open in nobody else's session before those that are, then the
 * least-done (pickAnnotatorModelDev has the order).
 *
 * "Done" is read from the annotators' completed annotations, not from
 * annotationCount, which only moves when a session completes. "Open" is
 * another user's active session: the annotator's own would have been resumed.
 */
async function drawAnnotatorModelDev(db, userId, completedImageIDs, requested) {
  if (requested <= 0) return [];

  const images = await db
    .collection("Image")
    .find(
      { ...ANNOTATOR_MODEL_DEV_MATCH, imageID: { $nin: completedImageIDs } },
      { projection: { _id: 1, imageID: 1 } }
    )
    .toArray();
  if (images.length === 0) return [];

  const doneRows = await db
    .collection("annotations")
    .aggregate([
      {
        $match: {
          source: "annotator",
          status: "completed",
          imageID: { $in: images.map((img) => img.imageID) },
        },
      },
      { $group: { _id: "$imageID", count: { $sum: 1 } } },
    ])
    .toArray();

  const openSessions = await db
    .collection("sessions")
    .find({ status: "active", userId: { $ne: userId } }, { projection: { imageIDs: 1 } })
    .toArray();

  const picked = pickAnnotatorModelDev({
    candidates: toModelDevCandidates({
      images,
      doneCounts: new Map(doneRows.map((row) => [row._id, row.count])),
      openImageIds: openSessions.flatMap((s) => s.imageIDs || []),
      completedImageIDs,
    }),
    requested,
  });
  if (picked.length === 0) return [];

  // The candidates carry only their ids, so the chosen ones are read in full
  const full = await db
    .collection("Image")
    .find({ _id: { $in: picked.map((img) => img._id) } })
    .toArray();
  // Keep the draw's random order: find() returns storage order, roughly by city and frame
  const byId = new Map(full.map((img) => [String(img._id), img]));
  return picked.map((img) => byId.get(String(img._id))).filter(Boolean);
}

const handler = async (req, res) => {
  // Guard inverted so the happy path is not nested, matching publicStats.js.
  if (req.method !== "POST") {
    // Without this the request just hangs until the platform times it out
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }

  // Every await below talks to Mongo, and this was the one route in the API
  // without a top-level catch: a dropped connection surfaced as an unhandled
  // rejection with nothing logged, where every sibling returns a 500.
  try {
    const timer = serverTimer();
    const sendTiming = () => res.setHeader("Server-Timing", timer.header());
    const session = await getServerSession(req, res, authOptions);

    if (!session || !session.user?._id) {
      return res.status(401).json({ message: "Unauthorized: Please log in." });
    }

    const { db } = await connectToDatabase();
    const userId = session.user._id;
    const username = session.user.username;

    const { annotationTotalCount } = req.body;
    const user = await db.collection("users").findOne({ _id: new ObjectId(userId) });
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    // Email verification before annotation (S9)
    if (needsEmailVerification(user)) {
      return res.status(403).json(EMAIL_NOT_VERIFIED_RESPONSE);
    }
    // Returned with every successful response so the annotation tool can hide
    // the scene step and severity for annotators (decided 3 Oct 2026).
    const isAnnotator = user.role === "annotator";
    // The one-time line saying where the tour is (S30, 14 Nov 2026): on a
    // contributor's first real session after the tour moved there, until
    // tourHintSeen records it. With real sessions only, not the picker's list.
    const showTourHint = !isAnnotator && !user.tourHintSeenAt;
    const allowedSizes = isAnnotator ? ANNOTATOR_SESSION_SIZES : ALLOWED_SESSION_SIZES;
    timer.mark("auth");

    // Answers with the session already in progress
    const sendExisting = async (existingSession) => {
      const imgRecords = await db
        .collection("Image")
        .find({ _id: { $in: existingSession.imageIDs } })
        .toArray();

      // $in gives no ordering guarantee, but the client walks this array by
      // index — "Sidewalk #3" has to be the same image every time they reload.
      // Reorder to match the sequence stored on the session.
      const sortedImgRecords = existingSession.imageIDs
        .map((id) => imgRecords.find((img) => img._id.toString() === id.toString()))
        .filter((img) => img !== undefined);
      timer.mark("check");

      ensureModelVersion(sortedImgRecords);

      // The two reads do not depend on each other
      const [, tau] = await Promise.all([
        mergeUserAnnotations(db, userId, sortedImgRecords),
        sessionTau(db, existingSession),
      ]);
      timer.mark("prepare");

      const completedCount = existingSession.completedImageIDs
        ? existingSession.completedImageIDs.length
        : 0;

      // Prefer the explicitly saved position — someone who clicked Previous is
      // sitting on an image they've already submitted, so counting completions
      // would jump them forward again. Falling back to "one past the last
      // completed" covers sessions saved before currentCount was tracked.
      // Never past the next unfinished photo (S20, 7 Nov 2026), also for a
      // position stored before the server capped it, or a furthest reached
      // from photos sent out of order by a hand-made request
      const cap = (n) => capPosition(n, { total: sortedImgRecords.length, completedCount: sentCount(existingSession) });
      const currentCount = cap(existingSession.currentCount
        || Math.min(completedCount + 1, existingSession.totalCount));

      // referenceGroundTruth (other annotators' answers, the contributors'
      // answer key) never leaves the server (6 Oct 2026, both roles), nor
      // step3AnnotationList (S1)
      // The suggestion threshold the session started with (S2), or the
      // stored one for a session from before 29 Oct 2026
      sendTiming();
      return res.json({
        imgRecords: sortedImgRecords.map(toClientImage),
        isExistingSession: true,
        currentCount: currentCount,
        // The furthest image reached (6 Nov 2026), for the progress strip
        reachedCount: cap(reachedCountOf(
          sortedImgRecords.map((img) => img.imageID),
          existingSession.completedImageIDs,
          currentCount,
          sortedImgRecords.length
        )),
        isAnnotator,
        tau,
        showTourHint,
      });
    };

    // 1. Check for an existing active session
    const existingSession = await db.collection("sessions").findOne({
      userId: userId,
      status: "active",
    });

    if (existingSession) return await sendExisting(existingSession);

    timer.mark("check");

    // 2. No active session, create a new one
    if (!annotationTotalCount) {
      // sessionSizes tells the batch-size picker which counts this person may
      // choose: annotators and contributors have different lists.
      sendTiming();
      return res.json({
        imgRecords: [],
        message: "No active session found and no count provided.",
        sessionSizes: allowedSizes,
        isAnnotator,
      });
    }

    if (!allowedSizes.includes(annotationTotalCount)) {
      return res.status(400).json({
        message: `Invalid session size. Choose one of: ${allowedSizes.join(", ")}.`,
      });
    }

    // Images this contributor has already completed — never re-serve them.
    // Read together with the images a contributor was served in earlier
    // sessions (below), since both need only the user's id.
    const completedRead = db
      .collection("annotations")
      .find({ userId, status: "completed" }, { projection: { imageID: 1 } })
      .toArray()
      .then((docs) => docs.map((d) => d.imageID));
    // Mix reference images into contributor sessions at one in eight. The
    // rate is held over the contributor's whole participation: the count
    // comes from every image they were served in earlier sessions, so short
    // sessions do not over- or under-sample reference images.
    const priorServedRead = isAnnotator ? Promise.resolve([]) : db
      .collection("sessions")
      .aggregate([
        { $match: { userId } },
        { $group: { _id: null, served: { $sum: { $size: { $ifNull: ["$imageIDs", []] } } } } },
      ])
      .toArray();
    const [completedImageIDs, priorServedResult] = await Promise.all([completedRead, priorServedRead]);

    let imgRecords;

    if (isAnnotator) {
      // Annotators complete all 150 reference images before moving on to
      // model-dev images. Both kinds keep their pre-annotation suggestions,
      // which annotators verify (decided 1 Oct 2026). Model-dev images carry
      // poolStatus "model_dev", which no contributor query matches. Since S14
      // (28 Oct 2026) the model-dev images nobody has done come before any
      // image twice and cities get no share: each annotator was asked for 200,
      // which covers all 1,002 only without repeats (drawAnnotatorModelDev).

      // Local testing only: ANNOTATOR_MODEL_DEV_FIRST=true skips the
      // reference images so the whole session is model-dev (see
      // annotatorModelDevFirst). Never applies in a production build.
      const modelDevFirst = annotatorModelDevFirst();
      if (modelDevFirst) {
        console.warn("annotationGet: ANNOTATOR_MODEL_DEV_FIRST is on, reference images skipped (local testing only)");
      }

      // 1. Draw incomplete reference images first
      const refImages = modelDevFirst ? [] : await db
        .collection("Image")
        .aggregate(leastAnnotatedPipeline({ ...REFERENCE_MATCH, imageID: { $nin: completedImageIDs } }, annotationTotalCount))
        .toArray();

      if (refImages.length >= annotationTotalCount) {
        // Enough reference images to fill the entire session
        imgRecords = refImages;
      } else {
        // 2. Fill the remainder with model-dev images nobody has done first
        const modelDevImages = await drawAnnotatorModelDev(
          db,
          userId,
          completedImageIDs,
          annotationTotalCount - refImages.length
        );

        imgRecords = [...refImages, ...modelDevImages];
      }

      // Shuffle so reference images are not clustered
      for (let i = imgRecords.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [imgRecords[i], imgRecords[j]] = [imgRecords[j], imgRecords[i]];
      }
    } else {
      // Mix reference images into contributor sessions at one in eight. These
      // are indistinguishable in the UI but let us measure contributor
      // reliability by comparing their answers to the annotator ground truth.
      // The images served in earlier sessions were read above.
      const priorServed = priorServedResult[0]?.served ?? 0;
      const refCount = calculateReferenceCount(annotationTotalCount, priorServed);
      const regularCount = annotationTotalCount - refCount;

      // $limit must be positive, so a session owed no reference image skips the query.
      const refImages = refCount === 0 ? [] : await db
        .collection("Image")
        .aggregate(leastAnnotatedPipeline({ ...REFERENCE_MATCH, imageID: { $nin: completedImageIDs } }, refCount))
        .toArray();

      // Profiles store display names; Image.city stores slugs.
      const targetCities = (user.frequentlyWalkedCities || [])
        .map(normalizeCityName)
        .filter(Boolean);

      // City-first draw: people judge streets they actually walk more accurately.
      const needed = regularCount + (refCount - refImages.length);
      let regularImages = await db
        .collection("Image")
        .aggregate(leastAnnotatedPipeline({
          city: { $in: targetCities },
          ...CONTRIBUTOR_DEPLOYMENT_MATCH,
          imageID: { $nin: completedImageIDs },
        }, needed))
        .toArray();

      if (regularImages.length < needed) {
        const remaining = needed - regularImages.length;
        const additional = await db
          .collection("Image")
          .aggregate(leastAnnotatedPipeline({
            city: { $nin: targetCities },
            ...CONTRIBUTOR_DEPLOYMENT_MATCH,
            imageID: { $nin: completedImageIDs },
          }, remaining))
          .toArray();

        regularImages = regularImages.concat(additional);
      }

      // Shuffle reference images into the regular batch so they're not
      // clustered at the start or end.
      imgRecords = [...regularImages, ...refImages];
      for (let i = imgRecords.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [imgRecords[i], imgRecords[j]] = [imgRecords[j], imgRecords[i]];
      }
    }

    // Last line of defence for the pool rules: drop any image this person may not
    // be served, whatever the queries above returned.
    const drawn = imgRecords.length;
    imgRecords = imgRecords.filter((img) => canServeImage(img, isAnnotator));
    if (imgRecords.length !== drawn) {
      console.error(
        `annotationGet: dropped ${drawn - imgRecords.length} image(s) outside the ${isAnnotator ? "annotator" : "contributor"} pool`
      );
    }
    timer.mark("draw");

    if (imgRecords.length === 0) {
      await logTelemetryEvent({
        event: "POOL_EXHAUSTION",
        userId,
        username,
        requestedCount: annotationTotalCount,
        availableImages: 0,
      });
      sendTiming();
      return res.json({
        imgRecords: [],
        poolExhausted: true,
        message: "You have annotated every available image. Thank you for your incredible contributions!",
        isAnnotator,
      });
    }

    const imageIDs = imgRecords.map((img) => img._id);

    ensureModelVersion(imgRecords);
    // The stored suggestion threshold (S2), kept on the session so the whole
    // batch shows the same suggestions and annotationSubmit checks the same.
    // Read together with the user's own annotations, which it does not need.
    const [, tau] = await Promise.all([
      mergeUserAnnotations(db, userId, imgRecords),
      readTau(db),
    ]);
    timer.mark("prepare");

    // Pinning the image list now is what lets the session resume: the same
    // batch comes back on reload instead of a fresh random draw.
    try {
      await db.collection("sessions").insertOne({
        userId: userId,
        username: username, // Denormalized so session exports are readable
        imageIDs: imageIDs,
        totalCount: annotationTotalCount,
        status: "active",
        createdAt: new Date(),
        tau,
      });
    } catch (error) {
      // Another tab started a session a moment earlier, and the database allows
      // one active session per person (uniq_active_session). Give that one back.
      const started = error?.code === 11000
        ? await db.collection("sessions").findOne({ userId, status: "active" })
        : null;
      if (!started) throw error;
      return await sendExisting(started);
    }

    // The three reads for SESSION_START, together, after the insert as before
    const [cumulativeSessionsToDate, lastSessionEnd, distinctActiveDaysResult] = await Promise.all([
      db
        .collection("sessions")
        .countDocuments({ userId, status: "completed" }),
      db
        .collection("telemetry_logs")
        .findOne(
          { userId, event: "SESSION_END" },
          { sort: { timestamp: -1 }, projection: { timestamp: 1 } }
        ),
      db
        .collection("telemetry_logs")
        .aggregate([
          // A day spent fixing photos already sent counts too (S20)
          { $match: { userId, event: { $in: ["IMAGE_SUBMITTED", "IMAGE_RESUBMITTED"] } } },
          { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$timestamp", timezone: "Asia/Manila" } } } },
          { $count: "count" },
        ])
        .toArray(),
    ]);

    await logTelemetryEvent({
      event: "SESSION_START",
      userId: userId,
      username: username,
      sessionTotalCount: annotationTotalCount,
      cumulativeSessionsToDate,
      sessionPositionInHistory: cumulativeSessionsToDate + 1,
      distinctActiveDays: distinctActiveDaysResult[0]?.count ?? 0,
      intervalSincePreviousSessionMs: lastSessionEnd
        ? Date.now() - new Date(lastSessionEnd.timestamp).getTime()
        : null,
    });
    timer.mark("save");

    sendTiming();
    res.json({
      imgRecords: imgRecords.map(toClientImage),
      isExistingSession: false,
      isAnnotator,
      tau,
      showTourHint,
    });
  } catch (error) {
    console.error("Database Error:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export default handler;
