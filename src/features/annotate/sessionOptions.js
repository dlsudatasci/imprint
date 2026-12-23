/**
 * The session picker's sizes. The server decides which ones a person may choose
 * (validators/annotationGet.js) and sends them as `sessionSizes`. Until then the
 * contributor list is shown. Sizes with no time estimate show none.
 */
import { FIRST_SESSION } from "./firstSession.mjs";

export { FIRST_SESSION };

/**
 * The times allow just under a minute a photo, from how long contributors take. The
 * emails give the 5-photo one too (FIRST_SESSION).
 */
export const CONTRIBUTOR_OPTIONS = [
  { count: FIRST_SESSION.photos, label: "05", time: `4-${FIRST_SESSION.minutes} minutes` },
  { count: 10, label: "10", time: "8-10 minutes" },
  { count: 20, label: "20", time: "15-20 minutes" },
  { count: 40, label: "40", time: "30-40 minutes" },
];

export function sessionOptionsFor(sizes, { annotator = false } = {}) {
  const valid = Array.isArray(sizes) && sizes.length > 0 && sizes.every((n) => Number.isInteger(n) && n > 0);
  if (!valid) return CONTRIBUTOR_OPTIONS;
  return sizes.map((count) => {
    const known = annotator ? null : CONTRIBUTOR_OPTIONS.find((o) => o.count === count);
    return known || { count, label: String(count).padStart(2, "0"), time: null };
  });
}
