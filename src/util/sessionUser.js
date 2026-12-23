/**
 * What the login cookie holds about the person: only the fields the app reads from the
 * session. The browser sends it on every request, and with the whole user record
 * NextAuth would split it into several cookies, which nginx refuses with a 502.
 *
 *   _id                     every API route that finds the account, as a string
 *   username                the annotation routes, the navbar and the dashboard
 *   email                   the onboarding routes, the account menu, /check-email
 *   name, image             the onboarding routes (the Google profile)
 *   role                    the dashboard, when the database cannot be read
 *   hasCompletedTutorial    the navbar and the dashboard
 *   isNewGoogleUser         /choose-username and the dashboard's redirect
 *   isProfileIncomplete     the navbar, /complete-profile and the dashboard
 *   needsEmailVerification  the navbar, /check-email and the dashboard
 *   emailVerifiedAt         set with needsEmailVerification
 */
export const SESSION_USER_FIELDS = Object.freeze([
  "_id",
  "username",
  "email",
  "name",
  "image",
  "role",
  "hasCompletedTutorial",
  "isNewGoogleUser",
  "isProfileIncomplete",
  "needsEmailVerification",
  "emailVerifiedAt",
]);

/** Never sent to the browser, even if one is added to SESSION_USER_FIELDS by mistake. */
export const NEVER_IN_SESSION = Object.freeze([
  "hashedPassword",
  "activities",
  "emailVerifyToken",
  "emailVerifyExpire",
  "emailVerifySentAt",
  "resetPasswordToken",
  "resetPasswordExpire",
]);

/** The cookie's copy of a person: SESSION_USER_FIELDS only, with _id as a string. */
export function toSessionUser(user) {
  if (!user || typeof user !== "object") return user;
  const out = {};
  for (const field of SESSION_USER_FIELDS) {
    if (user[field] === undefined) continue;
    out[field] = field === "_id" && user._id !== null ? String(user._id) : user[field];
  }
  return out;
}

/** A copy of user without the NEVER_IN_SESSION fields. */
export function withoutPrivateFields(user) {
  const out = { ...user };
  for (const field of NEVER_IN_SESSION) delete out[field];
  return out;
}
