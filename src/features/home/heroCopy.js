/**
 * Every string the landing page's hero shows, so tests can check them: no em
 * dashes and no semicolons in user-facing copy.
 *
 * Imprint is presented as a platform, not as one study, so the hero does not
 * describe the research. The welcome, the map and the figures stay. It says
 * "obstructions" and not "safety": safety is not something Imprint asks about,
 * and obstructions are what it collects. The hint under the map ("Select a
 * city to see its figures below.") was taken out.
 */
export const HERO_COPY = Object.freeze({
  // "Imprint" is drawn in the brand blue
  titleLead: "Welcome to",
  titleName: "Imprint",
  lead:
    "We aim to accelerate crowdsourced streetscape data collection to understand how people perceive accessibility, obstructions, and walkability in urban environments.",
  ctaSignedOut: "Start volunteering",
  ctaSignedIn: "Go to your dashboard",
  secondary: "Learn more",
});
