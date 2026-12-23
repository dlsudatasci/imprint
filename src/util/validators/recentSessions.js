import { cityDisplayName } from "@/util/cities";
import { NOT_AN_OBJECT } from "@/util/suggestionJudgment";

/** Recent sessions come this many at a time. */
export const RECENT_SESSIONS_PAGE = 5;
const MAX_PAGE = 20;

/**
 * The page to send, from the query's `offset` and `limit` (at most 20). Anything else
 * falls back to the defaults.
 */
export function pageParams(query = {}) {
  const whole = (value) => {
    const n = Number(Array.isArray(value) ? value[0] : value);
    return Number.isInteger(n) ? n : null;
  };
  const offset = whole(query?.offset);
  const limit = whole(query?.limit);
  return {
    offset: offset !== null && offset >= 0 ? offset : 0,
    limit: limit !== null && limit >= 1 ? Math.min(limit, MAX_PAGE) : RECENT_SESSIONS_PAGE,
  };
}

/** Thumbnails sent per session: five, as tablets and desktops show; phones show four */
export const SESSION_THUMBNAILS = 5;

/**
 * The cities of a session's photos, most photos first:
 *
 *   one        "Makati City"
 *   two        "Makati and San Juan"
 *   three      "Makati, San Juan and Pasig"
 *   four plus  "Makati, San Juan and 2 more"
 *
 * `photosByCity` maps a city's slug to its number of photos. Returns { label, names },
 * `names` being the whole list for the tooltip. `label` is null with no city.
 */
export function sessionPlaces(photosByCity) {
  const entries = photosByCity instanceof Map ? [...photosByCity.entries()] : Object.entries(photosByCity || {});
  // Slugs that read the same ("sanjuan", "san juan") count as one city
  const byName = new Map();
  for (const [slug, count] of entries) {
    if (!slug) continue;
    const name = normalizeCityDisplay(slug);
    byName.set(name, (byName.get(name) || 0) + (Number(count) || 0));
  }
  const names = [...byName.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);
  if (names.length === 0) return { label: null, names };
  if (names.length === 1) return { label: /\bCity$/.test(names[0]) ? names[0] : `${names[0]} City`, names };
  if (names.length === 2) return { label: `${names[0]} and ${names[1]}`, names };
  if (names.length === 3) return { label: `${names[0]}, ${names[1]} and ${names[2]}`, names };
  return { label: `${names[0]}, ${names[1]} and ${names.length - 2} more`, names };
}

/**
 * A city slug as the dashboard shows it.
 */
export function normalizeCityDisplay(slug) {
  if (typeof slug !== "string") return "Unknown";
  return cityDisplayName(slug) || "Unknown";
}

/**
 * The boxes answered Yes in one annotation, by the same rule as the landing page
 * (publicStats.js).
 */
export function countObstructions(annotation) {
  const boxes = [...(annotation?.selectedObjectsID ?? []), ...(annotation?.newObjects ?? [])];
  return boxes.filter((b) => b && b.obstructs === true && b.comment !== NOT_AN_OBJECT).length;
}
