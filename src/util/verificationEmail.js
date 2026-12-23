import crypto from "crypto";
import { escapeHtml } from "@/util/escapeHtml.mjs";
import { hashToken } from "@/util/hashToken";
import { createMailTransport, linkMailHtml, mailFrom, siteOrigin } from "@/util/mailer";
import { VERIFY_LINK_TTL_MS } from "@/util/validators/emailVerification.mjs";

/**
 * The verification mail, server side only: the token, its hash, the link and
 * the message. Built like the password reset in forgot-password.js: 32 random
 * bytes go in the link and only their SHA-256 is stored, so anyone able to
 * read the users collection still cannot confirm an address with it. The link
 * is built from NEXTAUTH_URL, never from the request's Host header.
 *
 * The rules (expiry, resend wait, the gate) are in
 * src/util/validators/emailVerification.mjs.
 */

/** Every word of the mail, so tests can check it: no em dashes, no semicolons. */
export const VERIFY_EMAIL_COPY = Object.freeze({
  subject: "Confirm your email for IMPRINT",
  heading: "Confirm your email address",
  greeting: (username) => (username ? `Hello ${username},` : "Hello,"),
  body: `Thank you for joining Imprint. Confirm your email address to start annotating. This link works for ${VERIFY_LINK_TTL_MS / 3600000} hours.`,
  button: "Confirm my email",
  ignore: "If you did not create an Imprint account, you can ignore this email.",
  fallback: "If the button does not work, copy this link into your browser:",
});

/** A new token for the link and the hash to store. */
export function createVerificationToken() {
  const token = crypto.randomBytes(32).toString("hex");
  return { token, hashedToken: hashToken(token) };
}

/** /verify-email?token=...&email=... on our own configured origin. */
export function verifyEmailUrl(token, email, baseUrl) {
  return `${siteOrigin(baseUrl)}/verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;
}

/** The nodemailer message for `to`, with the same look as the reset mail. */
export function buildVerificationMail({ to, username, url, from }) {
  const c = VERIFY_EMAIL_COPY;
  return {
    from: mailFrom(from),
    to,
    subject: c.subject,
    text: [c.greeting(username), "", c.body, "", url, "", c.ignore].join("\n"),
    html: linkMailHtml({
      heading: c.heading,
      greeting: escapeHtml(c.greeting(username)),
      body: c.body,
      button: c.button,
      url: escapeHtml(url),
      ignore: c.ignore,
      fallback: c.fallback,
    }),
  };
}

/**
 * Sends the mail. Throws when it could not be sent, so the caller decides what
 * that means.
 */
export async function sendVerificationEmail({ to, username, token }) {
  await createMailTransport().sendMail(buildVerificationMail({ to, username, url: verifyEmailUrl(token, to) }));
}
