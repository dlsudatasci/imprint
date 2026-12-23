import { ObjectId } from "mongodb";
import { connectToDatabase } from "@/util/mongodb";
import { checkUnsubscribe } from "@/util/emailLinks.mjs";
import { requestBody } from "@/util/requestBody";

/**
 * POST /api/email/unsubscribe — stops or restarts the campaign emails for one account.
 * No sign-in: the signature in the link is the proof.
 *
 * - The /unsubscribe page sends JSON `{ u, t }`, or `{ u, t, on: true }` to turn them
 *   back on.
 * - A mail app's own Unsubscribe button (RFC 8058) posts the form field
 *   `List-Unsubscribe=One-Click`, with `u` and `t` in the query.
 *
 * Account emails (confirmation, password reset) are never stopped.
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }

  const body = requestBody(req);
  const u = typeof body.u === "string" ? body.u : req.query?.u;
  const t = typeof body.t === "string" ? body.t : req.query?.t;
  const turnOn = body.on === true;

  if (!checkUnsubscribe(u, t, process.env.NEXTAUTH_SECRET)) {
    return res.status(400).json({ message: "This link does not work." });
  }

  try {
    const { db } = await connectToDatabase();
    const update = turnOn ? { $unset: { emailOptOutAt: "" } } : { $set: { emailOptOutAt: new Date() } };
    await db.collection("users").updateOne({ _id: new ObjectId(u) }, update);
    return res.status(200).json({ ok: true, emailsOn: turnOn });
  } catch (error) {
    console.error("[Unsubscribe] Could not save the choice:", error?.name || "Error");
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  }
}
