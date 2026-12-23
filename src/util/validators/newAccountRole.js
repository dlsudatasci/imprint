/**
 * The fields a new account starts with. Every way of creating one uses
 * newAccountFields(), so two settings in the server's .env cover them all. They never
 * change an existing account and can never make an admin. The Accounts tab shows a
 * notice while either is on.
 *
 * SIGNUP_ROLE=annotator makes every new account an annotator, so annotators can sign up
 * before the site is public. Turn it off before contributors join. Anything else makes
 * contributors.
 *
 * SIGNUP_PILOT=true marks new contributors as pilot accounts (isPilot: true), so a
 * trial run's accounts can be told apart. Never set it on production. Anything else is
 * off.
 */
export const SIGNUP_ROLE_SETTING = "SIGNUP_ROLE";
export const SIGNUP_PILOT_SETTING = "SIGNUP_PILOT";
export const DEFAULT_ROLE = "user";
export const ANNOTATOR_ROLE = "annotator";

/** "annotator" when SIGNUP_ROLE is exactly "annotator", otherwise "user". */
export function signupRole(env = process.env) {
  return env[SIGNUP_ROLE_SETTING] === ANNOTATOR_ROLE ? ANNOTATOR_ROLE : DEFAULT_ROLE;
}

/** True when SIGNUP_PILOT is exactly "true", otherwise false. */
export function signupPilot(env = process.env) {
  return env[SIGNUP_PILOT_SETTING] === "true";
}

/**
 * The fields a new account starts with. An annotator's are the same as roleUpdate's
 * (accountAdmin.js).
 */
export function newAccountFields(env = process.env) {
  if (signupRole(env) === ANNOTATOR_ROLE) {
    return { role: ANNOTATOR_ROLE, annotatorPass: 1, annotatorActive: true };
  }
  if (signupPilot(env)) {
    return { role: DEFAULT_ROLE, isPilot: true };
  }
  return { role: DEFAULT_ROLE };
}

/**
 * What a Google account starts with, for `$setOnInsert`, since either the username or
 * the profile page may create it. An existing account keeps its fields.
 */
export function newGoogleAccountFields(now = new Date()) {
  return {
    createdAt: now,
    // Google has verified the address
    emailVerifiedAt: now,
    ...newAccountFields(),
    totalAnnotations: 0,
    hasCompletedTutorial: false,
    activities: [{ activity: "Registered to Imprint", date: now, tag: "register" }],
  };
}
