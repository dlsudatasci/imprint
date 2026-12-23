/**
 * Hiding boxes on the photo, so that one can be drawn or fitted where boxes crowd. A
 * hidden box is not drawn and cannot be clicked. It is a view setting only: nothing is
 * stored, and every box shows again in the next step and on the next image.
 */

/** The hidden ids with this id added, or removed if it was hidden. Never mutates. */
export function toggleHiddenId(ids, id) {
  const list = Array.isArray(ids) ? ids : [];
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** The hidden ids without this id. Returns the same array when nothing changes. */
export function withoutHiddenId(ids, id) {
  const list = Array.isArray(ids) ? ids : [];
  return list.includes(id) ? list.filter((x) => x !== id) : list;
}

/**
 * Double-tap where a hidden box was to show it again. Two taps count when the second
 * is within DOUBLE_TAP_MS and `reach` of the first. Each is { at, x, y }, `at` in ms.
 */
export const DOUBLE_TAP_MS = 400;

/**
 * @param {{ at: number, x: number, y: number } | null | undefined} previous
 * @param {{ at: number, x: number, y: number } | null | undefined} current
 * @param {{ withinMs?: number, reach?: number }} [options]
 */
export function isDoubleTap(previous, current, { withinMs = DOUBLE_TAP_MS, reach } = {}) {
  if (!previous || !current || !(reach > 0)) return false;
  const elapsed = current.at - previous.at;
  return elapsed >= 0 && elapsed <= withinMs && Math.hypot(current.x - previous.x, current.y - previous.y) <= reach;
}

export const BOX_VISIBILITY_COPY = Object.freeze({
  hide: (label) => `Hide ${label} on the photo`,
  show: (label) => `Show ${label} on the photo`,
  hiddenCount: (n) => (n === 1 ? "1 box hidden" : `${n} boxes hidden`),
  showAll: "Show all",
  // Every box hidden at once, and the open box hidden from its panel
  hideAll: "Hide all",
  hideOpen: "Hide this box on the photo",
  // The button above an open box's panel on a phone or tablet
  hideShort: "Hide on photo",
});
