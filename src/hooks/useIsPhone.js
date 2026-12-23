import { useEffect, useState } from "react";
import { isPhone } from "@/util/validators/deviceTelemetry";

/**
 * Whether this is a phone: a finger as the primary pointer and a shorter side
 * under 600 px, the rule telemetry uses too. `null` until it runs in the browser.
 */
export function useIsPhone() {
  const [phone, setPhone] = useState(null);

  useEffect(() => {
    const coarsePointer = Boolean(window.matchMedia?.("(pointer: coarse)")?.matches);
    const screenMinSide = window.screen ? Math.min(window.screen.width, window.screen.height) : undefined;
    setPhone(isPhone({ coarsePointer, screenMinSide }));
  }, []);

  return phone;
}
