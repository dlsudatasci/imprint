/**
 * Where the answers sheet rests, as its visible height in px, footer included.
 * BottomSheet passes the heights it measured.
 *
 *   collapsed  the header and the footer
 *   half       half the screen below the top bar
 *   full       all of it but 8 px, so the top bar's edge still shows
 *   panel      while a box is open: its panel and the footer, at most 60%
 *
 * With `compact` (the full-screen photo), collapsed is the handle alone. On a phone held
 * sideways, half goes to full, since it would show next to nothing.
 *
 * The sheet never rests higher than its content needs.
 */

export const SNAP_ORDER = Object.freeze(["collapsed", "half", "full"]);
/** A release faster than this (px per ms) goes one step in its direction */
export const FLICK_VELOCITY = 0.5;
export const FULL_GAP_PX = 8;
export const HALF_SHARE = 0.5;
export const PANEL_MAX_SHARE = 0.6;
/** Compact: the least of the scrolling part worth stopping at half for, px */
export const MIN_HALF_BODY_PX = 160;
/** The scrolling part's top border, px, which its height includes */
export const BODY_EDGE_PX = 1;
/**
 * How fast a release slows, per ms. A scroll view's is 0.998. The release lands velocity
 * × rate / (1 − rate) px further on.
 */
export const DECELERATION_RATE = 0.99;
/** The spring's response, s: how quickly it reaches its point. No bounce. */
export const SPRING_RESPONSE_S = 0.3;

const nonNegative = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

/** The four resting positions from the measured heights, px. */
export function snapPoints({ container, header, footer, panel = 0, compact = false, inset = 0 }) {
  const c = nonNegative(container);
  // `panel` is the scrolling part's content, px: the open box's panel, or the lists
  const content = nonNegative(panel);
  if (compact) {
    const collapsed = nonNegative(header) + nonNegative(inset);
    // The handle and the footer, which is on the screen once the sheet is up
    const frame = nonNegative(header) + nonNegative(footer);
    // All of the content, and no more; unmeasured, the screen's height
    const fit = content > 0 ? frame + content + BODY_EDGE_PX : Infinity;
    const full = Math.max(collapsed, Math.min(c - FULL_GAP_PX, fit));
    const middle = Math.min(full, Math.max(collapsed, Math.round(c * HALF_SHARE)));
    const half = middle - frame < MIN_HALF_BODY_PX ? full : middle;
    const panelPoint = Math.min(full, Math.max(collapsed, content > 0 ? fit : frame));
    return { collapsed, half, full, panel: panelPoint };
  }
  const collapsed = nonNegative(header) + nonNegative(footer);
  const fit = content > 0 ? collapsed + content + BODY_EDGE_PX : Infinity;
  const full = Math.max(collapsed, Math.min(c - FULL_GAP_PX, fit));
  const half = Math.min(full, Math.max(collapsed, Math.round(c * HALF_SHARE)));
  const panelPoint = Math.min(full, Math.max(collapsed, Math.min(content > 0 ? fit : collapsed, Math.round(c * PANEL_MAX_SHARE))));
  return { collapsed, half, full, panel: panelPoint };
}

/** A position while dragging, held between collapsed and full. */
export function clampSheet(position, points) {
  return Math.min(points.full, Math.max(points.collapsed, position));
}

/** Where a release at this speed (px per ms, positive upwards) comes to rest, as a scroll view slows. */
export function projectRelease(position, velocity) {
  const v = Number.isFinite(velocity) ? velocity : 0;
  return position + (v * DECELERATION_RATE) / (1 - DECELERATION_RATE);
}

/**
 * Where the sheet goes when the finger lifts: the point nearest where the release would
 * come to rest. A flick (over 0.5 px/ms, positive upwards) always goes at least one step
 * from `from`.
 */
export function nearestSnap(position, velocity, points, from, names = SNAP_ORDER) {
  const ordered = [...names].sort((a, b) => points[a] - points[b]);
  const nearestTo = (y) =>
    ordered.reduce((best, name, i) => (Math.abs(points[name] - y) < Math.abs(points[ordered[best]] - y) ? i : best), 0);
  let target = nearestTo(projectRelease(position, velocity));
  if (Math.abs(velocity) > FLICK_VELOCITY) {
    let index = ordered.indexOf(from);
    // Not one of these names: start from the point nearest where the drag ended
    if (index < 0) index = nearestTo(position);
    const up = velocity > 0;
    // The next point along that is at a different height
    let step = index;
    while (step + (up ? 1 : -1) >= 0 && step + (up ? 1 : -1) < ordered.length) {
      step += up ? 1 : -1;
      if (points[ordered[step]] !== points[ordered[index]]) break;
    }
    if (up ? points[ordered[target]] < points[ordered[step]] : points[ordered[target]] > points[ordered[step]]) target = step;
  }
  return ordered[target];
}

/**
 * One step of a critically damped spring, exact whatever `dt` is (s). No overshoot, which
 * would open a gap above the footer.
 */
export function springStep(displacement, velocity, dt, response = SPRING_RESPONSE_S) {
  const w = (2 * Math.PI) / response;
  const e = Math.exp(-w * dt);
  const b = velocity + w * displacement;
  return { x: (displacement + b * dt) * e, v: (velocity - w * b * dt) * e };
}
