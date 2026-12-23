import { isTaxonomyCategory } from "@/util/taxonomy";
import { isDecidedForObjects, isNotAnObject } from "@/util/suggestionJudgment";
import { normalizeMark } from "@/util/boxGeometry";
import { computeIoU } from "@/util/validators/qualityMetrics";

/** Progress of the annotator's Objects step, for the card under the canvas. */

// Same order as the tool's sortedAnnotations, so toDecideIds follows the order
// the card lists the boxes in
const byId = (a, b) => String(a.id).localeCompare(String(b.id));

export function summarizeObjectStep(annotations = []) {
  const boxes = [...(annotations || [])].sort(byId);
  const suggestions = boxes.filter((b) => !b.editable);
  const drawnBoxes = boxes.filter((b) => b.editable);
  const keptBoxes = suggestions.filter((b) => b.selected === true);
  // Real boxes with no category from the list yet: a box just drawn or added, usually
  const unlabeledIds = [...keptBoxes, ...drawnBoxes].filter((b) => !isTaxonomyCategory(b.comment)).map((b) => b.id);

  return {
    suggestions: suggestions.length,
    decided: suggestions.filter(isDecidedForObjects).length,
    kept: keptBoxes.length,
    notAnObject: suggestions.filter((b) => b.selected !== true && isNotAnObject(b)).length,
    drawn: drawnBoxes.length,
    unlabeled: unlabeledIds.length,
    unlabeledIds,
    toDecideIds: suggestions.filter((b) => !isDecidedForObjects(b)).map((b) => b.id),
  };
}

/**
 * The boxes that block Next (validateObjectStep): suggestions still to decide, and
 * boxes with no category.
 */
export function unfinishedObjectIds(annotations = []) {
  const { toDecideIds, unlabeledIds } = summarizeObjectStep(annotations);
  return [...toDecideIds, ...unlabeledIds];
}

/**
 * Pairs of real boxes that overlap almost completely, usually one drawn over a
 * suggestion instead of keeping it. Shown as a note and never blocks.
 */
export function findNearDuplicates(annotations = [], threshold = 0.8) {
  const real = [...(annotations || [])]
    .filter((b) => b && b.mark && !isNotAnObject(b) && (b.editable || b.selected === true))
    .sort(byId);
  const pairs = [];
  for (let i = 0; i < real.length; i++) {
    for (let j = i + 1; j < real.length; j++) {
      const iou = computeIoU(normalizeMark(real[i].mark), normalizeMark(real[j].mark));
      if (iou >= threshold) pairs.push({ a: real[i], b: real[j], iou });
    }
  }
  return pairs;
}

/**
 * The boxes with the given ones first, otherwise in the same order. The chips scroll
 * sideways, so a box left to finish could be out of sight.
 */
export function toDecideFirst(boxes = [], toDecideIds = []) {
  const toDecide = new Set(toDecideIds || []);
  const list = boxes || [];
  return [...list.filter((box) => toDecide.has(box.id)), ...list.filter((box) => !toDecide.has(box.id))];
}
