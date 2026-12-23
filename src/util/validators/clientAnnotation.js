import { isDecidedForObjects, isNotAnObject } from "@/util/suggestionJudgment";
import { SIDEWALK_QUESTION_COPY } from "@/features/annotate/sidewalkQuestionCopy";
import { isTaxonomyCategory } from "@/util/taxonomy";
import { realObjects } from "@/features/annotate/obstructionStep";
import { validateSidewalkMask } from "@/util/validators/sidewalkMask";
import { requiredSceneKeys, isSceneAnswered } from "@/util/validators/sceneQuestions.mjs";

/** Contributors' Step 1 unanswered */
export const PRESENCE_MISSING = "Please say whether there is a sidewalk.";

/** A Step 3 question unanswered, by its key */
export const SCENE_MISSING = Object.freeze({
  sidewalkWidth: "Please choose the sidewalk width.",
  overallAccessibility: "Please rate how easy it is to get through.",
  surfaceEvenness: "Please say whether the walking surface tilts sideways.",
  surfaceType: "Please choose what the surface is made of.",
  surfaceCondition: "Please rate the surface condition.",
  roadBarrier: "Please say whether anything separates the sidewalk from the road.",
});

/** The ids of these boxes, for the tool to open the first one still to fix */
const idsOf = (boxes) => boxes.map((box) => box?.id).filter((id) => id != null);

/**
 * The annotator's Objects step: every suggestion is kept or marked Not an object, and
 * every real box has one of the 18 categories. A failure lists its boxes (`boxIds`), so
 * the tool can open one.
 */
export function validateObjectStep(existingAnnotations, { words = "pointer" } = {}) {
  const boxes = existingAnnotations || [];
  const undecided = boxes.filter((box) => !box.editable && !isDecidedForObjects(box));
  if (undecided.length > 0) {
    return {
      valid: false,
      error: `Please ${words === "touch" ? "tap" : "click"} Keep or Not an object on every suggested box.`,
      boxIds: idsOf(undecided),
    };
  }
  const real = boxes.filter((box) => box.editable || box.selected === true);
  const unlabeled = real.filter((box) => !isTaxonomyCategory(box.comment));
  if (unlabeled.length > 0) {
    return { valid: false, error: "Please choose a category from the list for every box.", boxIds: idsOf(unlabeled) };
  }
  return { valid: true };
}

/**
 * The annotator's Obstructions step. Unmarked objects become a No only once the
 * annotator confirms it, so a No is never recorded by default.
 */
export function validateObstructionStep({ annotations, confirmed }) {
  if (realObjects(annotations).length === 0) return { valid: true };
  if (confirmed !== true) {
    return {
      valid: false,
      error: "Please tick the box to confirm that the objects you did not mark do not obstruct the sidewalk.",
    };
  }
  return { valid: true };
}

/**
 * The annotator's Sidewalk step: no half-drawn shape, and an outline that
 * validateSidewalkMask accepts.
 */
export function validateSidewalkStep({ askSidewalk, mask, hasDraft, imageWidth, imageHeight }) {
  if (!askSidewalk) return { valid: true };
  if (hasDraft) return { valid: false, error: "Finish or cancel the shape you are drawing." };
  const result = validateSidewalkMask(mask, imageWidth, imageHeight);
  return result.valid ? { valid: true } : { valid: false, error: result.message };
}

/**
 * Every check before an image is sent. A contributor's failure names the part of the
 * screen to show ("presence", "objects" or "scene"), and lists its boxes (`boxIds`).
 *
 * With only a path (hasSidewalk false), boxes have no sidewalk answer and Step 3 has
 * two questions. A roadBarrier of false is an answer.
 */
