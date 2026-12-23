/**
 * Turns a photo count into a distance people can picture: each photo counts as 10 m of
 * sidewalk, along a ladder of Philippine landmarks. It is for motivation, not a
 * measurement. In whole metres, so comparisons are exact.
 */

/** Sidewalk counted per annotated photo, in metres */
export const METERS_PER_PHOTO = 10;

/**
 * The ladder, shortest first. The lengths are from each landmark's English Wikipedia
 * article. No routes such as "Manila to Baguio", which have no single length. `place`
 * reads after "the length of".
 */
export const MILESTONES = Object.freeze([
  Object.freeze({ place: "Jones Bridge", meters: 115 }),
  Object.freeze({ place: "Quezon Bridge", meters: 447 }),
  Object.freeze({ place: "Kalaw Avenue", meters: 1400 }),
  Object.freeze({ place: "the San Juanico Bridge", meters: 2164 }),
  Object.freeze({ place: "Roxas Boulevard", meters: 7600 }),
  Object.freeze({ place: "EDSA", meters: 23800 }),
  Object.freeze({ place: "the Pasig River", meters: 25200 }),
  Object.freeze({ place: "C-5 Road", meters: 43870 }),
  Object.freeze({ place: "SCTEX", meters: 93770 }),
  Object.freeze({ place: "Palawan Island", meters: 425000 }),
  Object.freeze({ place: "the Pan-Philippine Highway", meters: 3379730 }),
]);

/** Metres of sidewalk counted for a number of annotated photos */
export function metersForPhotos(count) {
  const n = Number(count);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) * METERS_PER_PHOTO : 0;
}

/** "400 m" under a kilometre, "2.16 km" from there, in Philippine number style */
export function formatDistance(meters) {
  const m = Math.max(0, Math.round(Number(meters) || 0));
  if (m < 1000) return `${m.toLocaleString("en-PH")} m`;
  return `${(m / 1000).toLocaleString("en-PH", { maximumFractionDigits: 2 })} km`;
}

/** The last milestone already reached, or null before the first */
export function previousMilestone(meters) {
  let reached = null;
  for (const m of MILESTONES) if (m.meters <= meters) reached = m;
  return reached;
}

/**
 * How far from the last landmark to the next one, 0 to 100. Measured from zero, the bar
 * toward a far landmark would barely move.
 */
export function stepProgress(meters) {
  const next = nextMilestone(meters);
  if (!next) return 100;
  const from = previousMilestone(meters)?.meters ?? 0;
  return Math.min(100, Math.max(0, ((meters - from) / (next.meters - from)) * 100));
}

/** The first milestone still ahead, or null once every one is passed */
export function nextMilestone(meters) {
  return MILESTONES.find((m) => m.meters > meters) ?? null;
}

/**
 * The milestone a session crossed, or null. From the counts before and after, so it is
 * celebrated once. When a long session crosses several, it is the largest.
 */
export function getCrossedMilestone(previousCount, currentCount) {
  const before = metersForPhotos(previousCount);
  const after = metersForPhotos(currentCount);
  let crossed = null;
  for (const milestone of MILESTONES) {
    if (before < milestone.meters && after >= milestone.meters) crossed = milestone;
  }
  return crossed;
}
