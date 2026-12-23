/**
 * The guided tour's steps, for the tutorial and for a contributor's real session
 * (the ? button).
 *
 * Annotators and contributors share the interface but not the task, so each has its
 * own tour. Annotators have one per step (Objects, Sidewalk, Obstructions).
 *
 * - "pointer" and "touch" (tourInputFor) are different tours, since only the sheet
 *   layout has the answers sheet. The wording is chosen apart (tourWordsFor).
 * - A contributor step has `intro`, `points`, `after` and `note`, with touch versions
 *   where the words differ. Its length is tested (CONTRIBUTOR_BUDGET).
 * - A touch step in the part of the sheet pulled down has `sheet: "full"`.
 * - The question's wording is in sidewalkQuestionCopy.js.
 */
import { SIDEWALK_QUESTION_COPY } from "@/features/annotate/sidewalkQuestionCopy";
import { PROPOSAL_HINT_COPY } from "@/util/modelProposal";

/**
 * The most a contributor step may say. The sentence on the model's proposal
 * (`pointNote`) is not counted, since its wording is required.
 */
export const CONTRIBUTOR_BUDGET = Object.freeze({ words: 80, points: 5, wordsPerPoint: 18 });

/** The laptop's zoom line on Check Each Box, for a mouse. Touch has its own. */
export const DESKTOP_ZOOM_NOTE = "Use + and \u2212 at the top right of the photo to zoom in. Scroll to move around.";

// The severity step points at the photo, since the scale opens there beside the box,
// not in the lists under it.
const PRESENCE_SECTION = "#sidewalk-presence-section";
const CONTRIBUTOR_TARGETS = Object.freeze([
  PRESENCE_SECTION,
  ".rp-stage",
  ".rp-stage",
  "#box-review-section",
  ".rp-stage",
  "#scene-level-section",
  "button[type='submit']",
]);

// Annotators do Step 1 Objects: canvas, the "What to Box" list, the "Objects
// in This Image" card and Submit
const ANNOTATOR_TARGETS = Object.freeze([
  ".rp-stage",
  "#taxonomy-guide",
  "#box-review-section",
  "button[type='submit']",
]);

// Check Each Box is right of the photo and Step 3 left of its section: below or above
// them, the cards would run off a laptop's screen.
const CONTRIBUTOR_PLACEMENTS = ["bottom", "right", "right", "top", "bottom", "left-start", "top"];
const ANNOTATOR_PLACEMENTS = ["bottom", "left", "top", "top"];

// ---- Contributors: short numbered steps ----

// The two questions by what they ask, not by number. The box panel's
// "Question 1 of 2" labels number them. Both questions as instructions, and
// Not an object spelled out.
const checkPoints = (verb) => [
  `${verb} a box and check its label.`,
  SIDEWALK_QUESTION_COPY.answerWhether,
  "Then, answer whether it obstructs the sidewalk or the path for you.",
  `If it's not a real object, ${verb.toLowerCase()} Not an object.`,
];
/**
 * The sentence on the model's proposal, after the obstruction question. `after` is
 * the point it follows, counted from 1. Said whether or not proposals are loaded.
 */
const PROPOSAL_POINT_NOTE = Object.freeze({ after: 3, text: PROPOSAL_HINT_COPY.tutorial });
/**
 * Check Each Box never flips below the photo. Without room on its right, it slides
 * over the photo instead.
 */
const CHECK_FLOATING = Object.freeze({ flipOptions: false, shiftOptions: { crossAxis: true } });

// Step 1: whether there is a sidewalk, before the objects. The path's own rule is
// taught here in words, as every tutorial photo has a sidewalk.
const PRESENCE_STEP = {
  title: "Is There a Sidewalk?",
  intro: "First, say whether the photo has a sidewalk raised on a curb, or only a path for people to walk on.",
  points: ["With only a path, each object asks only whether it obstructs it."],
};

const PATH_STEP = {
  title: "What Counts as the Path",
  points: SIDEWALK_QUESTION_COPY.pathPoints,
};

// One paragraph, no list. A confirmed obstruction opens on its scale, so the
// scale is how it is changed.
const SEVERITY_STEP = {
  title: "Severity",
  intro: "Rate how much it blocks you, from 1 to 5. You can still change this later by opening the box and adjusting the scale.",
};

