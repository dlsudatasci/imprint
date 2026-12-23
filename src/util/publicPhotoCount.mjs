/**
 * The filter for the public photo count, every annotation that is not an annotator's.
 * The landing page and the milestone emails both use it, so they cannot disagree. A new
 * object each time, with a city's filter when one is given.
 */
export function publicPhotoFilter(extra = {}) {
  return { ...extra, source: { $ne: "annotator" } };
}

/** How many photos the public site says contributors have finished. */
export function publicPhotoCount(db) {
  return db.collection("annotations").countDocuments(publicPhotoFilter());
}
