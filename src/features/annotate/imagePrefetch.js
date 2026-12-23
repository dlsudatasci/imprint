/**
 * Fetches photos before they are shown, since they can be slow to load. nginx lets
 * the browser cache them, so they are there after Next Image's reload.
 */

// The urls already asked for on this page, so each is fetched once, with
// their Image, kept so nothing collects it before it has loaded
const requested = new Map();

/** The urls of the `count` images after the 1-based `current`, without repeats. */
export function upcomingImageUrls(images, current, count = 2) {
  if (!Array.isArray(images) || !Number.isInteger(current) || current < 0) return [];
  const urls = [];
  for (const img of images.slice(current, current + count)) {
    const url = img?.url;
    if (typeof url === "string" && url && !urls.includes(url)) urls.push(url);
  }
  return urls;
}

/** Fetches each url once per page, unless the browser asks to save data. */
export function prefetchImages(urls, { priority = "low" } = {}) {
  if (typeof window === "undefined" || typeof Image === "undefined") return;
  if (navigator.connection?.saveData === true) return;
  for (const url of urls || []) {
    if (typeof url !== "string" || !url || requested.has(url)) continue;
    const img = new Image();
    requested.set(url, img);
    img.decoding = "async";
    img.fetchPriority = priority;
    img.src = url;
  }
}

/** For tests: forget the urls already fetched */
export function resetPrefetched() {
  requested.clear();
}
