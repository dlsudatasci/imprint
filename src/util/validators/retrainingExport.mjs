import { createHash } from "node:crypto";

export const RETRAINING_TAXONOMY = new Set([
  "bench", "bicycle", "bollard", "car", "construction_materials",
  "electrical_box", "fire_hydrant", "garbage", "lamp_post",
  "motorcycle", "movable_signage", "potted_plant", "street_sign",
  "street_vendor_cart", "trash_bin", "tree", "tricycle", "utility_post",
]);

export const NOT_AN_OBJECT = "not_an_object";

/**
 * Objects smaller than about 20 by 20 pixels are not annotated (codebook). The
 * tool only warns about such boxes, so they are stored, and this export leaves
 * them out. The rule is the one applied to the suggestions: under 400 square
 * pixels in the 640 by 640 model copy. Copied from src/util/boxGeometry.js,
 * which this plain .mjs cannot import under Node. A test checks the two agree.
 */
export const MODEL_COPY_SIZE = 640;
export const MIN_MODEL_AREA_PX = 400;

const isPositiveFinite = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;

/** True when the box is under the minimum size. False if the box or image size is unknown. */
export function isBelowMinimumSize(mark, imageWidth, imageHeight) {
  if (!mark || !isPositiveFinite(imageWidth) || !isPositiveFinite(imageHeight)) return false;
  const scale = MODEL_COPY_SIZE / Math.max(imageWidth, imageHeight);
  return Math.abs(mark.width) * Math.abs(mark.height) * scale * scale < MIN_MODEL_AREA_PX;
}

export const RETRAINING_CSV_KEYS = [
  "imageID", "objectKey", "objectID", "source", "isCreatedBox", "featureSource",
  "category", "boxX", "boxY", "boxW", "boxH", "confidence",
  "finalCategory", "finalBoxX", "finalBoxY", "finalBoxW", "finalBoxH",
  "obstructs", "onSidewalk", "hasSidewalk", "severity",
  "userMobilityDisability", "userAgeGroup", "userCommuteFrequency",
  "userAccessibilityFamiliarity", "userWalkingFrequency", "userTemporaryMobility",
  "servedModelVersion", "proposalShown", "pseudoUserId",
];

export function pseudonymize(userId) {
  return createHash("sha256").update(String(userId)).digest("hex").slice(0, 16);
}

export function toCsvRow(obj, keys) {
  return keys.map((k) => {
    const val = obj[k];
    if (val === null || val === undefined) return "";
    const str = String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }).join(",");
}

export function writeCsv(rows, keys) {
  const header = keys.join(",");
  const lines = rows.map((r) => toCsvRow(r, keys));
  return [header, ...lines].join("\n") + "\n";
}

