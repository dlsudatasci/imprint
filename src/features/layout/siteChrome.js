import { createContext, useContext, useEffect } from "react";

/**
 * Lets a full-screen page take the navbar and footer away. They are not rendered
 * at all: only covering them would leave their links in reach of the keyboard
 * and screen readers. Outside a provider the hook does nothing.
 */
export const SiteChromeContext = createContext(null);

/** Hides the navbar and footer while `hide` is true and this component is mounted. */
export function useHideSiteChrome(hide) {
  const setHidden = useContext(SiteChromeContext)?.setHidden;
  useEffect(() => {
    if (!setHidden) return undefined;
    setHidden(Boolean(hide));
    return () => setHidden(false);
  }, [setHidden, hide]);
}
