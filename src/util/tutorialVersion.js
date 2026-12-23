/**
 * The tutorial's length and version, by role. Contributors do one photo (version 2).
 * Those who did the earlier one, with three photos, have no `tutorialVersion`, which
 * counts as 1. Annotators do three photos (version 1).
 */
export const TUTORIAL_IMAGE_COUNTS = Object.freeze({ contributor: 1, annotator: 3 });
export const TUTORIAL_VERSIONS = Object.freeze({ contributor: 2, annotator: 1 });

/** How many photos the tutorial has for this role */
export function tutorialImageCount(isAnnotator = false) {
  return isAnnotator ? TUTORIAL_IMAGE_COUNTS.annotator : TUTORIAL_IMAGE_COUNTS.contributor;
}

/** The version of the tutorial this role does now */
export function tutorialVersionFor(isAnnotator = false) {
  return isAnnotator ? TUTORIAL_VERSIONS.annotator : TUTORIAL_VERSIONS.contributor;
}

/** The submit button's label on the tutorial's last photo, both roles */
export const FINISH_TUTORIAL_LABEL = "Finish Tutorial";
