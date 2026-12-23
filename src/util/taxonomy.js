/**
 * The 18 obstruction categories, as stored in a box's `comment`. A free-text "Other"
 * category is left out of the retraining data but kept in the full export.
 */
export const TAXONOMY_CATEGORIES = [
  "bench",
  "bicycle",
  "bollard",
  "car",
  "construction_materials",
  "electrical_box",
  "fire_hydrant",
  "garbage",
  "lamp_post",
  "motorcycle",
  "movable_signage",
  "potted_plant",
  "street_sign",
  "street_vendor_cart",
  "trash_bin",
  "tree",
  "tricycle",
  "utility_post",
];

/** The longest label a contributor can type with "Other..." */
export const MAX_LABEL_LENGTH = 60;

export const TAXONOMY_SET = new Set(TAXONOMY_CATEGORIES);

export function isTaxonomyCategory(category) {
  return TAXONOMY_SET.has(category);
}

/**
 * The taxonomy grouped by permanence: temporary objects come and go with daily use,
 * permanent ones are fixed. A test checks that every category is there once.
 */
export const TAXONOMY_BY_PERMANENCE = Object.freeze({
  temporary: Object.freeze([
    "car",
    "motorcycle",
    "tricycle",
    "bicycle",
    "street_vendor_cart",
    "construction_materials",
    "garbage",
    "movable_signage",
  ]),
  permanent: Object.freeze([
    "trash_bin",
    "utility_post",
    "lamp_post",
    "street_sign",
    "fire_hydrant",
    "electrical_box",
    "bench",
    "tree",
    "potted_plant",
    "bollard",
  ]),
});
