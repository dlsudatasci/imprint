import { ObjectId } from "mongodb";
import { connectToDatabase } from "@/util/mongodb";

/**
 * Whether the signed-in person is an annotator, from the database, since the session
 * misses a role set after sign-in. False when the lookup fails, which gives the
 * contributor view.
 */
export async function isAnnotatorUser(session) {
  const id = session?.user?._id;
  if (!id) return false;
  try {
    const { db } = await connectToDatabase();
    const user = await db
      .collection("users")
      .findOne({ _id: new ObjectId(id) }, { projection: { role: 1 } });
    return user?.role === "annotator";
  } catch (error) {
    console.error("isAnnotatorUser: role lookup failed:", error);
    return false;
  }
}
