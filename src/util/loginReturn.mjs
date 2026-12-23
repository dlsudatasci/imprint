/**
 * The pages an email can lead to, which sign-in then returns to. Anything else in
 * `next` is ignored, so the address can never send someone to another site.
 */
export const RETURN_PATHS = Object.freeze(["/contribute/exit-survey", "/contribute/leaderboard"]);

/** Where a signed-out visitor to `pathname` is sent to sign in. */
export function loginPathFor(pathname) {
  return RETURN_PATHS.includes(pathname) ? `/login?next=${encodeURIComponent(pathname)}` : "/login";
}

/** Where sign-in leads: the listed page asked for in `next`, or the dashboard. */
export function afterLoginPath(next) {
  return typeof next === "string" && RETURN_PATHS.includes(next) ? next : "/contribute";
}
