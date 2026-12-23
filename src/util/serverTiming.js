/**
 * The Server-Timing header for /api/annotationGet: how long each part of the route
 * took, in Chrome's Timing tab. Names from a fixed list and durations only, never data.
 */

/** The parts of annotationGet, in the order they run */
export const SERVER_TIMING_NAMES = Object.freeze(["auth", "check", "draw", "prepare", "save"]);

/**
 * `mark(name)` records the ms since the previous mark, and `header()` gives the
 * header's value. A name not on the list is refused.
 */
export function serverTimer(now = () => performance.now()) {
  let last = now();
  const marks = [];
  return {
    mark(name) {
      if (!SERVER_TIMING_NAMES.includes(name)) throw new Error(`Unknown Server-Timing name: ${name}`);
      const at = now();
      marks.push({ name, dur: Math.max(0, at - last) });
      last = at;
    },
    header() {
      return marks.map(({ name, dur }) => `${name};dur=${dur.toFixed(1)}`).join(", ");
    },
  };
}
