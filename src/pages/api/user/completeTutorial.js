import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../auth/[...nextauth]";
import { ObjectId } from "mongodb";
import { tutorialVersionFor } from "@/util/tutorialVersion";

/**
 * POST /api/user/completeTutorial — records that the signed-in person finished the
 * tutorial, which unlocks annotating.
 *
 * The first completion also stores `tutorialCompletedAt` and `tutorialVersion`
 * (util/tutorialVersion.js), so the analysis knows who did which. A replay never
 * changes them. Contributors with neither did version 1.
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ message: "Method not allowed" });
  }

  const session = await getServerSession(req, res, authOptions);

  if (!session || !session.user?._id) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const { db } = await connectToDatabase();
    const users = db.collection("users");
    const _id = new ObjectId(session.user._id);

    // The first completion, before the flag is set: an account that had
    // already completed it (with no version, so version 1) is not given a
    // date and version by a replay, and neither is one that has them
    const user = await users.findOne({ _id }, { projection: { role: 1 } });
    await users.updateOne(
      { _id, hasCompletedTutorial: { $ne: true }, tutorialCompletedAt: { $exists: false } },
      { $set: { tutorialCompletedAt: new Date(), tutorialVersion: tutorialVersionFor(user?.role === "annotator") } }
    );
    await users.updateOne({ _id }, { $set: { hasCompletedTutorial: true } });

    return res.status(200).json({ message: "Tutorial completion saved successfully" });
  } catch (error) {
    console.error("Error updating tutorial status:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}
