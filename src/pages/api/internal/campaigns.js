import { connectToDatabase } from "@/util/mongodb";
import { createMailTransport } from "@/util/mailer";
import { sendCampaign } from "@/util/campaigns/sendCampaign.mjs";
import { campaignRouteAllowed } from "@/util/campaigns/internalAccess.mjs";
import { requestBody } from "@/util/requestBody";

/**
 * POST /api/internal/campaigns — runs a participant email campaign
 * (src/util/campaigns/sendCampaign.mjs).
 *
 * Body `{ campaign, mode, previewTo?, limit?, pauseMs? }`, answered with counts.
 * `campaign` is an id, a family name or "all".
 *
 * It works only from inside the container and with CAMPAIGN_SECRET
 * (internalAccess.mjs). Anything else is a 404.
 */

function notFound(res) {
  return res.status(404).json({ message: "Not Found" });
}

export default async function handler(req, res) {
  if (req.method !== "POST") return notFound(res);
  if (!campaignRouteAllowed(req, process.env.CAMPAIGN_SECRET)) return notFound(res);

  const body = requestBody(req);
  try {
    const { db } = await connectToDatabase();
    const result = await sendCampaign({
      db,
      transport: createMailTransport(),
      campaign: body.campaign,
      mode: body.mode,
      previewTo: body.previewTo,
      limit: body.limit,
      pauseMs: body.pauseMs,
    });
    return res.status(result.ok ? 200 : 400).json(result);
  } catch (error) {
    console.error("[Campaigns] The run stopped:", error?.name || "Error", error?.code ?? "");
    return res.status(500).json({ ok: false, error: "The run stopped. Check the app's log, then run dry to see where it stands." });
  }
}
