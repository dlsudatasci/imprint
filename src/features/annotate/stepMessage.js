/**
 * How long a message under the photo stays: long enough to read twice, at least 5 s,
 * and 2 s plus 0.3 s a word for a long one. The box it is about is opened for the
 * person, so nothing is lost when it goes.
 */
export const MESSAGE_MIN_MS = 5000;
export const MESSAGE_BASE_MS = 2000;
export const MESSAGE_PER_WORD_MS = 300;

export function messageVisibleMs(message) {
  const words = typeof message === "string" ? message.trim().split(/\s+/).filter(Boolean).length : 0;
  return Math.max(MESSAGE_MIN_MS, MESSAGE_BASE_MS + words * MESSAGE_PER_WORD_MS);
}
