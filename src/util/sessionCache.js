/**
 * The session in progress, kept in localStorage since the page reloads between images.
 * The server's copy is the real one: when anything here is missing or broken, callers
 * ask /api/annotationGet.
 *
 * Clear a key with `removeItem`: storing `null` writes the text "null", which is truthy.
 */

const TOTAL_KEY = "annotationTotalCount";
const CURRENT_KEY = "annotationCurrentCount";
const DATA_KEY = "annotationSetData";
const TUTORIAL_KEY = "annotationIsTutorial";
// The furthest image reached (the tutorial and every session): going back
// keeps the later images done, and the progress strip can open any image up
// to it, forward as well as back
const REACHED_KEY = "annotationReachedCount";

const hasStorage = () => typeof window !== "undefined" && !!window.localStorage;

/** Reads a JSON value, returning null rather than throwing on corrupt data. */
export function readSessionData() {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(DATA_KEY);
    if (!raw || raw === "null" || raw === "undefined") return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Reads a counter, returning null for missing, "null", or non-numeric values. */
export function readCount(key) {
  if (!hasStorage()) return null;
  const parsed = parseInt(window.localStorage.getItem(key), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export const readTotalCount = () => readCount(TOTAL_KEY);
export const readCurrentCount = () => readCount(CURRENT_KEY);
export const readReachedCount = () => readCount(REACHED_KEY);

/** The furthest image reached. */
export function writeReachedCount(reached) {
  if (!hasStorage()) return;
  window.localStorage.setItem(REACHED_KEY, String(reached));
}

/**
 * The furthest image reached: the saved one, never behind the image on screen or past
 * the last. An older copy has none, so it is the image on screen.
 */
export function reachedFor(current, total) {
  const saved = readReachedCount();
  const reached = Math.max(current, saved ?? current);
  return Number.isFinite(total) && total > 0 ? Math.min(total, reached) : reached;
}

/**
 * Writes any part of the cached session, and leaves the rest. A whole session (with its
 * `total`) always gets its `reached` too, so a new one never keeps an earlier one's.
 *
 * @param {{ total?: number, current?: number, data?: unknown, reached?: number }} fields
 */
export function writeSession({ total = undefined, current = undefined, data = undefined, reached = undefined } = {}) {
  if (!hasStorage()) return;
  if (total !== undefined) {
    const start = Number.isInteger(current) && current > 0 ? current : 1;
    const furthest = Number.isInteger(reached) && reached >= start ? Math.min(reached, total) : start;
    window.localStorage.setItem(REACHED_KEY, String(furthest));
  }
  if (total !== undefined) window.localStorage.setItem(TOTAL_KEY, String(total));
  if (current !== undefined) window.localStorage.setItem(CURRENT_KEY, String(current));
  if (data !== undefined) window.localStorage.setItem(DATA_KEY, JSON.stringify(data));
}

export function writeCurrentCount(current) {
  if (!hasStorage()) return;
  window.localStorage.setItem(CURRENT_KEY, String(current));
}

/** Drops the cached session entirely. Use on logout, abandon, and completion. */
export function clearSession() {
  if (!hasStorage()) return;
  window.localStorage.removeItem(TOTAL_KEY);
  window.localStorage.removeItem(CURRENT_KEY);
  window.localStorage.removeItem(DATA_KEY);
  window.localStorage.removeItem(TUTORIAL_KEY);
  window.localStorage.removeItem(REACHED_KEY);
}

/** True when a usable batch is cached locally. */
export function hasCachedSession() {
  return readTotalCount() !== null && readCurrentCount() !== null && !!readSessionData();
}

export function writeTutorialFlag(isTutorial) {
  if (!hasStorage()) return;
  if (isTutorial) {
    window.localStorage.setItem(TUTORIAL_KEY, "true");
  } else {
    window.localStorage.removeItem(TUTORIAL_KEY);
  }
}

export function readTutorialFlag() {
  if (!hasStorage()) return false;
  return window.localStorage.getItem(TUTORIAL_KEY) === "true";
}

export const SESSION_KEYS = { TOTAL_KEY, CURRENT_KEY, DATA_KEY, TUTORIAL_KEY, REACHED_KEY };