export function buildRetrainingRows({ annotations, userMap, imageMap }) {
  const summary = {
    rows: 0,
    createdBoxRows: 0,
    fallbackRows: 0,
    excludedReferenceAnnotations: 0,
    excludedNotAnObject: 0,
    excludedFreeText: 0,
    excludedNonTaxonomyFeatureCategory: 0,
    excludedNoJudgment: 0,
    excludedBelowMinimumSize: 0,
  };

  const rows = [];

  for (const ann of annotations) {
    const img = imageMap.get(ann.imageID);
    if (img?.isReference) {
      summary.excludedReferenceAnnotations++;
      continue;
    }

    const user = userMap.get(String(ann.userId));
    const boxes = [
      ...(ann.selectedObjectsID || []),
      ...(ann.newObjects || []),
    ];

    for (const box of boxes) {
      const finalCategory = box.comment || box.label || "";

      if (finalCategory === NOT_AN_OBJECT) {
        summary.excludedNotAnObject++;
        continue;
      }

      if (!RETRAINING_TAXONOMY.has(finalCategory)) {
        summary.excludedFreeText++;
        continue;
      }

      const isCreatedBox = box.editable === true;
      let category, featureBox, featureSource;

      if (isCreatedBox) {
        category = finalCategory;
        featureBox = box.mark;
        featureSource = "created";
      } else if (box.initialState) {
        category = box.initialState.comment;
        featureBox = box.initialState.mark;
        featureSource = "pipeline";
      } else {
        category = finalCategory;
        featureBox = box.mark;
        featureSource = "final_fallback";
        summary.fallbackRows++;
      }

      if (!RETRAINING_TAXONOMY.has(category)) {
        summary.excludedNonTaxonomyFeatureCategory++;
        continue;
      }

      // The classifier needs a Yes or No. Early annotator boxes carry
      // obstructs: null, from before the obstruction step existed.
      if (typeof box.obstructs !== "boolean") {
        summary.excludedNoJudgment++;
        continue;
      }

      // Too small to annotate (about 20 by 20 pixels), measured on the box as
      // finally drawn or kept. Kept in the stored data, left out here.
      if (isBelowMinimumSize(box.mark, img?.width, img?.height)) {
        summary.excludedBelowMinimumSize++;
        continue;
      }

      const row = {
        imageID: ann.imageID,
        objectKey: `${ann.imageID}:${box.id}`,
        objectID: box.id || box._id || "",
        source: ann.source || "contributor",
        isCreatedBox,
        featureSource,
        category,
        boxX: featureBox?.x ?? "",
        boxY: featureBox?.y ?? "",
        boxW: featureBox?.width ?? "",
        boxH: featureBox?.height ?? "",
        confidence: box.confidence ?? "",
        finalCategory,
        finalBoxX: box.mark?.x ?? "",
        finalBoxY: box.mark?.y ?? "",
        finalBoxW: box.mark?.width ?? "",
        finalBoxH: box.mark?.height ?? "",
        obstructs: box.obstructs ?? "",
        // Contributors' answer to the sidewalk question. A box not on the
        // sidewalk is kept, with obstructs false. Empty for annotator boxes,
        // which are never asked it.
        onSidewalk: typeof box.onSidewalk === "boolean" ? box.onSidewalk : "",
        // Contributors' Step 1: true a sidewalk, false only a path, whose
        // boxes have no onSidewalk (empty, as for Not an object). Empty for
        // annotator rows, which have no Step 1.
        hasSidewalk: typeof ann.hasSidewalk === "boolean" ? ann.hasSidewalk : "",
        severity: box.obstructs ? (box.severity ?? "") : "",
        userMobilityDisability: user?.disability ?? "",
        userAgeGroup: user?.age ?? "",
        userCommuteFrequency: user?.commuteFrequency ?? "",
        userAccessibilityFamiliarity: user?.accessibilityFamiliarity ?? "",
        userWalkingFrequency: user?.walkingFrequency ?? "",
        userTemporaryMobility: user?.temporaryMobility ?? "",
        servedModelVersion: ann.servedModelVersion ?? "",
        // Whether the classifier's proposal was on screen for this box. Rows
        // are not filtered by it. Empty for older boxes stored without one.
        proposalShown: typeof box.proposalShown === "boolean" ? box.proposalShown : "",
        pseudoUserId: pseudonymize(ann.userId),
      };

      rows.push(row);
      summary.rows++;

      if (isCreatedBox) {
        summary.createdBoxRows++;
      }
    }
  }

  return { rows, summary };
}

/**
 * One box of a `--quality` pair (export-data.mjs), as stored. With the
 * classifier's proposal the box was stored with
 * (`initialState.proposedObstructs` and `obstructionProbability`, null when
 * it had none) and whether it was shown (`proposalShown`, null for older
 * boxes stored without it).
 */
export function qualityBox(box) {
  const init = box?.initialState;
  return {
    category: box.comment || box.label || "",
    obstructs: box.obstructs ?? null,
    // Contributors only, null for annotators
    onSidewalk: typeof box.onSidewalk === "boolean" ? box.onSidewalk : null,
    severity: box.severity ?? null,
    x: box.mark?.x ?? null,
    y: box.mark?.y ?? null,
    w: box.mark?.width ?? null,
    h: box.mark?.height ?? null,
    proposedObstructs: typeof init?.proposedObstructs === "boolean" ? init.proposedObstructs : null,
    obstructionProbability: typeof init?.obstructionProbability === "number" ? init.obstructionProbability : null,
    proposalShown: typeof box.proposalShown === "boolean" ? box.proposalShown : null,
  };
}