// Rated on the same sidewalk as Question 1, so a photo with two sidewalks is
// rated on one. The six questions of Step 3, two of them for a path.
const SCENE_STEP = {
  title: "Scene-Level Assessment",
  intro: "Then rate the sidewalk nearest you as a whole:",
  points: [
    "Its width as built",
    "How easy it is to get through, from unobstructed to fully obstructed",
    "Whether it tilts sideways",
    "What its surface is made of, and whether it is cracked or broken",
    "Whether anything stands between it and the road",
  ],
  note: "With only a path, you answer just the second and third.",
};

// The submit button reads Next Image, or Finish Session on the last image, and
// is never disabled. submit() shows a message naming what is still missing
// instead.
const nextImageAfter = (verb) => `${verb} Next Image once every box has an answer. If something is missing, a warning will appear to point it out.`;
const CONTRIBUTOR_SUBMIT_STEP = {
  title: "Next Image",
  after: nextImageAfter("Click"),
  touchAfter: nextImageAfter("Tap"),
};

// The tour runs in Objects, so its last step points ahead to Sidewalk and
// Obstructions
const ANNOTATOR_SUBMIT_STEP = {
  title: "Next: Sidewalk",
  content: "When every suggested box is kept or marked Not an object and every box has a category, click Next: Sidewalk. You then outline the walking space, and after that mark which objects obstruct the sidewalk for you. If something is missing, a message tells you what to finish.",
  touchContent: "When every suggested box is kept or marked Not an object and every box has a category, tap Next: Sidewalk. You then outline the walking space, and after that mark which objects obstruct the sidewalk for you. If something is missing, a message tells you what to finish.",
};

const CONTRIBUTOR = [
  PRESENCE_STEP,
  {
    title: "Check Each Box",
    points: checkPoints("Click"),
    touchPoints: checkPoints("Tap"),
    pointNote: PROPOSAL_POINT_NOTE,
    // We missed it, not the contributor
    // Any object on the path we missed, obstructing or not
    note: "Did we miss an object on the sidewalk or path? Click and drag to box it, even if it doesn't obstruct.",
    touchNote: "Did we miss an object on the sidewalk or path? Tap Add box to box it, even if it doesn't obstruct.",
    zoomNote: DESKTOP_ZOOM_NOTE,
    floatingOptions: CHECK_FLOATING,
  },
  // On the photo's right, as Check Each Box
  { ...PATH_STEP, floatingOptions: CHECK_FLOATING },
  {
    // The lines on the names, the eye, Hide all and Show all went
    title: "Your Answers",
    intro: "Every answer goes into a list under the photo.",
  },
  SEVERITY_STEP,
  SCENE_STEP,
  CONTRIBUTOR_SUBMIT_STEP,
];

const ANNOTATOR = [
  {
    title: "Annotation Canvas",
    content: "Box every object from the 18 categories that you can see anywhere in the image, on the sidewalk or not. Dashed yellow boxes are suggestions. Click each one, check its category and fix the box if it is loose, then click Keep, or click Not an object if it marks nothing real. Draw a box for every object the suggestions missed.",
    touchContent: "Box every object from the 18 categories that you can see anywhere in the image, on the sidewalk or not. Dashed yellow boxes are suggestions. Tap each one, check its category and fit the box if it is loose, then tap Keep, or tap Not an object if it marks nothing real. For every object the suggestions missed, tap Add box at the bottom left of the photo and drag the new box's corners to fit it. Pinch to zoom in on small objects.",
  },
  {
    title: "What to Box",
    content: "This list shows the 18 categories and the rules for boxing them. Check it whenever you are unsure whether something needs a box.",
  },
  {
    title: "Objects in This Image",
    content: "This list shows every box in the image and which suggestions you still need to decide. Click a box in the list to select it. Click the eye beside an object to hide its box on the photo while you work on boxes around it.",
    touchContent: "This list shows every box in the image and which suggestions you still need to decide. Tap a box in the list to select it. Tap the eye beside an object to hide its box on the photo while you work on boxes around it. To show a hidden box again, double-tap where it was.",
  },
  ANNOTATOR_SUBMIT_STEP,
];

