import { createMailTransport, mailFrom, siteOrigin } from "@/util/mailer";
import { logTelemetryEvent } from "@/util/telemetryLogger";
import { readRetrainingProgress } from "@/util/retrainingProgress";

/**
 * The email sent when a retraining cycle is ready. It is checked when a contributor's
 * session ends, after everything is saved, with the same counts as the admin Retraining
 * tab. Counts only.
 *
 * The target is claimed in the `settings` document before sending, so two sessions
 * ending together send one email. A failed send gives it back, so the next one tries
 * again.
 */

/** The `settings` document that holds the targets already emailed. */
export const RETRAINING_NOTICE_ID = "retrainingNotice";

const formatCount = (n) => Number(n).toLocaleString("en-US");

/** The message for `to`. No em dashes and no semicolons (tested). */
export function buildRetrainingReadyMail({
  to,
  progress,
  baseUrl,
  from,
}) {
  const cycle = progress.retrainingCyclesRun + 1;
  const target = formatCount(progress.nextRetrainingAt);
  return {
    from: mailFrom(from),
    to,
    subject: `Imprint: retraining cycle ${cycle} is ready`,
    text: [
      `Contributors have reached ${formatCount(progress.contributorJudgments)} usable judgments, and cycle ${cycle} starts at ${target}.`,
      `They come from ${formatCount(progress.contributorAnnotations)} contributor annotations. Contributors flagged by quality control are removed later, at the cycle.`,
      `The cycle takes the first ${target} judgments by time, so it can run in the next few days without changing what goes in.`,
      `Retraining tab: ${siteOrigin(baseUrl)}/admin`,
    ].join("\n"),
  };
}

const sendMail = (mail) => createMailTransport().sendMail(mail);

/**
 * Sends the email when the next cycle's target is reached and has not been emailed yet.
 * Returns `{ sent, reason, target }`. A failed send is only logged, but a failed read
 * or claim throws, so callers need a try/catch.
 *
 * @param {import("mongodb").Db} db
 * @param {{ send?: (mail: object) => Promise<unknown> }} [options] `send` is
 *   passed in by tests, so no test ever sends a real email.
 */
export async function notifyRetrainingReady(db, { send = sendMail } = {}) {
  const to = (process.env.RETRAINING_NOTIFY_EMAIL || "").trim();
  // Nothing counted or claimed, so setting it later still sends the email for
  // a target already reached
  if (!to) return { sent: false, reason: "no-address" };

  const progress = await readRetrainingProgress(db);
  const target = progress.nextRetrainingAt;
  if (progress.judgmentsUntilNext !== 0) return { sent: false, reason: "not-ready", target };

  const settings = db.collection("settings");
  let claim;
  try {
    claim = await settings.updateOne(
      { _id: RETRAINING_NOTICE_ID },
      { $addToSet: { notifiedTargets: target } },
      { upsert: true },
    );
  } catch (err) {
    // Two first-ever claims at once: the other one created the document
    if (err?.code === 11000) return { sent: false, reason: "already-notified", target };
    throw err;
  }
  if (claim.upsertedCount !== 1 && claim.modifiedCount !== 1) {
    return { sent: false, reason: "already-notified", target };
  }

  try {
    await send(buildRetrainingReadyMail({ to, progress }));
  } catch (err) {
    console.error(`[Retraining notice] The email for ${target} judgments could not be sent, the next session end tries again:`, err);
    try {
      await settings.updateOne({ _id: RETRAINING_NOTICE_ID }, { $pull: { notifiedTargets: target } });
    } catch (releaseErr) {
      console.error(`[Retraining notice] Could not release ${target}, no email will come for it until it is removed from settings.${RETRAINING_NOTICE_ID}:`, releaseErr);
    }
    return { sent: false, reason: "send-failed", target };
  }

  // When each target was reached, on record. Counts only, no user fields.
  await logTelemetryEvent({
    event: "RETRAINING_READY",
    target,
    contributorJudgments: progress.contributorJudgments,
    contributorAnnotations: progress.contributorAnnotations,
    cycle: progress.retrainingCyclesRun + 1,
  });
  return { sent: true, target };
}
