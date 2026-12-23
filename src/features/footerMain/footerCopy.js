/**
 * Every string the footer shows, so tests can check them: no em dashes and no
 * semicolons in user-facing copy.
 *
 * The thank-you line and the invitation make it feel human.
 *
 * Imprint's name, its tagline and the photo credit line are not in the
 * footer. The photos are credited one by one on the annotation screen and in
 * the tutorial (PhotoCredit).
 */
export const RESEARCHER_EMAIL = "francis_bawa@dlsu.edu.ph";
export const REPOSITORY_URL = "https://github.com/dlsudatasci/imprint";
export const LAB_URL = "https://dlsucomet.github.io/";

export const FOOTER_COPY = Object.freeze({
  // The old footer's words, brought back
  thanks: "Thank you for joining us in knowing our streets better.",
  invite: "Feel free to send us a message or view our repository.",
  emailLabel: "Email",
  sourceLabel: "GitHub",
  linksLabel: "Site pages",
  copyright: (year) => `© ${year} Imprint`,
  labLabel: "Human-X Interactions Lab",
});

/** The site's pages, in the order the footer lists them. */
export const STUDY_LINKS = Object.freeze([
  Object.freeze({ href: "/about", label: "About" }),
  Object.freeze({ href: "/demo", label: "Annotation guide" }),
  Object.freeze({ href: "/terms-of-use", label: "Informed Consent" }),
  Object.freeze({ href: "/privacy", label: "Privacy Policy" }),
]);
