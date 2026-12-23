import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth/[...nextauth]";
import { calculateStreak } from "@/util/validators/telemetryStats";

/**
 * GET /api/telemetryStats — the dashboard's two calculated figures:
 *
 *   averageTimePerImageSeconds  how long a contributor takes per image
 *   currentStreak               consecutive days with at least one submission
 *
 * Worked out from the telemetry each time, so nothing can get out of step. Days are
 * Philippine days: in UTC an evening session would count for the next day and break a
 * streak.
 */

export default async function handler(req, res) {
    if (req.method !== "GET") {
        res.setHeader("Allow", ["GET"]);
        return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
    }

    const session = await getServerSession(req, res, authOptions);
    if (!session || !session.user?._id) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    const userId = session.user._id;

    try {
        const { db } = await connectToDatabase();

        const matchUser = { userId };

        const logs = db.collection("telemetry_logs");
        const [imageMetrics, activeDays] = await Promise.all([
            // Average time per image (the only image metric the dashboard uses)
            logs.aggregate([
                { $match: { ...matchUser, event: "IMAGE_SUBMITTED" } },
                {
                    $group: {
                        _id: null,
                        avgImageDurationMs: { $avg: "$imageDurationMs" },
                    }
                }
            ]).toArray(),
            // A day spent fixing earlier photos (IMAGE_RESUBMITTED) counts for the
            // streak. The average uses IMAGE_SUBMITTED alone, one event per photo.
            logs.aggregate([
                { $match: { ...matchUser, event: { $in: ["IMAGE_SUBMITTED", "IMAGE_RESUBMITTED"] } } },
                {
                    $project: {
                        dateString: {
                            $dateToString: { format: "%Y-%m-%d", date: "$timestamp", timezone: "Asia/Manila" }
                        }
                    }
                },
                { $group: { _id: "$dateString" } },
                { $sort: { _id: -1 } }
            ]).toArray(),
        ]);

        const avgTimePerImageMs = imageMetrics.length > 0 ? imageMetrics[0].avgImageDurationMs : 0;

        return res.status(200).json({
            averageTimePerImageSeconds: (avgTimePerImageMs / 1000).toFixed(2),
            currentStreak: calculateStreak(activeDays.map((day) => day._id)),
        });
    } catch (error) {
        console.error("Failed to fetch telemetry stats:", error);
        return res.status(500).json({ message: "Internal Server Error" });
    }
}
