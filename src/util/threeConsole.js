import { setConsoleFunction, getConsoleFunction } from "three";

/**
 * Keeps one known warning out of the browser console: @react-three/fiber 9 still uses
 * THREE.Clock, which three.js has deprecated. Every other message passes through.
 * Remove this once fiber 10 is installed.
 */
export const CLOCK_DEPRECATION =
  "THREE.THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.";

/** three.js's console output, less the Clock deprecation. */
export function threeConsole(type, message, ...params) {
  if (type === "warn" && message === CLOCK_DEPRECATION) return;
  const first = params[0];
  if ((type === "warn" || type === "error") && first && first.isStackTrace) {
    console[type](first.getError(message));
    return;
  }
  console[type](message, ...params);
}

/**
 * Sets it as three.js's console function, unless there is one. Call before a <Canvas>
 * mounts.
 */
export function quietClockDeprecation() {
  if (!getConsoleFunction()) setConsoleFunction(threeConsole);
}
