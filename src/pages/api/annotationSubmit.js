import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { needsEmailVerification, EMAIL_NOT_VERIFIED_RESPONSE } from "@/util/validators/emailVerification.mjs";
import { authOptions } from "./auth/[...nextauth]";
import { logTelemetryEvent } from "@/util/telemetryLogger";
import { ObjectId } from "mongodb";
import { SCENE_SCALE } from "@/util/validators/sceneScale.mjs";
import { SESSION_CHANGED_CODES } from "@/util/validators/sessionSync";
import {
  validateSceneLevel,
  validateBoxes,
  cleanSeverities,
  isPresenceAnswer,
  RELOAD_FOR_NEW_QUESTIONS,
  normalizeAnnotatorSubmission,
  validateAnnotatorBoxes,
  normalizeSubmittedMarks,
  hasEmptyBox,
  applyRecordSuggestions,
  clearDrawnModelFields,
  withRecordConfidences,
} from "@/util/validators/annotationSubmit";
import { DEFAULT_MODEL_VERSION } from "@/util/validators/annotationGet";
import { filterAnnotationsByTau } from "@/util/validators/telemetryPayload";
import { capPosition, completedCount, sessionTotal, wasSent } from "@/util/validators/sessionPosition";
import { sessionTau } from "@/util/validators/tauSetting.mjs";
import { sanitizeDeviceTelemetry, sanitizeQcTelemetry, sanitizeTourTelemetry, classifyBrowser } from "@/util/validators/deviceTelemetry";
import {
  requiresSidewalkMask,
  normalizeSidewalkMask,
  validateSidewalkMask,
} from "@/util/validators/sidewalkMask";
import { requestBody } from "@/util/requestBody";
import { finishAnswers } from "@/util/finishAnswers";

/**
 * POST /api/annotationSubmit — saves the work on one image. There is one row per image
 * and person, so sending it again replaces the earlier answer.
 *
 * It is saved as "pending" and counts only once the batch ends (annotationComplete or
 * annotationAbandon).
 */
