import { CATEGORY_OPTIONS } from "@/util/categoryOptions";
import { TAXONOMY_BY_PERMANENCE } from "@/util/taxonomy";

/**
 * What the task asks, shared by the About page and the guide so they say the same thing.
 * taskFacts.test.jsx checks it against the tool, and says which line is wrong when the
 * tool changes.
 */

/** Step 2's severity scale, 1 to 5, as the severity picker words it. */
export const SEVERITY_SCALE = Object.freeze([
  Object.freeze({ value: 1, label: "Minor inconvenience" }),
  Object.freeze({ value: 2, label: "Noticeable reduction" }),
  Object.freeze({ value: 3, label: "Significant narrowing" }),
  Object.freeze({ value: 4, label: "Difficult to pass" }),
  Object.freeze({ value: 5, label: "Impassable" }),
]);

/**
 * Step 3's six questions, answers worst to best, so a numbered answer's place in its list
 * is its stored number less one. `sidewalkOnly` marks the four not asked on a path. The
 * dashboard reads its answer words from "Ease of Navigation".
 */
export const SCENE_QUESTIONS = Object.freeze([
  Object.freeze({
    key: "sidewalkWidth",
    name: "Sidewalk Width",
    prompt: "How wide is the sidewalk?",
    answers: Object.freeze(["Narrow", "Limited", "Wide"]),
    meanings: Object.freeze([
      "Narrow: room for one direction only.",
      "Limited: two people can pass with no room to spare.",
      "Wide: people pass both ways with room to spare.",
    ]),
    note: "The sidewalk as built, from the building line to the curb. Objects on it are not counted here.",
    sidewalkOnly: true,
  }),
  Object.freeze({
    key: "overallAccessibility",
    name: "Ease of Navigation",
    prompt: "How easy would it be for you to walk through here?",
    answers: Object.freeze(["Fully obstructed", "Heavily obstructed", "Moderately obstructed", "Slightly obstructed", "Unobstructed"]),
    meanings: Object.freeze([
      "Fully obstructed: there is no way through, as with an Impassable obstruction in Step 2.",
      "Heavily obstructed: getting through means leaving the sidewalk or path.",
      "Moderately obstructed: getting through means weaving between objects.",
      "Slightly obstructed: getting through means a short step aside.",
      "Unobstructed: the way is clear.",
    ]),
    note: "What the objects on the sidewalk or path leave for getting through.",
    sidewalkOnly: false,
  }),
  Object.freeze({
    key: "surfaceEvenness",
    name: "Evenness",
    prompt: "Does the walking surface tilt sideways?",
    answers: Object.freeze(["Sloped", "Flat"]),
    meanings: Object.freeze([
      "Sloped: it leans to one side, usually down toward the road.",
      "Flat: it is level from side to side.",
    ]),
    note: "How the sidewalk or path leans from side to side, not whether it goes uphill or downhill.",
    sidewalkOnly: false,
  }),
  Object.freeze({
    key: "surfaceType",
    name: "Surface Type",
    prompt: "What is most of the walking surface made of?",
    answers: Object.freeze(["Concrete or asphalt", "Tiles", "Bricks", "Unpaved"]),
    meanings: Object.freeze([
      "Concrete or asphalt: a poured surface.",
      "Tiles: tiles laid on the surface, common on shop and house frontages.",
      "Bricks: small blocks laid side by side.",
      "Unpaved: soil, gravel or grass.",
    ]),
    note: "What most of the walking surface is made of.",
    sidewalkOnly: true,
  }),
  Object.freeze({
    key: "surfaceCondition",
    name: "Surface Condition",
    prompt: "Is the walking surface cracked or broken anywhere?",
    answers: Object.freeze(["Broken", "Cracked", "Intact"]),
    meanings: Object.freeze([
      "Broken: something is missing or out of level, such as a hole, a chipped edge, a missing tile or brick, or a sunken or raised piece.",
      "Cracked: lines in the surface, with every piece still in place and level.",
      "Intact: neither cracked nor broken.",
    ]),
    note: "Whether the walking surface is cracked or broken anywhere.",
    sidewalkOnly: true,
  }),
  Object.freeze({
    key: "roadBarrier",
    name: "Road Barrier",
    prompt: "Is there anything between the sidewalk and the road?",
    answers: Object.freeze(["No barrier", "Barrier"]),
    meanings: Object.freeze([
      "No barrier: nothing stands between the walking space and the road. A curb alone is No barrier, since a raised curb is what makes it a sidewalk.",
      "Barrier: a railing, bollards, plants or anything else standing between the walking space and the road.",
    ]),
    note: "Anything standing between the sidewalk and the road.",
    sidewalkOnly: true,
  }),
]);

/** Said under a sidewalkOnly question in the guide and on the about page */
export const PATH_NOT_ASKED = "Not asked when there is only a path.";

const LABELS = new Map(CATEGORY_OPTIONS.map((o) => [o.value, o.label]));

/** The 18 categories as the category list names them, grouped by permanence. */
export const CATEGORY_GROUPS = Object.freeze([
  Object.freeze({
    key: "temporary",
    title: "Temporary",
    text: "They come and go with daily street use.",
    labels: Object.freeze(TAXONOMY_BY_PERMANENCE.temporary.map((v) => LABELS.get(v))),
  }),
  Object.freeze({
    key: "permanent",
    title: "Permanent",
    text: "They are part of the street itself.",
    labels: Object.freeze(TAXONOMY_BY_PERMANENCE.permanent.map((v) => LABELS.get(v))),
  }),
]);

/** Session sizes a contributor can choose (ALLOWED_SESSION_SIZES in annotationGet.js). */
export const SESSION_SIZES_TEXT = "5, 10, 20 or 40";
