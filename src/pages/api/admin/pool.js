/**
 * GET /api/admin/pool — images by city: served, in reserve, any other (kept for model
 * development, or with no status), and by number of annotations. A city with fewer than
 * 50 served images gets a warning.
 */
import { requireAdmin } from "@/util/adminAuth";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }

  const auth = await requireAdmin(req, res);
  if (!auth) return;
  const { db } = auth;

  const [poolByCity, coverageBuckets] = await Promise.all([
    db.collection("Image").aggregate([
      {
        $group: {
          _id: { city: "$city", poolStatus: "$poolStatus" },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.city": 1 } },
    ]).toArray(),

    db.collection("Image").aggregate([
      {
        $addFields: {
          annotationCount: { $ifNull: ["$annotationCount", 0] },
        },
      },
      {
        $bucket: {
          groupBy: "$annotationCount",
          boundaries: [0, 1, 2, 3],
          default: "3+",
          output: { count: { $sum: 1 } },
        },
      },
    ]).toArray(),
  ]);

  const cities = {};
  for (const row of poolByCity) {
    const city = row._id.city || "unknown";
    const status = row._id.poolStatus;
    if (!cities[city]) cities[city] = { city, served: 0, reserve: 0, other: 0 };
    cities[city][status === "served" || status === "reserve" ? status : "other"] += row.count;
  }

  const cityList = Object.values(cities).sort((a, b) => a.city.localeCompare(b.city));

  const exhaustionWarnings = cityList
    .filter((c) => c.served > 0 && c.served < 50)
    .map((c) => ({ city: c.city, served: c.served }));

  const coverage = {};
  for (const b of coverageBuckets) {
    const label = b._id === "3+" ? "3+" : String(b._id);
    coverage[label] = b.count;
  }

  return res.status(200).json({
    cities: cityList,
    coverage,
    exhaustionWarnings,
  });
}