// Annotators, Sidewalk step. The drawing tools are a bar at the top of the
// photo's card (before that a row above the card).
const SIDEWALK_TOUR = Object.freeze({
  targets: Object.freeze([".rp-stage", "#sidewalk-tools", "#sidewalk-guide", "#sidewalk-shapes", "button[type='submit']"]),
  placements: ["bottom", "bottom", "left", "top", "top"],
  copy: [
    {
      title: "Outline the Walking Space",
      content: "Click points around the sidewalk to outline it, then click the first point again to close the shape. Draw under any object standing on the sidewalk, as if it were not there. Separate stretches, such as both sides of a street, are separate shapes.",
      touchContent: "Tap points around the sidewalk to outline it, then tap the first point again to close the shape. To place a point exactly, drag your finger and let go where the magnifier shows the right spot. Draw under any object standing on the sidewalk, as if it were not there. Separate stretches, such as both sides of a street, are separate shapes.",
    },
    {
      title: "Drawing Tools",
      // The bar shows only the tools that apply (sidewalkTools.js), with the
      // same labels on every device
      content: "These tools change with what you are doing. While you draw a shape, Finish closes it, and Undo and Cancel fix mistakes. Click a finished shape to select it, then drag its points, drag the handle in the middle of an edge to add a point, or use Delete point and Delete shape. Photo only hides the outline's fill so you can check the edges. The object boxes are hidden here and come back in the next step.",
      touchContent: "These tools change with what you are doing. While you draw a shape, Finish closes it, and Undo and Cancel fix mistakes. Tap a finished shape to select it, then drag its points, tap the dot in the middle of an edge to add a point, or use Delete point and Delete shape. Photo only hides the outline's fill so you can check the edges. The object boxes are hidden here and come back in the next step.",
    },
    {
      title: "What Counts as Walking Space",
      content: "This list shows what to include and what to leave out. Check it whenever you are unsure where the sidewalk ends.",
    },
    {
      title: "Sidewalk Outline",
      content: "Every shape you draw is listed here. Click one to select it on the photo and adjust its points, or click its × to delete it. If the image has no sidewalk or pedestrian path, tick No sidewalk instead of drawing.",
      touchContent: "Every shape you draw is listed here. Tap one to select it on the photo and adjust its points, or tap its × to delete it. If the image has no sidewalk or pedestrian path, tick No sidewalk instead of drawing.",
    },
    {
      title: "Next: Obstructions",
      content: "Move on when the walking space is outlined, or No sidewalk is ticked, and no shape is half drawn. If something is missing, a message tells you what to finish.",
    },
  ],
});

// Annotators, Obstructions step
const OBSTRUCTIONS_TOUR = Object.freeze({
  targets: Object.freeze([".rp-stage", "#obstruction-guide", "#box-review-section", "button[type='submit']"]),
  placements: ["bottom", "left", "top", "top"],
  copy: [
    {
      title: "Mark the Obstructions",
      content: "Click every object that obstructs the sidewalk for you, traveling as you normally do. It turns red. Click it again to unmark it. The boxes are locked here, so go back to fix a box or a category.",
      touchContent: "Tap every object that obstructs the sidewalk for you, traveling as you normally do. It turns red. Tap it again to unmark it. The boxes are locked here, so go back to fix a box or a category.",
    },
    {
      title: "What Counts as an Obstruction",
      content: "This list explains when an object obstructs. Judge for yourself, not for an average pedestrian.",
    },
    {
      title: "Which of These Obstruct",
      content: "You can also mark objects with the buttons in this list. When you have checked every object, tick the box to confirm that the ones you did not mark do not obstruct the sidewalk for you.",
    },
    {
      // The button reads Next Image here, or Finish Session on the last image
      title: "Next Image",
      content: "Move on when every obstructing object is marked and the box is ticked. On the last image the button reads Finish Session. If something is missing, a message tells you what to finish.",
    },
  ],
});

const CONTRIBUTOR_TOUR = Object.freeze({
  targets: CONTRIBUTOR_TARGETS,
  placements: CONTRIBUTOR_PLACEMENTS,
  copy: CONTRIBUTOR,
});

