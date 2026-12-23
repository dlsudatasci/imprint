/**
 * Where the practice's card goes: beside what the step points at, never over it, and
 * always inside the screen. Rectangles are { left, top, width, height } in viewport
 * px.
 *
 * Several places are tried around the targets, then around what to avoid, then along
 * the top and bottom of the screen. The first that covers no target and the least of
 * what to avoid wins. With `near`, the places next to that rectangle come first.
 */

/** The card's distance from the screen's edges, and from its target */
export const CARD_MARGIN = 8;
export const CARD_GAP = 12;

const area = (r) => Math.max(0, r.width) * Math.max(0, r.height);

function overlap(a, b) {
  const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

/** The smallest rectangle holding all of these, or null for none */
export function unionRect(rects) {
  const list = (rects ?? []).filter((r) => r && area(r) > 0);
  if (list.length === 0) return null;
  const left = Math.min(...list.map((r) => r.left));
  const top = Math.min(...list.map((r) => r.top));
  const right = Math.max(...list.map((r) => r.left + r.width));
  const bottom = Math.max(...list.map((r) => r.top + r.height));
  return { left, top, width: right - left, height: bottom - top };
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

function around(block, card, gap) {
  const centerX = block.left + block.width / 2 - card.width / 2;
  const centerY = block.top + block.height / 2 - card.height / 2;
  return {
    below: { left: centerX, top: block.top + block.height + gap },
    above: { left: centerX, top: block.top - gap - card.height },
    right: { left: block.left + block.width + gap, top: centerY },
    left: { left: block.left - gap - card.width, top: centerY },
  };
}

/**
 * The card's top-left corner, { left, top, side }. `prefer` is "side" on a laptop
 * (right and left first) or "vertical" on a phone or tablet.
 */
export function placeCard({ targets = [], avoid = [], card, viewport, prefer = "vertical", margin = CARD_MARGIN, gap = CARD_GAP, near = null }) {
  const inside = ({ left, top }) => ({
    left: clamp(left, margin, viewport.width - card.width - margin),
    top: clamp(top, margin, viewport.height - card.height - margin),
  });
  const order = prefer === "side" ? ["right", "left", "below", "above"] : ["below", "above", "right", "left"];
  const blocks = [unionRect(targets), ...avoid, unionRect([...targets, ...avoid])].filter((b) => b && area(b) > 0);
  const candidates = [];
  // Kept next to `near`: above it, beside it, below it. Taken whenever it
  // covers no target, whatever else it covers.
  if (near && area(near) > 0) {
    const spots = around(near, card, gap);
    for (const side of ["above", "right", "left", "below"]) candidates.push({ side, preferred: true, ...inside(spots[side]) });
  }
  for (const block of blocks) {
    const spots = around(block, card, gap);
    for (const side of order) candidates.push({ side, ...inside(spots[side]) });
  }
  const centred = (viewport.width - card.width) / 2;
  // In the middle of a gap between two targets, one above the other
  const stacked = targets.filter((t) => t && area(t) > 0).sort((a, b) => a.top - b.top);
  for (let i = 0; i < stacked.length; i++) {
    for (let j = i + 1; j < stacked.length; j++) {
      const above = stacked[i];
      const below = stacked[j];
      const room = below.top - (above.top + above.height);
      if (room < card.height) continue;
      candidates.push({ side: "between", ...inside({ left: centred, top: above.top + above.height + (room - card.height) / 2 }) });
    }
  }
  // Along the top and the bottom of the screen, centred
  candidates.push({ side: "top", ...inside({ left: centred, top: margin }) });
  candidates.push({ side: "bottom", ...inside({ left: centred, top: viewport.height - card.height - margin }) });

  let best = null;
  for (const spot of candidates) {
    const rect = { left: spot.left, top: spot.top, width: card.width, height: card.height };
    const onTargets = targets.reduce((sum, t) => sum + overlap(rect, t), 0);
    const onAvoid = avoid.reduce((sum, t) => sum + overlap(rect, t), 0);
    const score = onTargets * 1e6 + onAvoid;
    if (spot.preferred && onTargets === 0) {
      best = { ...spot, score };
      break;
    }
    if (!best || score < best.score) best = { ...spot, score };
    if (score === 0) break;
  }
  return { left: Math.round(best.left), top: Math.round(best.top), side: best.side };
}

/** Whether the card at this place covers any target */
export function coversTarget(place, card, targets) {
  const rect = { left: place.left, top: place.top, width: card.width, height: card.height };
  return targets.some((t) => overlap(rect, t) > 0);
}

/** The lit parts' margin and corner radius, CSS px, as the tour's spotlight */
export const SPOTLIGHT_PAD = 6;
export const SPOTLIGHT_RADIUS = 10;

function roundedRect({ left, top, width, height }, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const right = left + width;
  const bottom = top + height;
  return `M${left + r} ${top}H${right - r}A${r} ${r} 0 0 1 ${right} ${top + r}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${left + r}A${r} ${r} 0 0 1 ${left} ${bottom - r}V${top + r}A${r} ${r} 0 0 1 ${left + r} ${top}Z`;
}

const overlaps = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
const bounds = (a, b) => {
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  return { left, top, width: Math.max(a.left + a.width, b.left + b.width) - left, height: Math.max(a.top + a.height, b.top + b.height) - top };
};

/**
 * The dimmed overlay as one path, with a rounded cut-out around each lit part.
 * Parts that overlap are cut out as one, since an even-odd fill would darken where
 * two cut-outs cross.
 */
export function spotlightPath(holes, width, height, { pad = SPOTLIGHT_PAD, radius = SPOTLIGHT_RADIUS } = {}) {
  const kept = (holes ?? [])
    .filter((h) => h && h.width > 0 && h.height > 0)
    .map((h) => ({ left: h.left - pad, top: h.top - pad, width: h.width + 2 * pad, height: h.height + 2 * pad }));
  // Merge until no two cross: a merged part can reach a third
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < kept.length && !merged; i++) {
      for (let j = i + 1; j < kept.length; j++) {
        if (!overlaps(kept[i], kept[j])) continue;
        kept[i] = bounds(kept[i], kept[j]);
        kept.splice(j, 1);
        merged = true;
        break;
      }
    }
  }
  return [`M0 0H${width}V${height}H0Z`, ...kept.map((h) => roundedRect(h, radius))].join("");
}

