export const NOT_AN_OBJECT = "not_an_object";

export function isNotAnObject(box) {
  return box?.comment === NOT_AN_OBJECT;
}

export function notAnObjectPatch() {
  return { comment: NOT_AN_OBJECT, selected: false, isRejected: true, obstructs: false, severity: null };
}

export function excludeNotAnObject(boxes) {
  if (!boxes) return [];
  return boxes.filter((box) => !isNotAnObject(box));
}

/**
 * A box answered not on the sidewalk. It leaves the photo and is stored as a real
 * object that does not obstruct, never as Not an object.
 */
export function isOffSidewalk(box) {
  return box?.onSidewalk === false && !isNotAnObject(box);
}

/**
 * A contributor's box that leaves the photo once its panel closes: one off the
 * sidewalk, or a suggestion marked Not an object. The lists open it again.
 */
export function isSetAside(box) {
  return isOffSidewalk(box) || (box?.editable !== true && isNotAnObject(box));
}

/** No to the sidewalk question. Suggestions get today's No as well. */
export function offSidewalkPatch({ editable }) {
  const patch = { onSidewalk: false, obstructs: false, severity: null };
  return editable ? patch : { ...patch, selected: false, isRejected: true };
}

/** Yes to the sidewalk question: on the path, the obstruction question still to answer. */
export function onSidewalkPatch({ editable }) {
  const patch = { onSidewalk: true, obstructs: undefined, severity: null };
  return editable ? patch : { ...patch, selected: false, isRejected: false };
}

// What the panel shows. askSeverity is false for annotators. askOnSidewalk: the
// sidewalk question comes first, except for a Not an object box or with only a path
// (pathOnly).
export function getSuggestionPanelMode({ editable, selected, obstructs, severity, comment, onSidewalk, askSeverity = true, askOnSidewalk = true, pathOnly = false }) {
  if (askOnSidewalk && !pathOnly && comment !== NOT_AN_OBJECT && onSidewalk !== true) return "sidewalk";
  if (askSeverity && obstructs === true && severity == null && (editable || selected)) return "severity";
  if (editable) return "drawn";
  if (selected) return "confirmed";
  if (comment === NOT_AN_OBJECT) return "not_an_object";
  return "judge";
}

// Annotators, Step 1 Objects: boxes and categories only. A kept suggestion
// means "verified real object", not "obstructs". Obstruction answers come in a
// later annotator step, so every box carries obstructs: null.
export function keepObjectPatch() {
  return { selected: true, isRejected: false, obstructs: null, severity: null };
}

export function annotatorNotAnObjectPatch() {
  return { ...notAnObjectPatch(), obstructs: null };
}

export function getObjectPanelMode({ editable, selected, comment }) {
  if (editable) return "drawn";
  if (selected) return "kept";
  if (comment === NOT_AN_OBJECT) return "not_an_object";
  return "decide";
}

// A rejected suggestion with any other comment (an old "No", or a Not an
// object box whose category was changed back) is not decided: the annotator
// must click Keep.
export function isDecidedForObjects(box) {
  if (!box) return false;
  if (box.editable) return true;
  return box.selected === true || box.comment === NOT_AN_OBJECT;
}

/**
 * Resets the boxes after a contributor changes Step 1. `from` and `to` are hasSidewalk
 * before and after.
 *
 * To only a path: a box answered not on the sidewalk goes back to Still to decide, and
 * the others keep their answers. To a sidewalk: every answered box goes back, since
 * Question 1 comes first now. Not an object and the categories are always kept.
 *
 * Returns new boxes and `resetIds`, those that need answering again.
 *
 * @param {Array<object> | null | undefined} boxes
 * @param {boolean | null} from
 * @param {boolean | null} to
 * @returns {{ boxes: Array<object>, resetIds: string[] }}
 */
export function applyPresenceChange(boxes, from, to) {
  const list = Array.isArray(boxes) ? boxes : [];
  const resetIds = [];
  const changing = (from === true && to === false) || (from === false && to === true);
  const next = list.map((box) => {
    if (!changing || !box || typeof box !== "object" || isNotAnObject(box)) return box;
    const suggestion = box.editable !== true;
    const copy = { ...box };
    if (to === false) {
      if (box.onSidewalk === false) {
        delete copy.onSidewalk;
        delete copy.obstructs;
        delete copy.severity;
        if (suggestion) delete copy.isRejected;
        resetIds.push(box.id);
      } else if ("onSidewalk" in copy) {
        delete copy.onSidewalk;
      } else {
        return box;
      }
      return copy;
    }
    const hadAnswer = typeof box.obstructs === "boolean" || box.severity != null || (suggestion && (box.selected === true || box.isRejected === true));
    if (!hadAnswer) return box;
    delete copy.obstructs;
    delete copy.severity;
    if (suggestion) {
      delete copy.selected;
      delete copy.isRejected;
    }
    resetIds.push(box.id);
    return copy;
  });
  return { boxes: next, resetIds };
}