// Contributors on a phone or tablet, where the answers are in a bottom sheet whose
// top part is always in view.
//
// Your Answers points at #box-review-lists, not the whole lists block, whose padding
// would push the highlight into the next heading.
const SCENE_SECTION = "#scene-level-section";
const CONTRIBUTOR_TOUCH_TOUR = Object.freeze({
  targets: Object.freeze([
    // Step 1, at the top of the sheet
    PRESENCE_SECTION,
    ".rp-stage",
    ".rp-stage",
    "#add-box-button",
    "#box-review-lists",
    "#box-review-chips-peek",
    SCENE_SECTION,
    "button[type='submit']",
  ]),
  // "center" puts the card in the middle of the screen, with no highlight. The photo
  // or the sheet fills the screen in those steps, so a card above or below would run
  // off it.
  placements: ["bottom", "center", "center", "top", "top", "top", "center", "top"],
  copy: [
    // Step 1, once answered, is in the part of the sheet pulled down. The card is
    // kept on the screen, not inside the sheet's list, where the library would push
    // it over Step 1.
    {
      ...PRESENCE_STEP,
      fitBesideTarget: true,
      floatingOptions: { shiftOptions: { crossAxis: true, boundary: "clippingAncestors" } },
    },
    {
      title: "Check Each Box",
      points: checkPoints("Tap"),
      // As on the laptop tour
      pointNote: PROPOSAL_POINT_NOTE,
    },
    PATH_STEP,
    {
      title: "Add a Box",
      points: [
        // Which objects to add, obstructing or not, its own point to stay within 18 words
        "Tap Add box for any object on the sidewalk or path we missed, even if it doesn't obstruct.",
        "A box appears in the middle of the photo.",
        "Drag its four corners to fit the object. A magnifier shows where each corner sits.",
        "Pick its category and answer both questions.",
      ],
      note: "Pinch to zoom in on small objects.",
      fitBesideTarget: true,
    },
    {
      title: "Your Answers",
      sheet: "full",
      intro: "Every object is listed at the bottom of the screen.",
      after: "Pull the list up to see them all.",
      fitBesideTarget: true,
      // The library keeps a card inside its target's scrolling parent, which would
      // put it over the lists. It may use the whole screen instead, and follows the
      // lists as the sheet settles.
      floatingOptions: { shiftOptions: { crossAxis: true, boundary: "clippingAncestors" }, autoUpdate: { animationFrame: true } },
    },
    {
      // On the phone screen the scale opens in the sheet, not beside the box
      ...SEVERITY_STEP,
    },
    { ...SCENE_STEP, sheet: "full" },
    {
      title: "Next Image",
      after: CONTRIBUTOR_SUBMIT_STEP.touchAfter,
    },
  ],
});