/**
 * Where to scroll so the lit part is in the middle of the screen, or its top near
 * the screen's top when it is taller. Null when it is already there.
 */
export function centringScroll({ region, viewportHeight, scrollY, maxScroll, margin = 16 }) {
  if (!region || region.height <= 0) return null;
  const top = region.top + scrollY;
  const desired = region.height <= viewportHeight - 2 * margin
    ? top + region.height / 2 - viewportHeight / 2
    : top - margin;
  const next = Math.round(clamp(desired, 0, Math.max(0, maxScroll)));
  return Math.abs(next - scrollY) < 2 ? null : next;
}

/**
 * Where to scroll a laptop's page so a question and its photo are both on screen, or
 * null to stay. When they do not both fit, the question is wholly on screen with as
 * much of the photo as fits.
 */
export function photoAndQuestionScroll({ photo, question, viewportHeight, scrollY, maxScroll, margin = 16 }) {
  const valid = (r) => r && r.height > 0;
  if (!valid(question)) return valid(photo) ? centringScroll({ region: photo, viewportHeight, scrollY, maxScroll, margin }) : null;
  if (!valid(photo)) return centringScroll({ region: question, viewportHeight, scrollY, maxScroll, margin });
  const top = Math.min(photo.top, question.top);
  const bottom = Math.max(photo.top + photo.height, question.top + question.height);
  if (top >= margin && bottom <= viewportHeight - margin) return null;
  let desired;
  if (bottom - top <= viewportHeight - 2 * margin) {
    desired = scrollY + top + (bottom - top) / 2 - viewportHeight / 2;
  } else {
    // In page px: the scroll positions that keep the question on screen, and
    // within them the one closest to the photo's bottom at the screen's bottom
    const qTop = question.top + scrollY;
    const qBottom = qTop + question.height;
    const pBottom = photo.top + photo.height + scrollY;
    const lowest = qBottom - viewportHeight + margin;
    const highest = qTop - margin;
    // A question taller than the screen: its top, where it starts
    desired = highest < lowest ? highest : clamp(pBottom - viewportHeight + margin, lowest, highest);
  }
  const next = Math.round(clamp(desired, 0, Math.max(0, maxScroll)));
  return Math.abs(next - scrollY) < 2 ? null : next;
}