export function validateAnnotationForSubmit({
  existingAnnotations,
  newObjects,
  selectedObjects,
  sceneLevel,
  hasSidewalk = null,
  isAnnotator = false,
  obstructionsConfirmed = false,
  askSidewalk = false,
  sidewalkMask = null,
  sidewalkDraftOpen = false,
  imageWidth,
  imageHeight,
  words = "pointer",
}) {
  if (isAnnotator) {
    const objects = validateObjectStep(existingAnnotations, { words });
    if (!objects.valid) return objects;
    const sidewalk = validateSidewalkStep({
      askSidewalk,
      mask: sidewalkMask,
      hasDraft: sidewalkDraftOpen,
      imageWidth,
      imageHeight,
    });
    if (!sidewalk.valid) return sidewalk;
    return validateObstructionStep({ annotations: existingAnnotations, confirmed: obstructionsConfirmed });
  }

  // Contributors' Step 1 comes before everything
  if (hasSidewalk !== true && hasSidewalk !== false) {
    return { valid: false, section: "presence", error: PRESENCE_MISSING };
  }
  const pathOnly = hasSidewalk === false;

  // Contributors: every real box says first whether it is on the sidewalk, unless there
  // is only a path. One that is not needs nothing more.
  const noSidewalkAnswer = (el) => !pathOnly && !isNotAnObject(el) && typeof el.onSidewalk !== "boolean";
  const suggestions = (existingAnnotations || []).filter((el) => !el.editable);
  const suggestionsWithoutSidewalk = suggestions.filter(noSidewalkAnswer);
  if (suggestionsWithoutSidewalk.length > 0) {
    return { valid: false, section: "objects", error: SIDEWALK_QUESTION_COPY.incomplete, boxIds: idsOf(suggestionsWithoutSidewalk) };
  }

  const unconfirmed = suggestions.filter((el) => !el.selected && !el.isRejected);

  if (unconfirmed.length > 0) {
    return { valid: false, section: "objects", error: "Please answer Yes or No for every object before submitting.", boxIds: idsOf(unconfirmed) };
  }

  const objectsToValidate = [...(newObjects || []), ...(selectedObjects || [])];
  const unlabeled = objectsToValidate.filter((object) => !object.comment || object.comment === "---");
  if (unlabeled.length > 0) {
    return {
      valid: false,
      section: "objects",
      error: "You have an unlabeled object. Please select a label for all the boxes.",
      boxIds: idsOf(unlabeled),
    };
  }

  // Drawn boxes after their category, as their panel asks
  const drawnWithoutSidewalk = (newObjects || []).filter(noSidewalkAnswer);
  if (drawnWithoutSidewalk.length > 0) {
    return { valid: false, section: "objects", error: SIDEWALK_QUESTION_COPY.incomplete, boxIds: idsOf(drawnWithoutSidewalk) };
  }

  const confirmedExisting = (existingAnnotations || []).filter(
    (el) => !el.editable && !el.isRejected
  );
  const allBoxes = [...confirmedExisting, ...(newObjects || [])];
  const unanswered = (object) => object.obstructs === undefined || object.obstructs === null;
  const unrated = (object) => object.obstructs === true && (object.severity === undefined || object.severity === null);
  // The first box failing either check decides the message; the boxes listed
  // are every one failing that same check
  const first = allBoxes.find((object) => unanswered(object) || unrated(object));
  if (first) {
    if (unanswered(first)) {
      const where = pathOnly ? "the path" : "the sidewalk";
      return { valid: false, section: "objects", error: `Please indicate whether each object obstructs ${where}.`, boxIds: idsOf(allBoxes.filter(unanswered)) };
    }
    return { valid: false, section: "objects", error: "Please rate the severity of each obstruction (1–5).", boxIds: idsOf(allBoxes.filter(unrated)) };
  }

  // Step 3: six questions for a sidewalk, two for a path, in order. An
  // Evenness of 1 (Uneven, no longer offered) is asked again.
  const scene = sceneLevel || {};
  for (const key of requiredSceneKeys(hasSidewalk)) {
    if (!isSceneAnswered(key, scene[key])) {
      return { valid: false, section: "scene", error: SCENE_MISSING[key] };
    }
  }

  return { valid: true };
}
