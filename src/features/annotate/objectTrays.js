import { NOT_AN_OBJECT, isOffSidewalk } from "@/util/suggestionJudgment";
import { formatLabel } from "@/util/buildDisplayLabels";
import { sceneProgress } from "@/util/validators/sceneQuestions.mjs";

/**
 * The contributor's lists of answers under the photo: which list each box is in, and
 * the lists' words. Every box is in exactly one: still to decide, Not obstructions,
 * Obstructions or Not an object.
 *
 * A box that is not on the sidewalk is not an obstruction, so it is listed with the
 * other No answers. With only a path (`pathOnly`) boxes have no sidewalk answer.
 */

export const TRAYS = Object.freeze({
  toDecide: "toDecide",
  notObstructions: "notObstructions",
  obstructions: "obstructions",
  removed: "removed",
});

const FALLBACK_LABEL = "Select a category";

export const TRAY_COPY = Object.freeze({
  toDecideTitle: "Still to decide",
  allAnswered: "Every object is answered.",
  noObjects: "No suggestions in this image. Draw a box around any object on the sidewalk we missed.",
  // Only a path
  noObjectsPath: "No suggestions in this image. Draw a box around any object on the path we missed.",
  notObstructions: "Not obstructions",
  obstructions: "Obstructions",
  removed: "Not an object",
  drawnTitle: "Drawn by you",
  fallbackLabel: FALLBACK_LABEL,
  // The top of the answers sheet on a phone or tablet
  next: "Next",
  // The first row of the sheet, beside Show all and Hide all
  stepHeading: "Step 2: Identify Objects and Obstructions",
  noObjectsTouch: "No suggestions in this image. Tap Add box for any object on the sidewalk we missed.",
  // Only a path
  noObjectsTouchPath: "No suggestions in this image. Tap Add box for any object on the path we missed.",
});

/**
 * "Step 3: Rate the Sidewalk, 1 of 6 answered", counted by sceneQuestions.mjs. A
 * roadBarrier of false counts as an answer.
 */
export function sceneProgressLine(sceneLevel, hasSidewalk = true) {
  const { answered, required } = sceneProgress(sceneLevel, hasSidewalk);
  return `Step 3: Rate the Sidewalk, ${answered} of ${required} answered`;
}

/**
 * Which list a box belongs to, or null for anything that is not a box. A box with no
 * sidewalk answer is still to decide, unless there is only a path. The rest follows
 * validateAnnotationForSubmit.
 */
export function trayOf(box, { pathOnly = false } = {}) {
  if (box == null || typeof box !== "object") return null;
  if (!box.editable && box.comment === NOT_AN_OBJECT) return TRAYS.removed;
  if (!pathOnly && box.onSidewalk === false) return TRAYS.notObstructions;
  if (!pathOnly && box.onSidewalk !== true) return TRAYS.toDecide;
  if (!box.editable) {
    if (box.selected === true) return TRAYS.obstructions;
    if (box.isRejected === true) return TRAYS.notObstructions;
    return TRAYS.toDecide;
  }
  if (box.obstructs === true) return TRAYS.obstructions;
  if (box.obstructs === false) return TRAYS.notObstructions;
  return TRAYS.toDecide;
}

/** A box's name in the lists. A Not an object box is named by the model's own category ("Car"), since its label only repeats that. */
function trayLabel(box, tray, labels) {
  const original = box.initialState?.comment;
  const removedLabel = tray === TRAYS.removed && original && original !== NOT_AN_OBJECT ? formatLabel(original) : null;
  return removedLabel || labels?.get(box.id) || formatLabel(box.comment) || FALLBACK_LABEL;
}

/**
 * The lists for a set of boxes, in the order given. Each item is { id, label, drawn,
 * offSidewalk }. `total` leaves out the boxes marked Not an object, and `answered`
 * counts the two answer lists.
 *
 * @param {Array<object> | null | undefined} boxes
 * @param {{ labels?: Map<string, string | null>, pathOnly?: boolean }} [options]
 */
export function buildTrays(boxes, { labels, pathOnly = false } = {}) {
  const trays = { toDecide: [], notObstructions: [], obstructions: [], removed: [] };
  for (const box of boxes || []) {
    const tray = trayOf(box, { pathOnly });
    if (!tray) continue;
    trays[tray].push({
      id: box.id,
      label: trayLabel(box, tray, labels),
      drawn: box.editable === true,
      offSidewalk: isOffSidewalk(box),
    });
  }
  const answered = trays.notObstructions.length + trays.obstructions.length;
  return { ...trays, total: answered + trays.toDecide.length, answered };
}

/**
 * Empty slots after a list's chips, which show that answers will go there: three while
 * it is empty, one once it has chips, none when nothing is left to decide.
 * `objectCount` includes the boxes marked Not an object.
 */
export function ghostSlotCount(itemCount, toDecideCount, objectCount) {
  if (objectCount === 0) return 3;
  if (!toDecideCount) return 0;
  return itemCount === 0 ? 3 : 1;
}

/**
 * What each chip at the top of a phone's answers sheet says about its box:
 *
 *   toDecide        no answer yet
 *   noSeverity      answered Yes with no severity, which also stops Next Image
 *   obstruction     answered Yes
 *   notObstruction  answered No, to either question
 *   removed         Not an object
 */
export const PEEK_STATUS = Object.freeze({
  toDecide: "toDecide",
  noSeverity: "noSeverity",
  obstruction: "obstruction",
  notObstruction: "notObstruction",
  removed: "removed",
});

export const PEEK_TAG = Object.freeze({
  toDecide: "To decide",
  noSeverity: "No severity",
  obstruction: "Obstruction",
  notObstruction: "Not an obstruction",
  removed: "Not an object",
});

const LEFT = new Set([PEEK_STATUS.toDecide, PEEK_STATUS.noSeverity]);

/** A contributor's object as its chip shows it, or null for anything that is not a box. */
export function peekStatus(box, { askSeverity = true, pathOnly = false } = {}) {
  const tray = trayOf(box, { pathOnly });
  if (tray === TRAYS.toDecide) return PEEK_STATUS.toDecide;
  if (tray === TRAYS.removed) return PEEK_STATUS.removed;
  if (tray === TRAYS.notObstructions) return PEEK_STATUS.notObstruction;
  if (tray === TRAYS.obstructions) return askSeverity && box.severity == null ? PEEK_STATUS.noSeverity : PEEK_STATUS.obstruction;
  return null;
}

/**
 * The chips, { id, label, drawn, status }, what is left to answer first. `left` counts
 * those and `nextId` is the first of them, for Next.
 *
 * @param {Array<object> | null | undefined} boxes
 * @param {{ labels?: Map<string, string | null>, askSeverity?: boolean, pathOnly?: boolean }} [options]
 */
export function buildPeekChips(boxes, { labels, askSeverity = true, pathOnly = false } = {}) {
  const items = [];
  for (const box of boxes || []) {
    const status = peekStatus(box, { askSeverity, pathOnly });
    if (!status) continue;
    items.push({ id: box.id, label: trayLabel(box, trayOf(box, { pathOnly }), labels), drawn: box.editable === true, status });
  }
  const left = items.filter((item) => LEFT.has(item.status));
  return {
    chips: [...left, ...items.filter((item) => !LEFT.has(item.status))],
    left: left.length,
    nextId: left.length > 0 ? left[0].id : null,
  };
}
