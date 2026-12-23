/**
 * The words of the practice, one short line a step, with a touch version where a
 * phone does it differently. Length and style are tested (practiceCopy.test.js).
 *
 * Only Step 1 and the two questions about the path say which answer to choose, since
 * the photo settles those. No line may suggest a right answer for the obstruction or
 * its severity: the panel shows the model's hint, and those are the person's own.
 */

/** The most words a line may have */
export const PRACTICE_LINE_WORDS = 22;

export const PRACTICE_COPY = Object.freeze({
  /** The card's counter, "Practice 3 of 11" */
  counter: (n, total) => `Practice ${n} of ${total}`,
  skip: "Skip practice",
  /** Read out with the check mark after a step */
  stepDone: "Done",
  /** Where the tour is. Shown once, on a contributor's first real photo. */
  reminder: "You can find more information by clicking the Tour button at the top of the page.",
  // On a phone or tablet the button is the ? in the top bar
  touchReminder: "You can find more information by tapping the ? button at the top of the screen.",
  // The button at the top on the first image, which does the practice again
  // in place of the tour: its label on a laptop, and its name for screen
  // readers and on hover (on a phone it is the ? icon)
  redoButton: "Practice",
  redoTitle: "Redo the practice",
  // Shown once Skip practice is chosen, by the button
  skipHint: "Click the Practice button at the top of the page to redo the practice.",
  touchSkipHint: "Tap ? at the top of the screen to redo the practice.",
  /** By step key, as PRACTICE_STEPS names them */
  lines: Object.freeze({
    // Step 1, the only answer enabled is Yes
    presence: Object.freeze({
      pointer: "Step 1: this photo has a sidewalk raised on a curb. Choose Yes.",
    }),
    openTree: Object.freeze({
      pointer: "Click the dashed box on the tree.",
      touch: "Tap the dashed box on the tree.",
    }),
    treeOnPath: Object.freeze({
      pointer: "Is the tree on the sidewalk? If it is, choose Yes.",
    }),
    treeObstructs: Object.freeze({
      pointer: "Does the object obstruct your way? You decide. The model can be wrong.",
    }),
    treeSeverity: Object.freeze({
      pointer: "Rate how much it blocks you, then Confirm.",
    }),
    carOff: Object.freeze({
      pointer: "Now for the car. This is an example of objects that aren't on the sidewalk, but beside it. Please choose No.",
    }),
    drawPost: Object.freeze({
      pointer: "If you find a missed object on the sidewalk, drag a box around it whether it obstructs or not.",
      touch: "If you find a missed object on the sidewalk, tap Add box and fit it, whether it obstructs or not.",
      // On touch once Add box made the new box and it does not yet cover the
      // white post: what to do with it
      touchFit: "Drag the green box's corners onto the dashed outline around the white post.",
    }),
    answerDrawn: Object.freeze({
      pointer: "Pick its category, then answer both questions.",
      // What was boxed, as a grey note under the line, as the tour's notes are
      note: "Hint: this is a lamp post.",
    }),
    lastTwo: Object.freeze({
      pointer: "Answer the last two boxes yourself.",
    }),
    scene: Object.freeze({
      pointer: "Next is Step 3: questions about the sidewalk itself.",
      touch: "Next is Step 3: questions about the sidewalk itself. Tap the Step 3 line.",
    }),
    // The tutorial is this photo alone, so its button reads Finish Tutorial
    next: Object.freeze({
      pointer: "All done. Click Finish Tutorial.",
      touch: "All done. Tap Finish Tutorial.",
    }),
  }),
});

/** A step's grey note under its line, or null. Steps 7 only: the lamp post hint. */
export function practiceNote(key) {
  return PRACTICE_COPY.lines[key]?.note ?? null;
}

/**
 * A step's line in the wording for this input ("touch" or "pointer"). `variant` names
 * another line of the step (practiceTargets' `line`), ignored if it has none.
 */
export function practiceLine(key, words = "pointer", variant = null) {
  const line = PRACTICE_COPY.lines[key];
  if (!line) return "";
  if (variant && line[variant]) return line[variant];
  return (words === "touch" && line.touch) || line.pointer;
}
