import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth/[...nextauth]";
import { ObjectId } from "mongodb";
import { requestBody } from "@/util/requestBody";

/**
 * POST /api/userActivity — adds one entry to the signed-in person's own activity feed.
 *
 * The text has a length limit and only the newest hundred entries are kept, since the
 * feed is inside the user record, which has a size limit.
 */
const handler = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }

  const session = await getServerSession(req, res, authOptions);
  if (!session || !session.user?._id) {
    return res.status(401).json({ message: "Unauthorized: Please log in." });
  }

  const { activity, tag } = requestBody(req);
  const userId = session.user._id;

  // The timestamp is set here rather than taken from the request, so entries
  // can't be backdated by whoever is calling.
  if (typeof activity !== "string" || typeof tag !== "string") {
    return res.status(400).json({ message: "activity and tag must be strings." });
  }

  if (!activity.trim() || activity.length > 200 || tag.length > 50) {
    return res.status(422).json({ message: "activity or tag is empty or too long." });
  }

  try {
    const { db } = await connectToDatabase();

    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      {
        $push: {
          activities: {
            $each: [{ activity, tag, date: new Date() }],
            // Keep only the most recent entries. The dashboard shows fewer,
            // and the user record has to stay under the size limit.
            $slice: -100,
          },
        },
      }
    );

    return res.status(200).json({ message: "Activity logged." });
  } catch (error) {
    console.error("Failed to log activity:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export default handler;
