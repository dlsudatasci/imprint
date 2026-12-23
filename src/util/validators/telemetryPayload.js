import { isNotAnObject, isOffSidewalk } from "@/util/suggestionJudgment";
import { isTaxonomyCategory } from "@/util/taxonomy";
import { isProposal, proposalWasShown } from "@/util/modelProposal";
import { DEFAULT_TAU } from "@/util/validators/tauSetting.mjs";

const GEOMETRY_TOLERANCE_PX = 3;
// The suggestion threshold when none is given. The one in use is a setting
// (validators/tauSetting.mjs), sent with each batch by annotationGet.
const TAU_THRESHOLD = DEFAULT_TAU;

function filterAnnotationsByTau(annotations, tau) {
  const visible = [];
  const hidden = [];
  for (const ann of annotations) {
    if (ann.editable) {
      visible.push(ann);
    } else if (typeof ann.confidence === "number" && ann.confidence < tau) {
      hidden.push(ann);
    } else {
      visible.push(ann);
    }
  }
  return { visible, hidden };
}

// Annotators have no scene step. Their scene time is null rather than 0, so
// it does not read as a measured zero.
function computeStepTimings(mountTime, sceneStepStartMs, submitTime, { hasSceneStep = true } = {}) {
  if (!hasSceneStep) {
    return { msObjectStep: submitTime - mountTime, msSceneStep: null };
  }
  const sceneStart = sceneStepStartMs ?? submitTime;
  return {
    msObjectStep: sceneStart - mountTime,
    msSceneStep: submitTime - sceneStart,
  };
}

// Annotators: Objects, Sidewalk (model-development images only), then Obstructions.
// Each start time is the last time the step was entered, so time spent in a later step
// before going back counts toward the earlier one.
function computeAnnotatorStepTimings(mountTime, obstructionStepStartMs, submitTime, { sidewalkStepStartMs = null } = {}) {
  return {
    msObjectStep: (sidewalkStepStartMs ?? obstructionStepStartMs ?? submitTime) - mountTime,
    msSidewalkStep: sidewalkStepStartMs == null ? null : (obstructionStepStartMs ?? submitTime) - sidewalkStepStartMs,
    msObstructionStep: obstructionStepStartMs == null ? null : submitTime - obstructionStepStartMs,
    msSceneStep: null,
  };
}

// Times for two of the quality checks: idle for over 10 minutes and then submitted
// quickly, and suggestions answered too fast. The model repository applies the checks.
// Contributors only.
const IDLE_FLAG_MS = 10 * 60 * 1000;

/**
 * The gaps between interactions on one image. summarize() gives msLongestIdle, and
 * msFromLastIdleToSubmit, the time from the end of that gap to submit when it was over
 * 10 minutes, else null.
 */
function createIdleClock(startMs = Date.now()) {
  let last = startMs;
  let longest = 0;
  let longestEnd = startMs;
  return {
    note(at = Date.now()) {
      if (at < last) return;
      if (at - last > longest) {
        longest = at - last;
        longestEnd = at;
      }
      last = at;
    },
    summarize(submitMs = Date.now()) {
      let gap = longest;
      let end = longestEnd;
      if (submitMs - last > gap) {
        gap = submitMs - last;
        end = submitMs;
      }
      return {
        msLongestIdle: gap,
        msFromLastIdleToSubmit: gap > IDLE_FLAG_MS ? submitMs - end : null,
      };
    },
  };
}

/**
 * When each suggestion was first shown and first answered. Later answers do not move
 * either time. One already answered when first shown was restored after a refresh, so
 * its time stays null.
 */
function createAnswerClock() {
  const shownAt = new Map();
  const answeredAt = new Map();
  return {
    shown(id, at = Date.now()) {
      if (!shownAt.has(id)) shownAt.set(id, at);
    },
    answered(id, at = Date.now()) {
      if (shownAt.has(id) && !answeredAt.has(id)) answeredAt.set(id, at);
    },
    unknown(id) {
      if (!answeredAt.has(id)) answeredAt.set(id, null);
    },
    msToAnswer(id) {
      const answered = answeredAt.get(id);
      const shown = shownAt.get(id);
      return answered == null || shown == null ? null : answered - shown;
    },
  };
}

/**
 * What was done to an answered suggestion. A No is an answer, not a removal.
 *   - removed: marked Not an object
 *   - accepted: kept with the same category and the box within the 3 px tolerance
 *   - relabeled: the category changed to another of the 18
 *   - custom_category: the category changed to free text
 *   - modified: the box moved or resized beyond the tolerance
 *   - relabeled_and_modified, custom_category_and_modified: both changes
 *   - off_sidewalk: answered not on the sidewalk
 */
const SUGGESTION_DISPOSITIONS = Object.freeze([
  "removed",
  "accepted",
  "relabeled",
  "custom_category",
  "modified",
  "relabeled_and_modified",
  "custom_category_and_modified",
  "off_sidewalk",
]);

function categoryKey(comment) {
  return typeof comment === "string" ? comment.trim().toLowerCase().replace(/[\s_]+/g, "_") : "";
}

function suggestionDisposition(obj) {
  if (isNotAnObject(obj)) return "removed";
  if (isOffSidewalk(obj)) return "off_sidewalk";
  const init = obj.initialState;
  if (!init) return "accepted";
  const category = categoryKey(obj.comment);
  const categoryChanged = categoryKey(init.comment) !== category;
  const boxChanged =
    Math.abs(init.mark.x - obj.mark.x) > GEOMETRY_TOLERANCE_PX ||
    Math.abs(init.mark.y - obj.mark.y) > GEOMETRY_TOLERANCE_PX ||
    Math.abs(init.mark.width - obj.mark.width) > GEOMETRY_TOLERANCE_PX ||
    Math.abs(init.mark.height - obj.mark.height) > GEOMETRY_TOLERANCE_PX;
  if (!categoryChanged) return boxChanged ? "modified" : "accepted";
  const label = isTaxonomyCategory(category) ? "relabeled" : "custom_category";
  return boxChanged ? `${label}_and_modified` : label;
}

