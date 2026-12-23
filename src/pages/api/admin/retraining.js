/**
 * GET /api/admin/retraining — past retraining cycles, images per model version, the
 * threshold τ in use, and the count toward the next cycle.
 *
 * The count uses the export's own buildRetrainingRows, so the two never disagree.
 * Contributors flagged by quality control are not taken out here. Only counts are
 * returned.
 */
import { requireAdmin } from "@/util/adminAuth";
import { readTauSetting, tauSummary } from "@/util/validators/tauSetting.mjs";
import { countContributorJudgments, retrainingProgress } from "@/util/retrainingProgress";

// The counting moved to src/util/retrainingProgress.js, so the email sent
// when a cycle is ready uses the same numbers as this tab
export { RETRAINING_INCREMENT, INITIAL_MODEL_VERSION, retrainingProgress } from "@/util/retrainingProgress";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }

  const auth = await requireAdmin(req, res);
  if (!auth) return;
  const { db } = auth;

  const [cycles, versionDist, totalImages, judgments, tauSetting] = await Promise.all([
    db.collection("telemetry_logs")
      .find({ event: "MODEL_PREDICTIONS_UPDATED" })
      .sort({ timestamp: -1 })
      .toArray(),

    db.collection("Image").aggregate([
      {
        $group: {
          _id: { $ifNull: ["$modelVersion", "v0-mapillary"] },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
    ]).toArray(),

    db.collection("Image").countDocuments(),

    countContributorJudgments(db),

    readTauSetting(db),
  ]);

  // An update writes only the classifier's proposals and never replaces suggestions, so a
  // cycle reports the proposals written, the images already current and those left out.
  const retrainingCycles = cycles.map((c) => ({
    modelVersion: c.modelVersion,
    timestamp: c.timestamp,
    decisionThreshold: c.decisionThreshold ?? null,
    predictionsInFile: c.predictionsInFile ?? null,
    imagesUpdated: c.imagesUpdated ?? null,
    proposalsWritten: c.proposalsWritten ?? null,
    imagesSkippedSameVersion: c.imagesSkippedSameVersion ?? null,
    servedImagesNotInFile: c.servedImagesNotInFile ?? null,
  }));

  const versionDistribution = versionDist.map((v) => ({
    version: v._id,
    count: v.count,
  }));

  return res.status(200).json({
    retrainingCycles,
    cycleCount: retrainingCycles.length,
    versionDistribution,
    totalImages,
    ...judgments,
    ...retrainingProgress(judgments.contributorJudgments, cycles.map((c) => c.modelVersion)),
    tau: tauSummary(tauSetting),
  });
}
