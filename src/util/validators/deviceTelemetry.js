/**
 * The device fields of each submitted image's telemetry. The server keeps only allowed
 * values, and works out the browser family from the User-Agent header, which is never
 * stored.
 */

export const INPUT_TYPES = Object.freeze(["mouse", "touch", "pen", "mixed", "none"]);
export const LAYOUTS = Object.freeze(["desktop", "sheet"]);
export const DEVICE_CLASSES = Object.freeze(["phone", "tablet", "desktop"]);

/** A coarse pointer on a screen whose shorter side is under this many CSS px is a phone. */
export const PHONE_MAX_SIDE_PX = 600;

const POINTER_TYPES = new Set(["mouse", "touch", "pen"]);

/** The pointer types used on the photo for one image, as one value. */
export function summarizeInputTypes(types) {
  const used = [...new Set(types || [])].filter((t) => POINTER_TYPES.has(t));
  if (used.length === 0) return "none";
  if (used.length === 1) return used[0];
  return "mixed";
}

/** "phone", "tablet" or "desktop", from the primary pointer and the screen's shorter side. */
export function classifyDevice({ coarsePointer, screenMinSide } = {}) {
  if (coarsePointer !== true) return "desktop";
  return Number.isFinite(screenMinSide) && screenMinSide < PHONE_MAX_SIDE_PX ? "phone" : "tablet";
}

/** A phone: a finger as the primary pointer, and a shorter side under 600 CSS px. */
export function isPhone({ coarsePointer, screenMinSide } = {}) {
  return classifyDevice({ coarsePointer, screenMinSide }) === "phone";
}

/**
 * The browser family. The order matters, since each browser's text also names those it
 * is built on.
 */
export function classifyBrowser(ua) {
  if (typeof ua !== "string" || ua.length === 0) return "other";
  if (/SamsungBrowser\//.test(ua)) return "samsung";
  if (/\b(Edg|EdgA|EdgiOS)\//.test(ua)) return "edge";
  if (/\b(OPR|OPiOS)\//.test(ua)) return "other";
  if (/\b(Firefox|FxiOS)\//.test(ua)) return "firefox";
  if (/\b(CriOS|Chrome|Chromium)\//.test(ua)) return "chrome";
  if (/\bVersion\/[\d.]+.*Safari\//.test(ua)) return "safari";
  return "other";
}

const isIntIn = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
const isNumberIn = (min, max) => (v) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const oneOf = (list) => (v) => list.includes(v);

/** Each device field and the values it may take. */
export const DEVICE_FIELD_RULES = Object.freeze({
  inputType: oneOf(INPUT_TYPES),
  layout: oneOf(LAYOUTS),
  deviceClass: oneOf(DEVICE_CLASSES),
  viewportWidth: isIntIn(1, 20000),
  viewportHeight: isIntIn(1, 20000),
  photoDisplayWidth: isNumberIn(0, 20000),
  devicePixelRatio: isNumberIn(0.1, 10),
  maxZoom: isNumberIn(1, 5),
  loupeShownCount: isIntIn(0, 10000),
  boxesAddedWithButton: isIntIn(0, 10000),
  // The full-screen photo on phones: times entered and time spent, per image
  focusModeCount: isIntIn(0, 10000),
  focusModeMs: isIntIn(0, 86400000),
});

/**
 * The telemetry with each device field kept only when its value is allowed. A
 * browserFamily from the client is dropped, since the server sets it.
 */
export function sanitizeDeviceTelemetry(telemetry) {
  if (!telemetry || typeof telemetry !== "object" || Array.isArray(telemetry)) return {};
  const out = { ...telemetry };
  delete out.browserFamily;
  for (const [field, allowed] of Object.entries(DEVICE_FIELD_RULES)) {
    if (field in out && !allowed(out[field])) delete out[field];
  }
  return out;
}

// A week: an image left open overnight, or over a weekend, is the case the
// idle check is for, so the range is wide
const QC_MAX_MS = 7 * 86400000;
const isMs = isIntIn(0, QC_MAX_MS);
const isMsOrNull = (v) => v === null || isMs(v);

/**
 * The timing the quality checks need: the longest idle gap, the time from it to submit,
 * and each time to answer.
 */
export const QC_FIELD_RULES = Object.freeze({
  msLongestIdle: isMs,
  msFromLastIdleToSubmit: isMsOrNull,
});

/**
 * The telemetry with the quality-check timing kept only when its value is allowed.
 * Annotators are not screened, so theirs is dropped.
 */
export function sanitizeQcTelemetry(telemetry, { isAnnotator = false } = {}) {
  if (!telemetry || typeof telemetry !== "object" || Array.isArray(telemetry)) return {};
  const out = { ...telemetry };
  for (const [field, allowed] of Object.entries(QC_FIELD_RULES)) {
    if (field in out && (isAnnotator || !allowed(out[field]))) delete out[field];
  }
  if (Array.isArray(out.suggestionConfidences)) {
    out.suggestionConfidences = out.suggestionConfidences.map((entry) => {
      if (!entry || typeof entry !== "object" || !("msToAnswer" in entry)) return entry;
      if (!isAnnotator && isMsOrNull(entry.msToAnswer)) return entry;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose
      const { msToAnswer, ...rest } = entry;
      return rest;
    });
  }
  return out;
}

/**
 * The tour in a real session: how often it was opened on the photo, and for how long.
 * The step timings include that time, so the analysis can take it out.
 */
export const TOUR_FIELD_RULES = Object.freeze({
  tourOpens: isIntIn(0, 1000),
  msTourOpen: isMs,
});

/**
 * The telemetry with the tour fields kept only when allowed. Annotators have no tour in
 * sessions.
 */
export function sanitizeTourTelemetry(telemetry, { isAnnotator = false } = {}) {
  if (!telemetry || typeof telemetry !== "object" || Array.isArray(telemetry)) return {};
  const out = { ...telemetry };
  for (const [field, allowed] of Object.entries(TOUR_FIELD_RULES)) {
    if (field in out && (isAnnotator || !allowed(out[field]))) delete out[field];
  }
  return out;
}
