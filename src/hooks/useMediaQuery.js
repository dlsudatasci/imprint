import { useEffect, useState } from "react";

/**
 * A media query's live answer. `null` until it runs in the browser, so the
 * server's HTML matches the first render and a caller can wait for the answer.
 */
export function useMediaQuery(query) {
  const [match, setMatch] = useState(null);
  useEffect(() => {
    const list = typeof window !== "undefined" ? window.matchMedia?.(query) : null;
    if (!list) {
      setMatch(false);
      return undefined;
    }
    setMatch(list.matches);
    const onChange = (event) => setMatch(event.matches);
    list.addEventListener?.("change", onChange);
    return () => list.removeEventListener?.("change", onChange);
  }, [query]);
  return match;
}

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
