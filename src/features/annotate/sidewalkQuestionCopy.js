/**
 * The question asked before the obstruction question, and every piece of its wording.
 * Asked only when Step 1 says there is a sidewalk: with only a path, a box is asked
 * just pathQuestion. The answer is stored as `onSidewalk`.
 *
 * Only the nearest sidewalk counts, the one a person standing where the photo was taken
 * would walk on. A farther one is too distant and too often hidden to judge.
 */
export const SIDEWALK_QUESTION_COPY = Object.freeze({
  /** The question in the box panel, desktop, phone and tablet alike, answered Yes or No */
  question: "Is it on the sidewalk?",
  /** Next Image with a box whose sidewalk answer is missing */
  incomplete: "Please say whether each object is on the sidewalk.",
  /** What counts as the path, for the tour and the guide. */
  pathPoints: Object.freeze([
    "The path is the sidewalk, or any paved path made for walking.",
    "No sidewalk in the photo? The path is the edge of the road people walk along.",
    "More than one sidewalk? Only the one nearest you counts. Answer No for objects on a farther one.",
  ]),
  /** The path question as an instruction, for the tour's Check Each Box. */
  answerWhether: "Answer whether it's on the sidewalk.",
  /** The line above each question in a contributor's box panel: "Question 1 of 2" */
  questionOf: (n) => `Question ${n} of 2`,
  /** The way back to an earlier question. Nothing changes until a new answer is picked. */
  backTo: (n) => `Back to Question ${n}`,
  /** Only a path: the one question. The panel puts the label between the two parts. */
  pathQuestion: Object.freeze({ before: "Does ", after: " obstruct the path?" }),
  /** Only a path: a confirmed obstruction's severity panel, back to its one question */
  backToQuestion: "Back to the question",
  /** A box opened, drawn or added before Step 1 is answered */
  firstStep1: "First, answer Step 1: is there a sidewalk?",
  /** Step 1 changed after boxes were answered, and some go back to Still to decide */
  boxesReset: "Some boxes need answering again.",
});
