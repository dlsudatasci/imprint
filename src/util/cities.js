/**
 * A city's display name as the slug the database stores ("Las Piñas" to "laspinas").
 * Any query by display name has to use it, or it silently matches nothing.
 *
 * ñ → n runs before the a-z filter, which would otherwise drop the letter.
 */
export function normalizeCityName(displayName) {
  if (typeof displayName !== "string") return "";
  return displayName
    .toLowerCase()
    .replace(/ñ/g, "n")
    .replace(/[^a-z0-9]/g, "");
}

/** The twelve study cities as people write them (Study Area) */
export const STUDY_CITIES = Object.freeze([
  "Caloocan", "Las Piñas", "Makati", "Mandaluyong", "Manila", "Marikina",
  "Muntinlupa", "Parañaque", "Pasay", "Pasig", "Quezon City", "San Juan",
]);

const DISPLAY_BY_SLUG = new Map(STUDY_CITIES.map((name) => [normalizeCityName(name), name]));

/** A slug back to the name people know, or unchanged if it is not a study city. */
export function cityDisplayName(slug) {
  if (typeof slug !== "string" || !slug) return "";
  return DISPLAY_BY_SLUG.get(normalizeCityName(slug)) ?? slug;
}
