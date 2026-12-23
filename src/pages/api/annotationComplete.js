import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth/[...nextauth]";
import { logTelemetryEvent } from "@/util/telemetryLogger";
import { ObjectId } from "mongodb";
import { completedCount, sessionTotal } from "@/util/validators/sessionPosition";
import { shouldShowNasaTlx } from "@/util/validators/nasaTlx";
import { takesContributorInstruments } from "@/util/validators/contributorInstruments";
import { saveReferenceAnswers } from "@/util/referenceAnswers";
import { needsEmailVerification, EMAIL_NOT_VERIFIED_RESPONSE } from "@/util/validators/emailVerification.mjs";
import { notifyRetrainingReady } from "@/util/retrainingNotice";

/**
 * POST /api/annotationComplete — called when a contributor finishes a full
 * batch.
 *
 * Annotations are saved one image at a time as "pending" and only become
 * "completed" here, so an interrupted session never inflates anyone's count.
 * Stopping early goes through /api/annotationAbandon instead, which counts only
 * the images actually finished.
 *
 * The session must have every photo sent, or nothing is changed and the answer
 * is 409 { code: "SESSION_NOT_FINISHED" }. A second call for a session already
 * finished (a double request, or a reload) gets a 200 and counts nothing again.
 *
 * The new total is recounted from the database rather than taken from the
 * request. The count stored on the user record is a cached copy of that number,
 * kept because the dashboard reads it on every page load.
 *
 * A contributor whose email address is not confirmed gets 403 { code:
 * "EMAIL_NOT_VERIFIED" } before anything is changed.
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

        try {
            // Email verification before annotation, checked before anything is
            // written. A failed lookup is a 500 with nothing changed.
            const gateRecord = await db.collection("users").findOne(
                { _id: new ObjectId(userId) },
                { projection: { role: 1, emailVerifiedAt: 1 } }
            );
            if (needsEmailVerification(gateRecord)) {
                return res.status(403).json(EMAIL_NOT_VERIFIED_RESPONSE);
            }

            const activeSession = await db.collection("sessions").findOne({ userId, status: "active" });

            if (activeSession && completedCount(activeSession) < sessionTotal(activeSession)) {
                return res.status(409).json({
                    message: "Some photos in this session have not been sent yet.",
                    code: "SESSION_NOT_FINISHED",
                });
            }

            // Before and after, so the finished screen can tell whether this
            // session crossed a milestone
            const previousTotal = await db
                .collection("annotations")
                .countDocuments({ userId: userId, status: "completed" });

            // The answers first and the session second: if the server stops in
            // between, the session is still active and finishing it again works.
            if (activeSession) {
                await db.collection("annotations").updateMany(
                    { userId: userId, status: "pending" },
                    { $set: { status: "completed" } }
                );
            }

            // Only the request that closes the session does the counting below
            const closed = activeSession
                ? await db.collection("sessions").updateOne(
                    { _id: activeSession._id, status: "active" },
                    { $set: { status: "completed", completedAt: date } }
                )
                : null;

            const newTotal = await db
                .collection("annotations")
                .countDocuments({ userId: userId, status: "completed" });

            const sessionNumber = await db
                .collection("sessions")
                .countDocuments({ userId, status: "completed" });

            if (!closed?.modifiedCount) {
                return res.status(200).json({
                    message: "This session was already finished.",
                    previousTotal: newTotal,
                    newTotal,
                    sessionNumber,
                    shouldShowNasaTlx: false,
                    sessionId: null,
                });
            }

            const finishedCount = completedCount(activeSession);

            const sessionImageIDs = activeSession.imageIDs || [];
            if (sessionImageIDs.length > 0) {
                await saveReferenceAnswers(db, { userId, sessionImageIDs, submittedAt: date });
                await db.collection("Image").updateMany(
                    { _id: { $in: sessionImageIDs } },
                    { $inc: { annotationCount: 1 } }
                );
            }

            await db.collection("users").updateOne(
                { _id: new ObjectId(userId) },
                {
                    $set: { totalAnnotations: newTotal },
                    $push: {
                        activities: {
                            $each: [{
                                activity: `You finished ${finishedCount} annotation${finishedCount === 1 ? "" : "s"}`,
                                date: date,
                                tag: "Annotation Session Done",
                            }],
                            $slice: -100,
                        },
                    },
                }
            );

            await logTelemetryEvent({
                event: "SESSION_END",
                userId: userId,
                username: username,
                outcome: "completed",
                imagesCompleted: finishedCount,
            });

            // Annotators are not prompted for the NASA-TLX. The session is
            // already committed at this point, so a failed role lookup must
            // not turn it into a 500. It skips the prompt instead: a missed
            // questionnaire costs one response, while a prompt shown to an
            // annotator would mix their answers into the contributor workload
            // data.
            let takesInstruments = false;
            try {
                const userRecord = await db.collection("users").findOne(
                    { _id: new ObjectId(userId) },
                    { projection: { role: 1 } }
                );
                takesInstruments = takesContributorInstruments(userRecord?.role);
            } catch (roleError) {
                console.error("Role lookup failed, skipping NASA-TLX prompt:", roleError);
            }

            // A contributor's answers just became completed, so the next
            // retraining cycle may now be ready. Everything is saved by now,
            // and nothing in the check can change what this route answers.
            if (gateRecord?.role !== "annotator") {
                try {
                    await notifyRetrainingReady(db);
                } catch (noticeError) {
                    console.error("Retraining notice check failed:", noticeError);
                }
            }

            return res.status(200).json({
                message: "Session and annotations finalized successfully.",
                previousTotal: previousTotal,
                newTotal: newTotal,
                sessionNumber,
                shouldShowNasaTlx: takesInstruments && shouldShowNasaTlx(sessionNumber),
                sessionId: activeSession._id?.toString() || null,
            });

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
