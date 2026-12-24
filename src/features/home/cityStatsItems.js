import { CATEGORY_OPTIONS } from "@/util/categoryOptions";

/**
 * The figures under the map, from /api/publicStats.
 * - Annotations: one per photo per person, not boxes.
 * - Accessibility: the average Ease of Navigation answer, higher is better.
 * - Avg. Obstructions: only boxes answered Yes.
 */
export function cityStatsItems(stats) {
  if (!stats) return [];
  return [
    { label: "Sidewalk Images", value: stats.totalImages?.toLocaleString() || "0", sub: "collected for annotation" },
    { label: "Annotations", value: stats.totalAnnotations?.toLocaleString() || "0", sub: "images annotated" },
    { label: "Accessibility", value: stats.avgAccessibilityRating > 0 ? String(stats.avgAccessibilityRating) : "—", sub: "out of 5, higher is better" },
    { label: "Contributors", value: stats.totalContributors?.toLocaleString() || "0", sub: "unique volunteers" },
    { label: "Avg. Obstructions", value: stats.avgObstructionsPerImage > 0 ? String(stats.avgObstructionsPerImage) : "—", sub: "per image" },
  ];
}

/** In place of the figures when they fail to load */
export const STATS_FAILED = "These figures could not be loaded. Refresh the page to try again.";

const CATEGORY_LABELS = new Map(CATEGORY_OPTIONS.map((o) => [o.value, o.label]));

/**
 * An obstruction's name as the category list shows it. A label typed in with
 * "Other..." is shown as typed.
 */
export function obstructionLabel(type) {
  if (typeof type !== "string") return "";
  return CATEGORY_LABELS.get(type) ?? type.replace(/_/g, " ");
}
