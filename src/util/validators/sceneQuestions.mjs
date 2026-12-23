/**
 * Step 3's questions, the one place their rules live. A sidewalk is asked all six. With
 * only a path, the four in SIDEWALK_ONLY_KEYS stay null.
 *
 * Every numbered answer runs worst to best, and higher is better
 * (validators/sceneScale.mjs). Older rows have earlier questions:
 * - surfaceCondition was kept with redefined answers, and overallAccessibility with new
 *   labels.
 * - walkability and the no_sidewalk width are not asked any more.
 * - surfaceEvenness 1 (Uneven) was offered from 9 to 13 Nov 2026. A stored 1 counts as
 *   not answered. Until 13 Nov 2026, Sloped meant a tilt along the length.
 */
/**
 * Stored values for Sidewalk Width: Narrow, Limited, Wide. The names stay, so older
 * rows can be compared.
 */
export const SIDEWALK_WIDTH_OPTIONS = Object.freeze(["one_person", "two_people", "three_or_more"]);

/** The numbered answers of set 2 and the top of each scale */
export const SCENE_NUMBERED = Object.freeze({ overallAccessibility: 5, surfaceEvenness: 3, surfaceCondition: 3 });

/** The Evenness values offered: Sloped (tilts sideways) and Flat. Not 1, Uneven. */
export const EVENNESS_OPTIONS = Object.freeze([2, 3]);

/** Stored values for Surface Type, which has no order */
export const SURFACE_TYPE_OPTIONS = Object.freeze(["concrete", "tiles", "pavers", "unpaved"]);

/** The answers a set 2 sceneLevel holds, and nothing else */
export const SCENE_KEYS = Object.freeze(["sidewalkWidth", "overallAccessibility", "surfaceEvenness", "surfaceType", "surfaceCondition", "roadBarrier"]);

export function emptySceneLevel() {
  return { sidewalkWidth: null, overallAccessibility: null, surfaceEvenness: null, surfaceType: null, surfaceCondition: null, roadBarrier: null };
}

const given = (v) => v !== null && v !== undefined;

/**
 * Whether an answer counts as given. false does, but a stored Evenness of 1 (Uneven) is
 * asked again.
 */
export function isSceneAnswered(key, value) {
  if (!given(value)) return false;
  if (key === "surfaceEvenness") return EVENNESS_OPTIONS.includes(value);
  return true;
}

/** The questions asked only when Step 1 says there is a sidewalk, not a path */
export const SIDEWALK_ONLY_KEYS = Object.freeze(["sidewalkWidth", "surfaceType", "surfaceCondition", "roadBarrier"]);

/** The questions a sceneLevel must answer, in the order shown: all six, or two for a path */
export function requiredSceneKeys(hasSidewalk = true) {
  return SCENE_KEYS.filter((k) => hasSidewalk !== false || !SIDEWALK_ONLY_KEYS.includes(k));
}

/** How much of Step 3 is answered, for the line at the top of the phone's answers sheet */
export function sceneProgress(scene, hasSidewalk = true) {
  const s = scene || {};
  const keys = requiredSceneKeys(hasSidewalk);
  return { answered: keys.filter((k) => isSceneAnswered(k, s[k])).length, required: keys.length };
}
