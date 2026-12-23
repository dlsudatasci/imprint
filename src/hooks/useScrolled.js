import { useEffect, useState } from "react";

/**
 * Whether the page has scrolled past `threshold` px. `false` on the server and
 * on the first render, so the two agree.
 */
export function useScrolled(threshold = 0) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const read = () => setScrolled(window.scrollY > threshold);
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, [threshold]);
  return scrolled;
}
