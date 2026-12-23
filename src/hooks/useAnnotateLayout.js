import { useEffect, useState } from "react";

/**
 * Which layout the annotation tool uses: "sheet" (the answers in a bottom sheet)
 * under 1024 px and wherever a finger is the primary pointer, else "desktop". By
 * width alone, an iPad would switch between the two as it is turned.
 */

/** The widest the sheet layout goes with a mouse, CSS px */
export const SHEET_MAX_WIDTH_PX = 1023.98;
export const SHEET_LAYOUT_QUERY = `(max-width: ${SHEET_MAX_WIDTH_PX}px)`;
/** A finger is the primary pointer: a phone or a tablet */
export const TOUCH_DEVICE_QUERY = "(pointer: coarse)";

/** The layout for a viewport this many CSS px wide, on a touch device or not. */
export function layoutFor(width, coarsePointer = false) {
  return coarsePointer === true || width <= SHEET_MAX_WIDTH_PX ? "sheet" : "desktop";
}

/** `null` until it runs in the browser, then live: it follows a resize or a rotation. */
export function useAnnotateLayout() {
  const [layout, setLayout] = useState(null);

  useEffect(() => {
    const narrow = window.matchMedia?.(SHEET_LAYOUT_QUERY);
    const touch = window.matchMedia?.(TOUCH_DEVICE_QUERY);
    if (!narrow) {
      setLayout(layoutFor(window.innerWidth));
      return undefined;
    }
    const evaluate = () => setLayout(narrow.matches || touch?.matches === true ? "sheet" : "desktop");
    evaluate();
    if (!narrow.addEventListener) return undefined;
    narrow.addEventListener("change", evaluate);
    touch?.addEventListener?.("change", evaluate);
    return () => {
      narrow.removeEventListener("change", evaluate);
      touch?.removeEventListener?.("change", evaluate);
    };
  }, []);

  return layout;
}
