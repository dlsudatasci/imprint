import { connectToDatabase } from "@/util/mongodb";

/**
 * GET /api/health — 200 when the app can reach the database, else 503. An app that is
 * running but cannot reach it would look healthy from outside. The answer gives no
 * details.
 */
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }

  // Never let a proxy or browser serve a stale health result.
  res.setHeader("Cache-Control", "no-store");

  try {
    const { db } = await connectToDatabase();
    await db.command({ ping: 1 });
    return res.status(200).json({ status: "ok", database: "connected" });
  } catch {
    return res.status(503).json({ status: "degraded", database: "unreachable" });
  }
}
