import { useEffect, useRef, useState } from "react";

/**
 * How far the page has scrolled through a tall track with a sticky frame, 0 to 1:
 * from when the frame starts to stick, or `lead` px earlier, to when it lets go.
 *
 * `frameHeight` is the frame's own height, not window.innerHeight, which changes as
 * a phone's address bar shows and hides and would make the preview jump.
 */
export function progressFromRect(trackTop, trackHeight, frameHeight, lead = 0) {
  const distance = trackHeight - frameHeight;
  if (!(distance > 0) || !Number.isFinite(trackTop)) return 0;
  const early = lead > 0 ? lead : 0;
  const p = (early - trackTop) / (distance + early);
  return p <= 0 ? 0 : p > 1 ? 1 : p;
}

/**
 * Eases the shown value toward the scrolled one, so a mouse wheel's jumps do not
 * make the cursor jump.
 */
export function stepToward(shown, target, rate = 0.2) {
  const gap = target - shown;
  if (Math.abs(gap) < 0.0005) return target;
  return shown + gap * rate;
}

/**
 * Where the frame sticks, in px from the top of the window (under the navbar).
 * Anything that is not a length counts as 0.
 */
export function stickyTop(frame) {
  if (typeof window === "undefined" || !frame) return 0;
  const top = parseFloat(window.getComputedStyle(frame).top);
  return Number.isFinite(top) ? top : 0;
}

/**
 * The track's scroll progress, eased. The animation loop runs only while the shown
 * value is still moving, so an idle page does no work. `lead` is a share of the
 * frame's height.
 */
export function useScrollProgress(trackRef, frameRef, { enabled = true, lead = 0 } = {}) {
  const [progress, setProgress] = useState(0);
  const shown = useRef(0);
  const target = useRef(0);
  const raf = useRef(0);

  useEffect(() => {
    if (!enabled) return undefined;
    const track = trackRef.current;
    const frame = frameRef.current;
    if (!track || !frame) return undefined;

    const tick = () => {
      shown.current = stepToward(shown.current, target.current);
      setProgress(shown.current);
      raf.current = shown.current === target.current ? 0 : requestAnimationFrame(tick);
    };
    const read = () => {
      const rect = track.getBoundingClientRect();
      target.current = progressFromRect(rect.top - stickyTop(frame), rect.height, frame.clientHeight, lead * frame.clientHeight);
      if (!raf.current) raf.current = requestAnimationFrame(tick);
    };

    // Arriving partway down (a reload, a link to an anchor) starts there, without easing in
    const first = track.getBoundingClientRect();
    shown.current = target.current = progressFromRect(first.top - stickyTop(frame), first.height, frame.clientHeight, lead * frame.clientHeight);
    setProgress(shown.current);

    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [trackRef, frameRef, enabled, lead]);

  return progress;
}
