/**
 * Every string the task preview shows. No em dashes and no semicolons (tested). One
 * caption per chapter of demoScript.js, and one per chapter of touchScript.js
 * (touchChapters), in the same order.
 *
 * Not an object is in chapter 2, not 3: only the model's boxes have it, since a box
 * you drew is deleted instead.
 */
export const HOW_IT_WORKS_COPY = Object.freeze({
  eyebrow: "How contributing works",
  title: "See what one sidewalk takes",
  intro: "Scroll to watch a photo get annotated from start to finish, with the same steps and buttons you will use.",
  stepOf: (n, total) => `Step ${n} of ${total}`,
  previous: "Previous step",
  next: "Next step",
  /** The phone and tablet preview's cue at its start: scrolling is what plays it */
  scrollCue: "Keep scrolling to play",
  chapters: Object.freeze([
    Object.freeze({
      title: "Say what blocks your way",
      text: "Say if there is a sidewalk or only a path. Then open a box we found and say if it is on the sidewalk, then if it obstructs your path. If so, rate its severity from 1 to 5.",
    }),
    Object.freeze({
      title: "Answer every suggestion",
      text: "Go through the rest the same way. If an object is off the sidewalk or not an obstruction, click No. If a box does not seem to be a real object, mark it Not an object.",
    }),
    Object.freeze({
      title: "Draw the objects we missed",
      text: "Drag a box around any object on the sidewalk we missed, pick its category, and answer both questions.",
    }),
    Object.freeze({
      title: "Rate the sidewalk",
      text: "Six quick questions about the sidewalk nearest you: its width, how obstructed it is, how even it is, its surface, and whether anything separates it from the road.",
    }),
    Object.freeze({
      title: "On to the next sidewalk",
      text: "Once every object is answered, move to the next photo. You can pause and stop your session any time.",
    }),
  ]),
  /**
   * The same chapters on phones and tablets, in the tool's words for a finger, at
   * most two lines each on a phone.
   */
  touchChapters: Object.freeze([
    Object.freeze({
      title: "Say what blocks your way",
      // Step 1 first, in the same short questions, within two lines on a phone
      text: "Sidewalk or path? Tap a box. On the sidewalk? In your way? Rate it.",
    }),
    Object.freeze({
      title: "Answer every suggestion",
      text: "Tap Next. Is it on the sidewalk? In your way? Or tap Not an object.",
    }),
    Object.freeze({
      title: "Draw the objects we missed",
      text: "Tap Add box, fit it, pick its category, and answer both questions.",
    }),
    Object.freeze({
      title: "Rate the sidewalk",
      text: "Tap the Step 3 line and answer the questions about the sidewalk nearest you.",
    }),
    Object.freeze({
      title: "On to the next sidewalk",
      text: "Tap Next Image for the next photo. You can pause and stop your session any time.",
    }),
  ]),
});