const handler = async (req, res) => {
  if (req.method === "POST") {
    const session = await getServerSession(req, res, authOptions);

    if (!session || !session.user?._id) {
      return res.status(401).json({ message: "Unauthorized: Please log in." });
    }

    const { db } = await connectToDatabase();

    const userId = session.user._id;
    const username = session.user.username;
    const date = new Date();

    const body = requestBody(req);
    // The form validates these too, but the endpoint is reachable directly.
    // The model version, confidences and initialState come from the image
    // record, not the body.
    const {
      imageID,
      currentAnnotationCount,
      telemetry,
      canvasVersion,
      sceneScale,
      hasSidewalk: sentHasSidewalk,
      // The photo's model as the page showed it, only compared, never stored
      modelVersion: shownModelVersion,
    } = body;
    let { sceneLevel, selectedObjectsID, newObjects, sidewalkMask } = body;

    if (imageID === undefined || imageID === null) {
      return res.status(400).json({ message: "Missing required field: imageID." });
    }
    // It goes into database queries, so an object could match another photo
    if (typeof imageID !== "number" && typeof imageID !== "string") {
      return res.status(400).json({ message: "Invalid imageID." });
    }

    // The role and the email check come from the database, since an admin can change a
    // role after sign-in. The role decides what is checked and stored.
    let isAnnotator;
    try {
      const userRecord = await db.collection("users").findOne(
        { _id: new ObjectId(userId) },
        { projection: { role: 1, emailVerifiedAt: 1 } }
      );
      if (needsEmailVerification(userRecord)) {
        return res.status(403).json(EMAIL_NOT_VERIFIED_RESPONSE);
      }
      isAnnotator = userRecord?.role === "annotator";
    } catch (error) {
      console.error("Database Error:", error);
      return res.status(500).json({ message: "Internal Server Error" });
    }

    // Annotators: scene answers and severities are dropped, not refused, so none are
    // stored. A real box without a Yes or No is refused.
    let boxResult;
    // Contributors' Step 1: a sidewalk (true) or only a path (false).
    // Annotators have no Step 1, so their rows never get one.
    const hasSidewalk = isAnnotator ? null : sentHasSidewalk;
    if (isAnnotator) {
      ({ sceneLevel, selectedObjectsID, newObjects, sidewalkMask } = normalizeAnnotatorSubmission({
        sceneLevel,
        selectedObjectsID,
        newObjects,
        sidewalkMask,
      }));
      boxResult = validateAnnotatorBoxes(selectedObjectsID, newObjects);
    } else {
      // Only a page from before Step 1 existed sends no Step 1 answer, since
      // the form asks for it before anything else
      if (!isPresenceAnswer(hasSidewalk)) {
        return res.status(422).json({ message: RELOAD_FOR_NEW_QUESTIONS });
      }
      const sceneResult = validateSceneLevel(sceneLevel, hasSidewalk);
      if (!sceneResult.valid) {
        return res.status(422).json({ message: sceneResult.message });
      }
      // The six keys, null where not asked, as checked
      sceneLevel = sceneResult.sceneLevel;
      boxResult = validateBoxes(selectedObjectsID, newObjects, { requireSeverity: true, hasSidewalk });
    }

    if (!boxResult.valid) {
      return res.status(422).json({ message: boxResult.message });
    }
    if (!isAnnotator) {
      selectedObjectsID = cleanSeverities(selectedObjectsID);
      newObjects = cleanSeverities(newObjects);
    }

    try {
      // Only images in this person's active session, with the city from the Image record.
      // Otherwise anyone could add annotations to a city they were never shown.
      const activeSession = await db.collection("sessions").findOne({
        userId: userId,
        status: "active",
      });

      // Both refusals carry a code, so the tool can tell the session changed
      // (in another tab or on another device) and load the current one
      // (validators/sessionSync.js)
      if (!activeSession) {
        return res.status(409).json({ message: "No active session to submit against.", code: SESSION_CHANGED_CODES.noSession });
      }

      const imageRecord = await db.collection("Image").findOne(
        { imageID: imageID, _id: { $in: activeSession.imageIDs || [] } },
        { projection: { city: 1, width: 1, height: 1, annotationList: 1, poolStatus: 1, isReference: 1, sidewalkAgreement: 1, modelVersion: 1 } }
      );

      if (!imageRecord) {
        return res.status(403).json({ message: "That image is not part of your current session.", code: SESSION_CHANGED_CODES.otherSession });
      }

      // Contributors: refuse an answer given on suggestions that were updated since, so
      // it is never stored under a model the person was not shown. The tool then loads
      // the updated photos. A body with no modelVersion comes from an older page and is
      // accepted.
      const currentModelVersion = imageRecord.modelVersion || DEFAULT_MODEL_VERSION;
      if (!isAnnotator && shownModelVersion != null && shownModelVersion !== currentModelVersion) {
        await logTelemetryEvent({
          event: "SUBMIT_REFUSED_MODEL_UPDATED",
          userId,
          username,
          imageID,
          shownModelVersion: typeof shownModelVersion === "string" ? shownModelVersion.slice(0, 100) : null,
          currentModelVersion,
          timestamp: date,
        });
        return res.status(409).json({
          message: "The suggestions on this photo were updated after it was loaded.",
          code: SESSION_CHANGED_CODES.modelUpdated,
        });
      }

      // A box drawn up or to the left has a negative size. Store it normalized and
      // clipped to the image, in the same pixels as Image.width and Image.height.
      selectedObjectsID = normalizeSubmittedMarks(selectedObjectsID, imageRecord.width, imageRecord.height);
      newObjects = normalizeSubmittedMarks(newObjects, imageRecord.width, imageRecord.height);
      if (hasEmptyBox(selectedObjectsID) || hasEmptyBox(newObjects)) {
        return res.status(422).json({ message: "A box has no area inside the image." });
      }

      // Only this image's suggestions are accepted, with their confidence, first state
      // and proposal from the record. Drawn boxes have no confidence.
      const suggestions = imageRecord.annotationList || [];
      const matched = applyRecordSuggestions(selectedObjectsID, suggestions, { isAnnotator, hasSidewalk });
      if (!matched.valid) {
        return res.status(422).json({ message: matched.message });
      }
      selectedObjectsID = matched.boxes;
      newObjects = clearDrawnModelFields(newObjects);

      // The suggestion threshold the session was shown with, never one the
      // client sends
      const tau = await sessionTau(db, activeSession);

      // Both roles: every suggestion the tool shows must be answered. Those hidden by the
      // confidence threshold are never shown, so they may be missing.
      const submittedIds = new Set(selectedObjectsID.map((b) => String(b.id)));
      const { visible } = filterAnnotationsByTau(suggestions, tau);
      if (visible.some((a) => !submittedIds.has(String(a.id)))) {
        return res.status(422).json({
          message: isAnnotator
            ? "Every suggested box must be kept or marked not an object."
            : "Every suggested box must be answered.",
        });
      }

      if (isAnnotator) {
        // Model-development images, and the reference images flagged sidewalkAgreement,
        // need an outline. Other reference images never get one, whatever was sent.
        if (requiresSidewalkMask(imageRecord)) {
          sidewalkMask = normalizeSidewalkMask(sidewalkMask, imageRecord.width, imageRecord.height);
          const maskResult = validateSidewalkMask(sidewalkMask, imageRecord.width, imageRecord.height);
          if (!maskResult.valid) {
            return res.status(422).json({ message: maskResult.message });
          }
        } else {
          sidewalkMask = null;
        }
      }

      const city = imageRecord.city;

      // One row per image and person. Different people each get their own, since the
      // study is about how far they agree.
      //
      // selectedObjectsID holds the suggestions the person judged, newObjects the boxes
      // they drew.
      const newScale = Boolean(sceneLevel) && sceneScale === SCENE_SCALE;
      await db.collection("annotations").updateOne(
        { imageID: imageID, userId: userId },
        {
          $set: {
            date,
            city,
            username,
            // The model the record's suggestions came from, as annotationGet
            // serves it
            servedModelVersion: isAnnotator ? null : currentModelVersion,
            source: isAnnotator ? "annotator" : "contributor",
            sceneLevel,
            // Contributors' Step 1, beside the scene answers it decides
            ...(isAnnotator ? {} : { hasSidewalk }),
            schemaVersion: 2,
            selectedObjectsID,
            newObjects,
            // Annotators only. Contributors get no sidewalkMask field at all.
            ...(isAnnotator ? { sidewalkMask } : {}),
            // Marks drawn after the photo frame fix. Only the exact value 2
            // is stored. Anything else stores nothing, so the analysis treats
            // the marks as made on the old, offset canvas.
            ...(canvasVersion === 2 ? { canvasVersion: 2 } : {}),
            // Higher is better on this scale (validators/sceneScale.mjs). An older page
            // sends no scale, so its answers are stored unmarked and read as old ones.
            ...(newScale ? { sceneScale: SCENE_SCALE } : {}),
            status: "pending",
          },
          // An earlier answer to this photo on the new scale does not mark this one
          ...(newScale ? {} : { $unset: { sceneScale: "" } }),
        },
        { upsert: true }
      );

      // $addToSet, so sending an image again does not count it twice.
      //
      // The update returns the session as it was before, which shows whether this photo
      // was already sent (IMAGE_RESUBMITTED below). The position is then capped at the
      // next unfinished photo (validators/sessionPosition.js).
      const sessionFilter = { _id: activeSession._id, status: "active" };
      const sessionBefore = await db.collection("sessions").findOneAndUpdate(
        sessionFilter,
        { $addToSet: { completedImageIDs: imageID } },
        { returnDocument: "before", projection: { completedImageIDs: 1, imageIDs: 1, totalCount: 1 } }
      );
      // The session ended while this was being saved. A photo it had already is finished,
      // like the rest of it. Any other is not part of it, so it is not kept.
      const ended = sessionBefore ? null : await db.collection("sessions").findOne(
        { _id: activeSession._id },
        { projection: { completedImageIDs: 1 } }
      );
      if (!sessionBefore && !wasSent(ended, imageID)) {
        await db.collection("annotations").deleteOne({ userId, imageID, status: "pending" });
        return res.status(409).json({ message: "This session has ended.", code: SESSION_CHANGED_CODES.noSession });
      }
      if (!sessionBefore) await finishAnswers(db, { userId, imageIDs: [imageID] });
      const isResend = wasSent(sessionBefore ?? ended, imageID);
      if (sessionBefore) {
        const completedAfter = { completedImageIDs: [...(sessionBefore.completedImageIDs || []), imageID] };
        const position = Number(currentAnnotationCount);
        if (Number.isInteger(position) && position >= 0) {
          await db.collection("sessions").updateOne(sessionFilter, {
            $set: {
              currentCount: capPosition(position, {
                total: sessionTotal(sessionBefore),
                completedCount: completedCount(completedAfter),
              }),
            },
          });
        }
      }

      // Timing and edit counts, used for the dashboard's speed and streak
      // stats. Best-effort: logTelemetryEvent swallows its own errors so a
      // telemetry outage can't cost someone their annotation.
      if (telemetry) {
        const cumulativeAnnotationsToDate = await db
          .collection("annotations")
          .countDocuments({ userId, status: "completed" });

        // The server's fields come after the client's, so none can be replaced. Device
        // and timing fields are kept only with allowed values, and the User-Agent
        // header is never stored. Confidence and proposals come from the image record.
        // A photo sent again is IMAGE_RESUBMITTED, so IMAGE_SUBMITTED is one event per
        // photo.
        const sanitized = sanitizeTourTelemetry(sanitizeQcTelemetry(sanitizeDeviceTelemetry(telemetry), { isAnnotator }), { isAnnotator });
        // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose
        const { timestamp, ...clientTelemetry } = withRecordConfidences(sanitized, suggestions, { boxes: selectedObjectsID, isAnnotator, hasSidewalk });
        await logTelemetryEvent({
          ...clientTelemetry,
          event: isResend ? "IMAGE_RESUBMITTED" : "IMAGE_SUBMITTED",
          userId,
          username,
          imageID,
          // Contributors' Step 1, from the checked body, so Step 3's time can
          // be read by its length (six questions or two)
          ...(isAnnotator ? {} : { hasSidewalk }),
          browserFamily: classifyBrowser(req.headers?.["user-agent"]),
          // The threshold the server checked with, over the client's
          tauThreshold: tau,
          // Never known to a contributor's browser (toClientImage)
          isReferenceImage: imageRecord.isReference === true,
          cumulativeAnnotationsToDate,
        });
      }

      return res.status(200).json({ message: "Annotation submitted successfully." });

    } catch (error) {
      console.error("Database Error:", error);
      return res.status(500).json({ message: "Internal Server Error" });
    }
  } else {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }
};

export default handler;
