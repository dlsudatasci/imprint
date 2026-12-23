import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth/[...nextauth]";
import { logTelemetryEvent } from "@/util/telemetryLogger";
import { ObjectId } from "mongodb";
import { SCENE_SCALE } from "@/util/validators/sceneScale.mjs";
import { notifyRetrainingReady } from "@/util/retrainingNotice";

/**
 * POST /api/annotationAbandon — called when a contributor stops partway through
 * a batch.
 *
 * The rule is that submitted work counts and work in progress does not. Images
 * the session recorded as finished become "completed", and any remaining
 * pending records for that contributor are deleted. Those are half-finished
 * images from the batch just abandoned, and keeping them would put unreviewed
 * boxes into the dataset.
 *
 * Takes no request body. Which images were finished is server-side state, not
 * something the browser gets to claim.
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

        try {
            // Find the active session before abandoning
            const activeSession = await db.collection("sessions").findOne({
                userId: userId,
                status: "active",
            });

            if (activeSession) {
                // Only the request that closes the session does the counting below
                const closed = await db.collection("sessions").updateOne(
                    { _id: activeSession._id, status: "active" },
                    { $set: { status: "abandoned", abandonedAt: new Date() } }
                );
                if (!closed.modifiedCount) {
                    return res.status(404).json({ message: "No active session found to abandon." });
                }

                const completedImages = activeSession.completedImageIDs || [];
                const completedCount = completedImages.length;

                if (completedCount > 0) {
                    // Finalize the ones they actually finished
                    const finalized = await db.collection("annotations").updateMany(
                        { userId: userId, status: "pending", imageID: { $in: completedImages } },
                        { $set: { status: "completed" } }
                    );

                    // Append completed reference-image judgments to the Image
                    // record, same as annotationComplete does for full sessions.
                    const refImages = await db
                        .collection("Image")
                        .find(
                            { _id: { $in: activeSession.imageIDs || [] }, isReference: true },
                            { projection: { _id: 1, imageID: 1 } }
                        )
                        .toArray();

                    if (refImages.length > 0) {
                        const refImageIDs = refImages.map((img) => img.imageID);
                        const completedRefIDs = refImageIDs.filter((id) => completedImages.includes(id));

                        if (completedRefIDs.length > 0) {
                            const refAnnotations = await db
                                .collection("annotations")
                                // Only annotators' answers become reference answers (1 Oct 2026).
                                .find({ userId, imageID: { $in: completedRefIDs }, status: "completed", source: "annotator" })
                                .toArray();

                            // The sidewalk outline is deliberately not copied: contributors
                            // are never scored on outlines, and the agreement outlines on
                            // flagged reference images are read from the annotations
                            // collection (6 Oct 2026).
                            const ops = refAnnotations.map((ann) => ({
                                updateOne: {
                                    filter: { imageID: ann.imageID },
                                    update: {
                                        $push: {
                                            referenceGroundTruth: {
                                                userId,
                                                source: ann.source,
                                                sceneLevel: ann.sceneLevel,
                                                // Contributors' Step 1 (S15), null for an annotator's row
                                                hasSidewalk: ann.hasSidewalk ?? null,
                                                // The scale the answers are on (22 Oct 2026, validators/sceneScale.mjs)
                                                ...(ann.sceneScale === SCENE_SCALE ? { sceneScale: SCENE_SCALE } : {}),
                                                selectedObjectsID: ann.selectedObjectsID,
                                                newObjects: ann.newObjects,
                                                // Made on the fixed canvas (9 Oct 2026)
                                                ...(ann.canvasVersion === 2 ? { canvasVersion: 2 } : {}),
                                                submittedAt: new Date(),
                                            },
                                        },
                                    },
                                },
                            }));

                            if (ops.length > 0) {
                                await db.collection("Image").bulkWrite(ops);
                            }
                        }
                    }

                    await db.collection("Image").updateMany(
                        { imageID: { $in: completedImages } },
                        { $inc: { annotationCount: 1 } }
                    );

                    const newlyCompleted = finalized.modifiedCount;

                    if (newlyCompleted > 0) {
                        await db.collection("users").updateOne(
                            { _id: new ObjectId(userId) },
                            {
                                $inc: { totalAnnotations: newlyCompleted },
                                $push: {
                                    activities: {
                                        $each: [{
                                            activity: `Abandoned session (${newlyCompleted} annotation${newlyCompleted === 1 ? '' : 's'} finished)`,
                                            date: new Date(),
                                            tag: "Session Abandoned",
                                        }],
                                        $slice: -100,
                                    },
                                },
                            }
                        );
                    }
                }

                // Whatever is still pending after the promotion above is work
                // from the image they were mid-way through. Drop it — partial
                // annotations aren't usable training data.
                await db.collection("annotations").deleteMany({
                    userId: userId,
                    status: "pending",
                });

                await logTelemetryEvent({
                    event: "SESSION_END",
                    userId: userId,
                    username: username,
                    outcome: "abandoned",
                    imagesCompleted: completedCount,
                });

                // A contributor's sent photos just became completed, so the
                // next retraining cycle may now be ready (S26). Everything is
                // saved by now, and nothing in the check, the role lookup
                // included, can change what this route answers.
                if (completedCount > 0) {
                    try {
                        const userRecord = await db.collection("users").findOne(
                            { _id: new ObjectId(userId) },
                            { projection: { role: 1 } }
                        );
                        if (userRecord?.role !== "annotator") {
                            await notifyRetrainingReady(db);
                        }
                    } catch (noticeError) {
                        console.error("Retraining notice check failed:", noticeError);
                    }
                }

                return res.status(200).json({ message: "Session abandoned successfully." });
            } else {
                return res.status(404).json({ message: "No active session found to abandon." });
            }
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