/**
 * One entry per answered suggestion: its id, confidence, disposition, answer, the
 * model's proposal and whether it was shown (proposalWasShown). Drawn boxes have their
 * own counts. msToAnswer gives a suggestion's time to answer, for contributors only.
 *
 * @param {Array<object>} annotations
 * @param {{ msToAnswer?: (id: string) => number | null, isAnnotator?: boolean, hasSidewalk?: boolean | null }} [options]
 */
function buildSuggestionConfidences(annotations, { msToAnswer, isAnnotator = false, hasSidewalk = true } = {}) {
  const result = [];
  for (const obj of annotations) {
    if (obj.editable) continue;
    if (!obj.isRejected && !obj.selected) continue;

    result.push({
      id: obj.id,
      confidence: obj.confidence ?? null,
      disposition: suggestionDisposition(obj),
      obstructs: typeof obj.obstructs === "boolean" ? obj.obstructs : null,
      proposedObstructs: isProposal(obj.proposedObstructs) ? obj.proposedObstructs : null,
      proposalShown: proposalWasShown(obj, obj, { isAnnotator, hasSidewalk }),
      ...(typeof msToAnswer === "function" ? { msToAnswer: msToAnswer(obj.id) } : {}),
    });
  }
  return result;
}

function buildGeometryChanges(annotations) {
  const result = [];
  for (const obj of annotations) {
    if (obj.editable || obj.isRejected || !obj.selected) continue;
    const init = obj.initialState;
    if (!init) continue;

    const dx = Math.abs(init.mark.x - obj.mark.x);
    const dy = Math.abs(init.mark.y - obj.mark.y);
    const dw = Math.abs(init.mark.width - obj.mark.width);
    const dh = Math.abs(init.mark.height - obj.mark.height);
    const deltaPx = Math.max(dx, dy, dw, dh);

    if (deltaPx > GEOMETRY_TOLERANCE_PX) {
      result.push({
        id: obj.id,
        originalBox: { x: init.mark.x, y: init.mark.y, w: init.mark.width, h: init.mark.height },
        finalBox: { x: obj.mark.x, y: obj.mark.y, w: obj.mark.width, h: obj.mark.height },
        deltaPx,
      });
    }
  }
  return result;
}

function buildLabelChanges(annotations) {
  const result = [];
  for (const obj of annotations) {
    if (obj.editable) continue;
    if (isNotAnObject(obj)) continue;
    if (!obj.selected && !obj.isRejected) continue;
    const init = obj.initialState;
    if (!init) continue;

    const normalizedInit = init.comment ? init.comment.toLowerCase().replace(/_/g, " ") : "";
    const normalizedObj = obj.comment ? obj.comment.toLowerCase().replace(/_/g, " ") : "";

    if (normalizedInit !== normalizedObj) {
      result.push({
        id: obj.id,
        originalLabel: init.comment || "",
        finalLabel: obj.comment || "",
      });
    }
  }
  return result;
}

// The count each disposition goes to, in SUGGESTION_DISPOSITIONS order
const DISPOSITION_COUNT_FIELDS = Object.freeze({
  removed: "removedSuggestionCount",
  accepted: "acceptedSuggestionCount",
  relabeled: "relabeledSuggestionCount",
  custom_category: "customCategorySuggestionCount",
  modified: "modifiedSuggestionCount",
  relabeled_and_modified: "relabeledAndModifiedSuggestionCount",
  custom_category_and_modified: "customCategoryAndModifiedSuggestionCount",
  off_sidewalk: "offSidewalkSuggestionCount",
});

/**
 * The image's counts. Each answered suggestion counts once, under its
 * suggestionDisposition. totalBoxesSubmitted counts every real object, and
 * obstructionCount and nonObstructionCount follow their answers.
 */
function buildSubmissionCounts(annotations) {
  const counts = { manualBoxCount: 0 };
  for (const field of Object.values(DISPOSITION_COUNT_FIELDS)) counts[field] = 0;
  let realSuggestionCount = 0;
  let obstructionCount = 0;
  let nonObstructionCount = 0;

  for (const obj of annotations) {
    if (obj.editable) {
      counts.manualBoxCount++;
      if (obj.obstructs === true) obstructionCount++;
      else if (obj.obstructs === false) nonObstructionCount++;
      continue;
    }
    if (!obj.isRejected && !obj.selected) continue;
    const disposition = suggestionDisposition(obj);
    counts[DISPOSITION_COUNT_FIELDS[disposition]]++;
    if (disposition === "removed") continue;

    realSuggestionCount++;
    // A No is isRejected with obstructs false, so a true there is not an answer
    if (obj.obstructs === true && !obj.isRejected) obstructionCount++;
    else if (obj.obstructs === false) nonObstructionCount++;
  }

  return {
    ...counts,
    totalBoxesSubmitted: counts.manualBoxCount + realSuggestionCount,
    obstructionCount,
    nonObstructionCount,
  };
}

export {
  GEOMETRY_TOLERANCE_PX,
  TAU_THRESHOLD,
  IDLE_FLAG_MS,
  SUGGESTION_DISPOSITIONS,
  DISPOSITION_COUNT_FIELDS,
  filterAnnotationsByTau,
  createIdleClock,
  createAnswerClock,
  computeStepTimings,
  computeAnnotatorStepTimings,
  buildSuggestionConfidences,
  buildGeometryChanges,
  buildLabelChanges,
  buildSubmissionCounts,
};
