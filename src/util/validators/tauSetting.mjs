/**
 * The suggestion threshold τ: only boxes at or above this confidence are shown. It is
 * one document in `settings`, written by scripts/set-tau.mjs:
 *
 *   { _id: "tau", value, modelVersion, chosenAt, validationPrecision, validationRecall }
 *
 * With no valid document it is 0.5. Each session keeps the τ it started with, so all of
 * its images are treated alike.
 *
 * No `@/` imports, since the script loads this with plain Node.
 */

export const DEFAULT_TAU = 0.5;
export const SETTINGS_COLLECTION = "settings";
export const TAU_SETTING_ID = "tau";
export const TAU_CHANGED_EVENT = "TAU_CHANGED";

const isUnitNumber = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;

/** True for a τ that can be used: a number from 0 to 1. */
export function isValidTau(value) {
  return isUnitNumber(value);
}

/** The τ a settings document gives, or the default when it is missing or not valid. */
export function tauFromSetting(doc) {
  return isValidTau(doc?.value) ? doc.value : DEFAULT_TAU;
}

/** The stored settings document, or null. */
export async function readTauSetting(db) {
  return db.collection(SETTINGS_COLLECTION).findOne({ _id: TAU_SETTING_ID });
}

/** The stored τ, or the default. */
export async function readTau(db) {
  return tauFromSetting(await readTauSetting(db));
}

/** The τ a session uses: the one it started with, else the stored one. */
export async function sessionTau(db, session) {
  return isValidTau(session?.tau) ? session.tau : readTau(db);
}

/**
 * What the admin Retraining tab shows. `isDefault` is true when nothing valid is
 * stored.
 */
export function tauSummary(doc) {
  if (!isValidTau(doc?.value)) {
    return { value: DEFAULT_TAU, isDefault: true, modelVersion: null, chosenAt: null, validationPrecision: null, validationRecall: null };
  }
  return {
    value: doc.value,
    isDefault: false,
    modelVersion: doc.modelVersion ?? null,
    chosenAt: doc.chosenAt ?? null,
    validationPrecision: doc.validationPrecision ?? null,
    validationRecall: doc.validationRecall ?? null,
  };
}

/** A detector version: letters, digits, dots, dashes and underscores, as det-v1-rfdetr-small */
export const DETECTOR_VERSION_PATTERN = /^[A-Za-z0-9][\w.-]*$/;

/**
 * The problems with set-tau.mjs's arguments, given as text. An empty list means they
 * are fine.
 */
export function validateTauArgs({ value, modelVersion, precision, recall } = {}) {
  const problems = [];
  const numberArg = (name, raw) => {
    if (raw === undefined) {
      problems.push(`--${name} is required`);
      return;
    }
    const n = Number(raw);
    if (String(raw).trim() === "" || !isUnitNumber(n)) problems.push(`--${name} must be a number from 0 to 1, not ${JSON.stringify(raw)}`);
  };
  numberArg("value", value);
  numberArg("precision", precision);
  numberArg("recall", recall);
  if (modelVersion === undefined) problems.push("--model-version is required");
  else if (!DETECTOR_VERSION_PATTERN.test(modelVersion)) problems.push(`--model-version must look like det-v1-rfdetr-small, not ${JSON.stringify(modelVersion)}`);
  return problems;
}

/** The settings document for valid arguments. */
export function buildTauSetting({ value, modelVersion, precision, recall }, now = new Date()) {
  return {
    _id: TAU_SETTING_ID,
    value: Number(value),
    modelVersion,
    chosenAt: now,
    validationPrecision: Number(precision),
    validationRecall: Number(recall),
  };
}

/**
 * Writes τ and logs TAU_CHANGED. Without `apply` it only reads. Returns { previous,
 * next, written }.
 */
export async function runSetTau(db, args, { apply = false, changedBy = null, now = new Date() } = {}) {
  const previous = await readTauSetting(db);
  const next = buildTauSetting(args, now);
  if (!apply) return { previous, next, written: false };

  await db.collection(SETTINGS_COLLECTION).replaceOne({ _id: TAU_SETTING_ID }, next, { upsert: true });
  await db.collection("telemetry_logs").insertOne({
    event: TAU_CHANGED_EVENT,
    changedBy,
    oldValue: isValidTau(previous?.value) ? previous.value : null,
    newValue: next.value,
    oldModelVersion: previous?.modelVersion ?? null,
    newModelVersion: next.modelVersion,
    validationPrecision: next.validationPrecision,
    validationRecall: next.validationRecall,
    timestamp: now,
  });
  return { previous, next, written: true };
}
