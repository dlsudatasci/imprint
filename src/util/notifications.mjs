/**
 * Messages in the notification tray. A campaign email is also an entry in the user's
 * `activities` feed, `{ tag: "message", title, activity, date, campaign, href? }`,
 * unread while it is newer than `users.notificationsSeenAt`. `href` is a page on this
 * site (sitePath checks it).
 */

export const MESSAGE_TAG = "message";

/** `value` when it is a path on this site, otherwise null. "//host" is another site. */
export function sitePath(value) {
  return typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : null;
}

const timeOf = (value) => {
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? null : t;
};

/** True when `a` is a message entry newer than `seenAt` (never seen counts as unread). */
export function isUnreadMessage(a, seenAt) {
  if (!a || a.tag !== MESSAGE_TAG) return false;
  const time = timeOf(a.date);
  if (time === null) return false;
  const seen = seenAt ? timeOf(seenAt) : null;
  return seen === null || time > seen;
}

/** Whether any message in the feed is unread. */
export function hasUnreadMessage(activities, seenAt) {
  return Array.isArray(activities) && activities.some((a) => isUnreadMessage(a, seenAt));
}
