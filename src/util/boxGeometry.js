/**
 * Box geometry shared by the annotation tool and the submit route. A box drawn up or to
 * the left has a negative size, which computeIoU cannot take, so normalizeMark fixes
 * it.
 */

/** Side of the square model copy made in pipeline Step 3 (preprocessing). */
export const MODEL_COPY_SIZE = 640;

/**
 * The smallest box the model is trained on: about 20 by 20 px, as an area so thin poles
 * stay.
 */
export const MIN_MODEL_AREA_PX = 400;

const isPositiveFinite = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;

/** A copy with x, y at the top-left corner and a positive width and height. */
export function normalizeMark(mark) {
  const { x, y, width, height } = mark;
  return {
    ...mark,
    x: Math.min(x, x + width),
    y: Math.min(y, y + height),
    width: Math.abs(width),
    height: Math.abs(height),
  };
}

/** Normalizes the mark and clips it to the image. Unchanged when the size is unknown. */
export function clampMark(mark, imageWidth, imageHeight) {
  if (!isPositiveFinite(imageWidth) || !isPositiveFinite(imageHeight)) return mark;
  const m = normalizeMark(mark);
  const x1 = Math.min(Math.max(m.x, 0), imageWidth);
  const y1 = Math.min(Math.max(m.y, 0), imageHeight);
  const x2 = Math.min(Math.max(m.x + m.width, 0), imageWidth);
  const y2 = Math.min(Math.max(m.y + m.height, 0), imageHeight);
  return { ...m, x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/**
 * Moves a point beside the photo onto its edge, since the canvas has empty bands there.
 * Unchanged when the size is unknown.
 */
export function clampPointToImage(x, y, imageWidth, imageHeight) {
  if (!isPositiveFinite(imageWidth) || !isPositiveFinite(imageHeight)) return { x, y };
  return { x: Math.min(Math.max(x, 0), imageWidth), y: Math.min(Math.max(y, 0), imageHeight) };
}

/**
 * Moves the box, without resizing it, so it stays inside the photo. A larger one keeps
 * to the top-left. Unchanged when the size is unknown.
 */
export function keepMarkInside(mark, imageWidth, imageHeight) {
  if (!mark || !isPositiveFinite(imageWidth) || !isPositiveFinite(imageHeight)) return mark;
  const m = normalizeMark(mark);
  const x = Math.min(Math.max(m.x, 0), Math.max(0, imageWidth - m.width));
  const y = Math.min(Math.max(m.y, 0), Math.max(0, imageHeight - m.height));
  return { ...m, x, y };
}

export function markArea(mark) {
  return Math.abs(mark.width) * Math.abs(mark.height);
}

/** The box's area in the model's 640 by 640 copy of the image. */
export function modelCopyArea(mark, imageWidth, imageHeight) {
  const scale = MODEL_COPY_SIZE / Math.max(imageWidth, imageHeight);
  return markArea(mark) * scale * scale;
}

/** True when the box is under the minimum size. False if the image size is unknown. */
export function isBelowMinimumSize(mark, imageWidth, imageHeight) {
  if (!mark || !isPositiveFinite(imageWidth) || !isPositiveFinite(imageHeight)) return false;
  return modelCopyArea(mark, imageWidth, imageHeight) < MIN_MODEL_AREA_PX;
}

/** A drawn box thinner than this, in screen px, is thrown away as an accidental click. */
export const MIN_DRAWN_BOX_CANVAS_PX = 5;

/** True when a newly drawn box is too thin to keep, given the image-to-canvas scale. */
export function isTooSmallToKeep(mark, scale = 1) {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return Math.abs(mark.width) * s < MIN_DRAWN_BOX_CANVAS_PX || Math.abs(mark.height) * s < MIN_DRAWN_BOX_CANVAS_PX;
}

/**
 * A point just inside the box's top-left corner, however small it is. Not the centre,
 * where a smaller box may be.
 */
export function pointInsideMark(mark) {
  const m = normalizeMark(mark);
  return { x: m.x + Math.min(1, m.width / 2), y: m.y + Math.min(1, m.height / 2) };
}

/**
 * Tiny boxes are hard to click, so a click that hits no box also selects a small one
 * within NEAR_HIT_CANVAS_PX. Larger boxes keep the strict rule, so one can be drawn
 * right beside them.
 */
export const SMALL_BOX_CANVAS_PX = 12;
export const NEAR_HIT_CANVAS_PX = 6;

/** Distance from a point to a box, 0 inside it. Image pixels. */
export function distanceToMark(mark, x, y) {
  const m = normalizeMark(mark);
  const dx = Math.max(m.x - x, 0, x - (m.x + m.width));
  const dy = Math.max(m.y - y, 0, y - (m.y + m.height));
  return Math.hypot(dx, dy);
}

/**
 * The small box nearest a click that missed every box, or null. `scale` is image to
 * canvas. A finger passes its own, larger tolerances.
 */
export function pickNearSmallBox(marks, x, y, scale = 1, { nearPx = NEAR_HIT_CANVAS_PX, smallPx = SMALL_BOX_CANVAS_PX } = {}) {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const tolerance = nearPx / s;
  let best = null;
  let bestDistance = Infinity;
  (marks || []).forEach((mark, index) => {
    if (!mark) return;
    const shorterSide = Math.min(Math.abs(mark.width), Math.abs(mark.height)) * s;
    if (shorterSide >= smallPx) return;
    const d = distanceToMark(mark, x, y);
    if (d <= tolerance && d < bestDistance) {
      best = index;
      bestDistance = d;
    }
  });
  return best;
}
