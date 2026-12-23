import { NOT_AN_OBJECT } from "@/util/suggestionJudgment";

/**
 * The obstruction classifier's proposal as a hint. scripts/update-predictions.mjs
 * writes it onto each suggestion: `proposedObstructs` and `obstructionProbability`.
 * Without them there is no hint, and no setting is needed.
 *
 * It shows only on the obstruction question, and only for a proposal that the object
 * obstructs. It never picks an answer, and the probability is never shown.
 */

/** The panel's line, and the tutorial's sentence. No em dashes, no semicolons. */
export const PROPOSAL_HINT_COPY = Object.freeze({
  obstructs: "The model thinks this obstructs the sidewalk.",
  // Only a path: the obstruction question is about the path
  obstructsPath: "The model thinks this obstructs the path.",
  /** For the guide and the tour, shown whether or not proposals exist yet. */
  tutorial: "Sometimes, you will see what the model thinks. It can be wrong, so answer for you and from what you can see in the photo.",
});

/** True when the value is a proposal: true or false, nothing else. */
export const isProposal = (value) => typeof value === "boolean";

/** True when the hint is shown for this proposal: only one that the object obstructs. */
export const isShownProposal = (value) => value === true;

/** The panel's line for a proposal, or null when nothing is shown (false, or none). */
export function proposalHintText(proposedObstructs, { pathOnly = false } = {}) {
  if (!isShownProposal(proposedObstructs)) return null;
  return pathOnly ? PROPOSAL_HINT_COPY.obstructsPath : PROPOSAL_HINT_COPY.obstructs;
}

/** A record suggestion's probability, or null when it has none. */
export function recordProbability(entry) {
  const p = entry?.obstructionProbability;
  return typeof p === "number" && Number.isFinite(p) ? p : null;
}

/**
 * Whether the hint was on screen for a submitted box: the record proposes that it
 * obstructs, and the person reached the obstruction question. With only a path that is
 * the only question, so it was shown unless the box is Not an object. Always false for
 * annotators.
 *
 * `recordEntry` is always the image record's suggestion, never the request's.
 */
export function proposalWasShown(recordEntry, submittedBox, { isAnnotator = false, hasSidewalk = true } = {}) {
  if (isAnnotator) return false;
  if (!isShownProposal(recordEntry?.proposedObstructs) || !submittedBox) return false;
  if (hasSidewalk === false) return submittedBox.comment !== NOT_AN_OBJECT;
  return submittedBox.onSidewalk === true;
}
