import { useEffect, useLayoutEffect } from "react";

/**
 * useLayoutEffect in the browser, for work that must happen before the first
 * paint. On the server it is useEffect, since React warns about the other there.
 */
export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;