// Annotators on a phone or tablet. Their cards are in the answers sheet: the
// top part (#box-review-section-peek, #sidewalk-tools) is always in view, and
// the cards below it are in the part pulled up (sheet: "full").
const ANNOTATOR_TOUCH_TOURS = Object.freeze({
  objects: Object.freeze({
    targets: Object.freeze([".rp-stage", "#add-box-button", "#box-review-section-peek", "#taxonomy-guide", "button[type='submit']"]),
    placements: ["center", "top", "top", "center", "top"],
    copy: [
      {
        title: "Annotation Canvas",
        content: "Box every object from the 18 categories that you can see anywhere in the image, on the sidewalk or not. Tap each dashed yellow suggestion, check its category and fit the box if it is loose, then tap Keep, or tap Not an object if it marks nothing real. While a box is open it is the only box on the photo, and the others come back when you close it. Pinch to zoom in on small objects.",
      },
      {
        title: "Add a Box",
        content: "Tap Add box for every object the suggestions missed. A box appears in the middle of the photo. Drag its four corners to fit the object. A magnifier shows exactly where the corner sits. Until you close it, it is the only box on the photo.",
      },
      {
        title: "Objects in This Image",
        content: "Every box is listed at the bottom of the screen, with what is left first: the suggestions still to decide and the boxes with no category yet. Tap one to open it, or tap Next to go to the next one left. Hide all and Show all, beside the step's name, hide or bring back every box on the photo, and the eye in the list pulled up hides one. To show a hidden box again, double-tap where it was.",
      },
      {
        title: "What to Box",
        sheet: "full",
        content: "This list shows the 18 categories and the rules for boxing them. Pull the sheet up to check it whenever you are unsure whether something needs a box.",
      },
      {
        title: "Next: Sidewalk",
        content: "When every suggested box is kept or marked Not an object and every box has a category, tap Next. You then outline the walking space, and after that mark which objects obstruct the sidewalk for you. If something is missing, a message tells you what to finish.",
      },
    ],
  }),
  sidewalk: Object.freeze({
    targets: Object.freeze([".rp-stage", "#sidewalk-tools", "#sidewalk-shapes", "#sidewalk-guide", "button[type='submit']"]),
    placements: ["center", "top", "center", "center", "top"],
    copy: [
      {
        title: "Outline the Walking Space",
        content: "Tap points around the sidewalk, then tap the first point again to close the shape. To place a point exactly, drag your finger and let go where the magnifier shows the right spot. Draw under any object standing on the sidewalk, as if it were not there. Separate stretches are separate shapes.",
      },
      {
        title: "Drawing Tools",
        content: "These tools change with what you are doing. While you draw a shape, Finish closes it, and Undo and Cancel fix mistakes. Tap a finished shape to select it, then drag its points, tap a dot in the middle of an edge to add a point, or use Delete point and Delete shape. Photo only hides the fill so you can check the edges.",
      },
      {
        title: "Sidewalk Outline",
        sheet: "full",
        content: "Every shape you draw is listed here. Tap one to select it on the photo. If the image has no sidewalk or pedestrian path, tick No sidewalk instead of drawing.",
      },
      {
        title: "What Counts as Walking Space",
        sheet: "full",
        content: "This list shows what to include and what to leave out. Check it whenever you are unsure where the sidewalk ends.",
      },
      {
        title: "Next: Obstructions",
        content: "Move on when the walking space is outlined, or No sidewalk is ticked, and no shape is half drawn. If something is missing, a message tells you what to finish.",
      },
    ],
  }),
  obstructions: Object.freeze({
    targets: Object.freeze([".rp-stage", "#box-review-section-peek", "#obstruction-guide", "button[type='submit']"]),
    placements: ["center", "top", "center", "top"],
    copy: [
      {
        title: "Mark the Obstructions",
        content: "Tap every object that obstructs the sidewalk for you, traveling as you normally do. It turns red. Tap it again to unmark it. The boxes are locked here, so go back to fix a box or a category.",
      },
      {
        title: "Which of These Obstruct",
        content: "You can also mark objects from the list at the bottom of the screen. When you have checked every object, tick the box to confirm that the ones you did not mark do not obstruct the sidewalk for you.",
      },
      {
        title: "What Counts as an Obstruction",
        sheet: "full",
        content: "This list explains when an object obstructs. Judge for yourself, not for an average pedestrian.",
      },
      {
        title: "Next Image",
        content: "Move on when every obstructing object is marked and the box is ticked. On the last image the button reads Finish Session. If something is missing, a message tells you what to finish.",
      },
    ],
  }),
});

/** Added to the first step of every annotator touch tour on a phone (not a tablet). */
export const PHONE_FULL_SCREEN_SENTENCE = "On a phone, the button at the bottom right of the photo shows the photo full screen, which you can also use with the phone held sideways.";
/** Added to the first step of every annotator touch tour on a tablet. */
export const TABLET_FULL_SCREEN_SENTENCE = "The button at the bottom right of the photo shows the photo full screen.";
/** The contributor touch tour's first note, shortened to fit the step's budget. */
export const FULL_SCREEN_TIP = "Tip: the photo's bottom-right button goes full screen.";

const ANNOTATOR_TOURS = Object.freeze({
  objects: Object.freeze({ targets: ANNOTATOR_TARGETS, placements: ANNOTATOR_PLACEMENTS, copy: ANNOTATOR }),
  sidewalk: SIDEWALK_TOUR,
  obstructions: OBSTRUCTIONS_TOUR,
});

/**
 * The tour for this person, annotator step and input. Contributors have one whatever
 * the step. An unknown step gives the Objects tour.
 */
function tourFor(isAnnotator, step, input = "pointer") {
  if (!isAnnotator) return input === "touch" ? CONTRIBUTOR_TOUCH_TOUR : CONTRIBUTOR_TOUR;
  const tours = input === "touch" ? ANNOTATOR_TOUCH_TOURS : ANNOTATOR_TOURS;
  return tours[step] || tours.objects;
}

