/** Keeps a tour card beside its target: the card shrinks and its text scrolls. */
// The card's gap from its target (the arrow and spotlight padding) and from the screen's edge, px
export const CARD_GAP_PX = 28;
export const SCREEN_EDGE_PX = 10;
// Never shorter than this: the title, a few lines and Back and Next
export const CARD_MIN_PX = 180;

/**
 * The room for a card on one side of a target ("top" or "bottom"), px, less the gaps
 * and never under CARD_MIN_PX.
 */
export function roomBeside(target, side, viewportHeight) {
  const room = side === "top"
    ? target.top - CARD_GAP_PX - SCREEN_EDGE_PX
    : viewportHeight - target.bottom - CARD_GAP_PX - SCREEN_EDGE_PX;
  return Math.max(CARD_MIN_PX, Math.floor(room));
}

/**
 * A Floating UI middleware that caps the card at the room beside its target. It runs
 * after the library picks the side with the most room.
 */
export const fitBesideTarget = {
  name: "fitBesideTarget",
  fn({ placement, elements }) {
    const side = placement.startsWith("bottom") ? "bottom" : "top";
    const max = `${roomBeside(elements.reference.getBoundingClientRect(), side, window.innerHeight)}px`;
    if (elements.floating.style.getPropertyValue("--tour-max-h") === max) return {};
    elements.floating.style.setProperty("--tour-max-h", max);
    return { reset: { rects: true } };
  },
};

// How many frames in a row a target must keep its place to count as still,
// and the longest a step waits for that
export const STILL_FRAMES = 6;
export const STILL_MAX_MS = 2000;

/**
 * Resolves once the element has kept still for STILL_FRAMES frames, or after
 * STILL_MAX_MS. The tour library measures a highlight once, so a step measured while
 * the answers sheet slides would have it in the wrong place.
 */
export function whenStill(selector, { frame = (f) => requestAnimationFrame(f), now = () => performance.now() } = {}) {
  return new Promise((resolve) => {
    const started = now();
    let last = null;
    let still = 0;
    const check = () => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      const place = r ? `${Math.round(r.top)},${Math.round(r.left)},${Math.round(r.height)}` : "none";
      still = place === last ? still + 1 : 0;
      last = place;
      if (still >= STILL_FRAMES || now() - started > STILL_MAX_MS) resolve();
      else frame(check);
    };
    frame(check);
  });
}
