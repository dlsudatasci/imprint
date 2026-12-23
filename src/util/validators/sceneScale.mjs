/**
 * Which way the numbered scene answers run. Until 22 Oct 2026, 1 was the best answer.
 * Since then higher is better, and an annotation answered that way carries sceneScale:
 * 2. A row without it is on the old scale and stays as it was stored, so read every
 * answer through toCurrentScale.
 *
 * On the current scale:
 *
 *   overallAccessibility  1 Not accessible ... 5 Easily accessible
 *   surfaceCondition      1 Difficult or dangerous, 2 Some difficulty, 3 Easy to traverse
 *   walkability           1 Uncomfortable, 2 Somewhat uncomfortable, 3 Comfortable
 *
 * These are the labels of the time. validators/sceneQuestions.mjs has the later ones.
 * surfaceEvenness came later, so it was never on the old scale. Widths and surface
 * types are words, and are never turned round.
 */
export const SCENE_SCALE = 2;

/** The top of each numbered answer's scale. */
export const SCENE_SCALE_TOP = Object.freeze({ surfaceCondition: 3, walkability: 3, overallAccessibility: 5 });

/** An old-scale answer on the new scale. Anything that is not one of the scale's whole numbers is left as it is. */
export function flipAnswer(value, top) {
  if (value === null || value === undefined || typeof value === "boolean") return value;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > top) return value;
  return top + 1 - n;
}

/**
 * The answers on the current scale. `scale` is the row's sceneScale. Only the numbered
 * ones change. Null for no answers.
 */
export function toCurrentScale(sceneLevel, scale) {
  if (!sceneLevel || typeof sceneLevel !== "object") return null;
  if (scale === SCENE_SCALE) return sceneLevel;
  const out = { ...sceneLevel };
  for (const [key, top] of Object.entries(SCENE_SCALE_TOP)) {
    if (key in out) out[key] = flipAnswer(out[key], top);
  }
  return out;
}

/** An annotation's (or reference entry's) answers on the new scale */
export function sceneAnswersOf(record) {
  return record ? toCurrentScale(record.sceneLevel, record.sceneScale) : null;
}

/**
 * The same for one numbered answer, as a MongoDB expression. A missing answer gives
 * null.
 */
export function currentScaleExpr(key) {
  const top = SCENE_SCALE_TOP[key];
  if (!top) throw new Error(`Not a numbered scene answer: ${key}`);
  const field = `$sceneLevel.${key}`;
  return {
    $cond: [
      { $eq: ["$sceneScale", SCENE_SCALE] },
      field,
      { $cond: [{ $isNumber: field }, { $subtract: [top + 1, field] }, null] },
    ],
  };
}

