import { TAXONOMY_CATEGORIES } from "@/util/taxonomy";

/**
 * The category list's labels, one per taxonomy value, for both box panels. "Car" is
 * every motor vehicle with four or more wheels, which the annotators' "What to Box"
 * list explains.
 */
const LABELS = {
  bench: "Bench",
  bicycle: "Bicycle",
  bollard: "Bollard",
  car: "Car",
  construction_materials: "Construction Materials",
  electrical_box: "Electrical Box",
  fire_hydrant: "Fire Hydrant",
  garbage: "Garbage",
  lamp_post: "Lamp Post",
  motorcycle: "Motorcycle",
  movable_signage: "Movable Signage",
  potted_plant: "Potted Plant",
  street_sign: "Street Sign",
  street_vendor_cart: "Street Vendor Cart",
  trash_bin: "Trash Bin",
  tree: "Tree",
  tricycle: "Tricycle",
  utility_post: "Utility Post",
};

export const CATEGORY_OPTIONS = Object.freeze(
  TAXONOMY_CATEGORIES.map((value) => Object.freeze({ value, label: LABELS[value] }))
);

/**
 * The category option a value names, or null: by its value, its label in any case, or
 * the value with spaces. So a category written two ways does not count as a change.
 */
export function matchCategory(value) {
  if (typeof value !== "string" || !value) return null;
  const lower = value.toLowerCase();
  return CATEGORY_OPTIONS.find(
    (opt) => opt.value === value || opt.label.toLowerCase() === lower || opt.value.replace(/_/g, " ") === lower
  ) ?? null;
}

/** The option's value for a value that names one, otherwise the value as given (a category typed in with Other...) */
export function categoryKey(value) {
  return matchCategory(value)?.value ?? value;
}
