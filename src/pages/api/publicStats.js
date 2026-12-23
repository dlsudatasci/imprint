import { connectToDatabase } from "@/util/mongodb";
import { normalizeCityName } from "@/util/cities";
import { commonObstructionsPipeline, obstructionsPerImagePipeline } from "@/util/validators/publicStats";
import { currentScaleExpr } from "@/util/validators/sceneScale.mjs";
import { publicPhotoFilter } from "@/util/publicPhotoCount.mjs";

/**
 * GET /api/publicStats             → totals across every city
 * GET /api/publicStats?city=Makati → the same figures for one city
 *
 * Supplies the contribution figures under the map on the landing page.
 *
 * Open to everyone without signing in, which is the point — showing progress to
 * people who haven't joined yet is what the landing page is for. Everything
 * returned is therefore an aggregate: no usernames, no individual records,
 * nothing identifying who contributed what.
 *
 * Runs four separate reads at once rather than one. They group at different
 * levels — whole images, then individual boxes — and combining them would be
 * harder to follow than four straightforward passes.
 */
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }

  // Repeating the param (?city=a&city=b) makes req.query.city an array, so let
  // normalizeCityName reject it rather than blowing up on .toLowerCase()
  const citySlug = normalizeCityName(req.query.city);
  const imageFilter = citySlug ? { city: citySlug } : {};
  // The same filter the milestone emails count with (publicPhotoCount.mjs)
  const filter = publicPhotoFilter(imageFilter);

  try {
    const { db } = await connectToDatabase();

    const annotations = db.collection("annotations");

    // Four reads that do not depend on each other. What blocks sidewalks is
    // the boxes answered Yes to the obstruction question, the model's
    // suggestions and contributors' own boxes alike (validators/publicStats.js,
    // one rule for the last two)
    const [totalImages, [annStats], obstructions, [avgObs]] = await Promise.all([
      db.collection("Image").countDocuments(imageFilter),
      annotations.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            // Ease of Navigation, 5 Unobstructed to 1 Fully obstructed, rows
            // answered before 22 Oct 2026 turned round (validators/sceneScale.mjs)
            avgRating: { $avg: currentScaleExpr("overallAccessibility") },
            users: { $addToSet: "$userId" },
          },
        },
      ]).toArray(),
      annotations.aggregate(commonObstructionsPipeline(filter)).toArray(),
      annotations.aggregate(obstructionsPerImagePipeline(filter)).toArray(),
    ]);

    // The same figures for every visitor, so a browser may keep them a minute
    res.setHeader("Cache-Control", "public, max-age=60");
    return res.status(200).json({
      city: citySlug ? req.query.city : "All Areas",
      totalImages,
      totalAnnotations: annStats?.total ?? 0,
      avgAccessibilityRating: parseFloat(annStats?.avgRating?.toFixed(1)) || 0,
      totalContributors: annStats?.users?.length ?? 0,
      avgObstructionsPerImage: parseFloat(avgObs?.avg?.toFixed(1)) || 0,
      totalObstructions: avgObs?.total ?? 0,
      commonObstructions: obstructions.map((o) => ({ type: o._id, count: o.count })),
    });
  } catch (error) {
    console.error("Failed to fetch public stats:", error);
    return res.status(500).json({ error: "Internal Server Error" });
  }
}
