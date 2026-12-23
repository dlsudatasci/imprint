import { AUTH_COPY } from "./authCopy";

/**
 * Reads the auth routes' answers. nginx's request limit answers 429 itself,
 * before the app, so a form checks the status first and never counts on JSON:
 * readJson gives {} for anything else.
 */
export const RATE_LIMITED = 429;

/** True when the request limit refused the request. */
export function isRateLimited(res) {
  return res?.status === RATE_LIMITED;
}

/** The body as JSON, or {} when it is empty or not JSON. */
export async function readJson(res) {
  try {
    const data = await res.json();
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

/**
 * The message for a 429. The app's own 429s carry their own message, which is
 * kept. nginx's do not, so they get one that says to wait a minute.
 */
export function rateLimitMessage(data) {
  return typeof data?.message === "string" && data.message ? data.message : AUTH_COPY.tooManyAttempts;
}

/** The error NextAuth reports when the limit refused a sign-in (the url nginx sends). */
export const TOO_MANY_ATTEMPTS_ERROR = "TooManyAttempts";

/** True when signIn("credentials", { redirect: false }) was refused by the limit. */
export function signInRateLimited(result) {
  return result?.status === RATE_LIMITED || result?.error === TOO_MANY_ATTEMPTS_ERROR;
}
