import { categoryKey } from "@/util/categoryOptions";

/**
 * Moving between a session's images. The progress strip asks and the tool moves, since
 * only the tool knows whether this image has changes to send first.
 */

/** The window event the strip sends, with the image to open (1-based) as its detail */
export const GO_TO_IMAGE_EVENT = "imprint:go-to-image";

/** Asks the annotation tool to open image `target` (1-based). */
export function requestImage(target) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(GO_TO_IMAGE_EVENT, { detail: target }));
}

const round = (n) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n * 10) / 10 : null);

/**
 * A text that is the same exactly when an image's answers are the same: its answered
 * and drawn boxes, Step 1, Step 3 and the outline. Box order does not count, since it
 * changes on every click, nor do suggestions not answered yet. A category is read as
 * its option's value (matchCategory).
 */
export function answerSignature({ boxes = [], scene = null, hasSidewalk = null, mask = null } = {}) {
  const answered = (Array.isArray(boxes) ? boxes : [])
    .filter((b) => b && (b.editable || b.selected || b.isRejected))
    .map((b) => [
      String(b.id),
      Boolean(b.editable),
      typeof b.comment === "string" ? categoryKey(b.comment) : null,
      b.mark ? [round(b.mark.x), round(b.mark.y), round(b.mark.width), round(b.mark.height)] : null,
      Boolean(b.selected),
      Boolean(b.isRejected),
      b.obstructs ?? null,
      b.severity ?? null,
      b.onSidewalk ?? null,
    ])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return JSON.stringify({ boxes: answered, scene: scene ?? null, hasSidewalk: hasSidewalk ?? null, mask: mask ?? null });
}

/**
 * What leaving an image takes. All numbers are 1-based:
 *   "stay"   nowhere to go: this image, outside the session, or past the furthest reached
 *   "send"   sent before and changed since: send it again, then go
 *   "finish" the same for an annotator, who finishes it from its last step
 *   "go"     nothing to send
 */
export function leaveAction({ current, target, reached, total, changed, isAnnotator = false }) {
  if (!Number.isInteger(target) || target < 1 || target === current) return "stay";
  if (Number.isInteger(total) && total > 0 && target > total) return "stay";
  if (target > Math.max(current, reached ?? current)) return "stay";
  // Images before the furthest reached were all sent
  const sent = current < (reached ?? current);
  if (sent && changed) return isAnnotator ? "finish" : "send";
  return "go";
}

/** Said to an annotator who leaves a sent image with changes (no em dashes, no semicolons) */
export const FINISH_BEFORE_LEAVING = "You changed this photo. Go through its steps to Next Image to save the changes, then move to another photo.";
