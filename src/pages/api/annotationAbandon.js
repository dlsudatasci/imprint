import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth/[...nextauth]";
import { logTelemetryEvent } from "@/util/telemetryLogger";
import { ObjectId } from "mongodb";
import { saveReferenceAnswers } from "@/util/referenceAnswers";
import { notifyRetrainingReady } from "@/util/retrainingNotice";

/**
 * POST /api/annotationAbandon — a contributor stops partway through a batch. The images
 * they finished become "completed", and any other pending record is deleted. No request
 * body: which images were finished is the server's to say.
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

                    await saveReferenceAnswers(db, {
                        userId,
                        sessionImageIDs: activeSession.imageIDs || [],
                        sentImageIDs: completedImages,
                    });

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

                // These photos may make the next retraining cycle ready. Everything is
                // saved by now, so nothing in the check can change the answer.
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