/**
 * Which tour a layout gets. The touch tours point at the answers sheet, which only
 * the sheet layout has.
 */
export function tourInputFor(layout) {
  return layout === "sheet" ? "touch" : "pointer";
}

/**
 * Which wording a tour uses: "touch" on the sheet layout, and wherever a finger is
 * the primary pointer, in case that changes after the page loaded.
 */
export function tourWordsFor({ layout, coarsePointer } = {}) {
  return layout === "sheet" || coarsePointer === true ? "touch" : "pointer";
}

export function tourTargets(isAnnotator = false, step = "objects", input = "pointer") {
  return tourFor(isAnnotator, step, input).targets;
}

export function tourStepCount(isAnnotator = false, step = "objects", input = "pointer") {
  return tourTargets(isAnnotator, step, input).length;
}

/** A list point as a sentence of its own, for `content` */
const asSentence = (text) => (/[.?!”]$/.test(text) ? text : `${text}.`);

/** A contributor step's words, or their touch versions where it has them. */
function contributorWords(entry, touchWords) {
  const pick = (key, touchKey) => (touchWords && entry[touchKey] !== undefined ? entry[touchKey] : entry[key]);
  return {
    intro: pick("intro", "touchIntro"),
    points: [...(pick("points", "touchPoints") || [])],
    after: pick("after", "touchAfter"),
    note: pick("note", "touchNote"),
    pointNote: entry.pointNote,
  };
}

/**
 * The react-joyride steps for this person, annotator step and input.
 *
 * `words` picks a pointer tour's wording. `phone` and `tablet` add the full-screen tip
 * to a touch tour's first step.
 *
 * A contributor step's `content` is its text as plain sentences. `pointNote` follows
 * one point's text, apart from it so that the point's word limit still applies.
 */
export function buildTourSteps(isAnnotator = false, step = "objects", input = "pointer", { words = "pointer", phone = false, tablet = false } = {}) {
  const { copy, targets, placements } = tourFor(isAnnotator, step, input);
  const touchWords = input === "pointer" && words === "touch";
  return copy.map((entry, i) => {
    let text;
    if (isAnnotator) {
      let content = touchWords && entry.touchContent ? entry.touchContent : entry.content;
      if (input === "touch" && phone && i === 0) content = `${content} ${PHONE_FULL_SCREEN_SENTENCE}`;
      else if (input === "touch" && tablet && i === 0) content = `${content} ${TABLET_FULL_SCREEN_SENTENCE}`;
      text = { content };
    } else {
      const { intro, points, after, note, pointNote } = contributorWords(entry, touchWords);
      const fullNote = input === "touch" && (phone || tablet) && i === 0 ? FULL_SCREEN_TIP : note;
      // The laptop zoom line: the pointer tour worded for a mouse, where scrolling moves the photo
      const zoomNote = input === "pointer" && !touchWords ? entry.zoomNote : undefined;
      const sentences = points.flatMap((point, p) =>
        pointNote && pointNote.after === p + 1 ? [asSentence(point), pointNote.text] : [asSentence(point)]
      );
      text = {
        ...(intro ? { intro } : {}),
        points,
        ...(pointNote ? { pointNote: { ...pointNote } } : {}),
        ...(after ? { after } : {}),
        ...(fullNote ? { note: fullNote } : {}),
        ...(zoomNote ? { zoomNote } : {}),
        content: [intro, ...sentences, after, fullNote, zoomNote].filter(Boolean).join(" "),
      };
    }
    return {
      target: targets[i],
      title: entry.title,
      ...text,
      skipBeacon: true,
      overlayClickAction: "none",
      placement: placements[i],
      // On a phone only the sheet's own list may scroll, and the page moves that
      // itself: the library's scrolling would shift the whole screen. `crossAxis`
      // lets a card slide into view when neither side has room.
      ...(input === "touch" || entry.floatingOptions
        ? { floatingOptions: { ...(input === "touch" ? { shiftOptions: { crossAxis: true } } : {}), ...entry.floatingOptions } }
        : {}),
      ...(input === "touch" ? { skipScroll: true } : {}),
      // No taller than the room beside its target, for the tutorial page
      ...(entry.fitBesideTarget ? { fitBesideTarget: true } : {}),
      ...(entry.sheet ? { sheet: entry.sheet } : {}),
    };
  });
}
