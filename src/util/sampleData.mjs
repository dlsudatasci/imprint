import TUTORIAL_IMAGES from "../data/tutorialImages.js";

/**
 * The accounts and photos a new local install starts with, so a full session
 * can be tried before any street photos are loaded (scripts/load-samples.mjs).
 * The photos are the tutorial's three, which are part of the site. Their boxes
 * were placed by hand and are not a model's output.
 */

export const SAMPLE_MODEL_VERSION = "v0-sample";

/** Who gets each photo: `pool` is what contributors see, `model_dev` and `reference` what annotators see. */
const SAMPLE_POOLS = [
  { photo: 0, pool: "served", isReference: false },
  { photo: 1, pool: "served", isReference: false },
  { photo: 2, pool: "served", isReference: true },
  { photo: 0, pool: "model_dev", isReference: false },
  { photo: 1, pool: "model_dev", isReference: false },
];

/** The Image records, in the shape import-images.mjs and apply-roles.mjs leave them in. */
export function sampleImages() {
  return SAMPLE_POOLS.map(({ photo, pool, isReference }, i) => {
    const { url, city, source, annotationList } = TUTORIAL_IMAGES[photo];
    const sourceImageId = `sample-${i + 1}`;
    return {
      imageID: i + 1,
      sourceImageId,
      source,
      city,
      imageName: `${source}_${city}_${sourceImageId}.jpg`,
      url,
      width: 640,
      height: 360,
      annotationList: annotationList.map((box) => ({ ...box, mark: { ...box.mark } })),
      annotationCount: 0,
      isReference,
      poolStatus: pool,
      referenceGroundTruth: [],
      predictions: null,
      modelVersion: SAMPLE_MODEL_VERSION,
    };
  });
}

export const SAMPLE_ACCOUNTS = Object.freeze([
  Object.freeze({ username: "contributor", role: "user" }),
  Object.freeze({ username: "annotator", role: "annotator", annotatorPass: 1, annotatorActive: true }),
  Object.freeze({ username: "admin", role: "admin" }),
]);

/** The user records. Their emails are confirmed, since a local install may not send any. */
export function sampleUsers(hashedPassword, now = new Date()) {
  return SAMPLE_ACCOUNTS.map((account) => ({
    ...account,
    hashedPassword,
    email: `${account.username}@example.com`,
    activities: [{ activity: "Registered to Imprint", date: now, tag: "register" }],
    totalAnnotations: 0,
    hasCompletedTutorial: false,
    consentAgreedAt: now,
    ageConfirmedAt: now,
    emailVerifiedAt: now,
    createdAt: now,
    updatedAt: now,
  }));
}
