import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth/[...nextauth]";
import { logTelemetryEvent } from "@/util/telemetryLogger";
import { ObjectId } from "mongodb";
import { completedCount, sessionTotal } from "@/util/validators/sessionPosition";
import { shouldShowNasaTlx } from "@/util/validators/nasaTlx";
import { takesContributorInstruments } from "@/util/validators/contributorInstruments";
import { saveReferenceAnswers } from "@/util/referenceAnswers";
import { countFinished, finishAnswers } from "@/util/finishAnswers";
import { needsEmailVerification, EMAIL_NOT_VERIFIED_RESPONSE } from "@/util/validators/emailVerification.mjs";
import { notifyRetrainingReady } from "@/util/retrainingNotice";

/**
 * POST /api/annotationComplete — a contributor finishes a batch. Its annotations go from
 * "pending" to "completed" here, so an interrupted session counts for nothing.
 *
 * - 409 { code: "SESSION_NOT_FINISHED" } when a photo has not been sent.
 * - 403 { code: "EMAIL_NOT_VERIFIED" } for a contributor whose email is not confirmed.
 * - A second call for a finished session gets a 200 and counts nothing again.
 *
 * The total is recounted from the database. The one on the user record is a cached copy.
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
            const sentImageIDs = activeSession?.completedImageIDs || [];
            const sessionImageIDs = activeSession?.imageIDs || [];
            if (activeSession) {
                await finishAnswers(db, { userId, imageIDs: sentImageIDs });
                if (sessionImageIDs.length > 0) await saveReferenceAnswers(db, { userId, sessionImageIDs, submittedAt: date });
            }

            // Only the request that closes the session does the counting below
            const closed = activeSession
                ? await db.collection("sessions").updateOne(
                    { _id: activeSession._id, status: "active" },
                    { $set: { status: "completed", completedAt: date } }
                )
                : null;
            // A photo sent again while the session was closing
            if (closed?.modifiedCount) await finishAnswers(db, { userId, imageIDs: sentImageIDs });

            const newTotal = await countFinished(db, { userId, imageIDs: sentImageIDs });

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

            if (sessionImageIDs.length > 0) {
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

            // Annotators get no NASA-TLX. The session is already saved, so a failed
            // role lookup only skips the form: showing it to an annotator would mix
            // their answers into the contributors' data.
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
