import { FIRST_SESSION } from "../../features/annotate/firstSession.mjs";
import { publicPhotoCount } from "../publicPhotoCount.mjs";
import { escapeHtml } from "../escapeHtml.mjs";

/**
 * The participant email campaigns. Plain Node with no `@/` imports, so the sender, the
 * route and the tests share one definition.
 *
 * Each campaign has:
 * - `id`, also the `campaign` field of every send in `email_sends`
 * - `audience(db, now)` or `sort(db, now)`: who it goes to, and who was left out and why
 * - `variant(user)`: which version of the words
 * - `message(user, variant, links)`: `{ subject, text, html }` for the email and
 *   `{ title, activity }` for the bell
 *
 * A kind sent more than once is one campaign per round, so one email per person and
 * campaign still holds. The words were approved, so change them only with approval. No
 * em dashes and no semicolons (tested).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** A send still marked "sending" after this long was cut off before it finished. */
export const STALE_CLAIM_MS = 15 * 60 * 1000;

/** How old an account must be before it is nudged. */
export const NUDGE_AFTER_MS = 3 * DAY_MS;

/** The order in which a left-out account is counted, the first reason that fits. */
export const EXCLUSION_REASONS = Object.freeze(["noEmail", "pilot", "optedOut", "tooNew", "hasAnnotation", "alreadySent", "failedBefore"]);

export const ANIMATION_ALT = "How Imprint works: look at a street photo, answer two questions for each object, and draw what we missed.";
export const ANIMATION_PATH = "/images/email/how-it-works.gif";
/** The header's fingerprint logo, 67 by 96, drawn at 28 by 40. */
export const LOGO_PATH = "/images/email/logo.png";
export const LOGO_ALT = "Imprint";

/**
 * The names of the buttons the confirm email mentions. Written out here, since this
 * file is plain Node. campaigns.test.js checks them against the buttons.
 */
export const CONFIRM_BUTTON_LABEL = "Confirm Your Email to Start";
export const RESEND_BUTTON_LABEL = "Send a new link";

// The empty line puts a blank line between the thanks and the name, in the
// text email and (as two <br>) in the html
const SIGN_OFF = ["Thank you for joining us in knowing our streets better.", "", "Francis Bawa, Imprint", "BSMS Computer Science, DLSU"];
const FOOTER = "You're getting this because you signed up for Imprint. Don't want emails like this?";
const STOP = "Stop these emails";

const firstSessionLine = `You can start with just ${FIRST_SESSION.photos} photos, which takes about ${FIRST_SESSION.minutes} minutes.`;
const whatYouDo = "You look at street photos from Metro Manila and tell us what gets in your way on the sidewalk. It works on your phone, tablet or desktop.";

/**
 * The words of `welcome-nudge`, per variant. `after` comes between the animation and
 * the button.
 */
export const WELCOME_NUDGE_COPY = Object.freeze({
  start: Object.freeze({
    subject: "Your first sidewalk is waiting on Imprint",
    paragraphs: [
      "Thanks for signing up on Imprint. We noticed you haven't started a session yet, so this is a friendly reminder.",
      `${firstSessionLine} ${whatYouDo} You can do more if you like, and you can stop anytime.`,
    ],
    after: ["Every answer helps us understand sidewalks the way the people who walk them do."],
    button: "Start a session",
    bell: Object.freeze({
      title: "Your first session is waiting",
      activity: `Start with ${FIRST_SESSION.photos} photos, about ${FIRST_SESSION.minutes} minutes.`,
    }),
  }),
  confirm: Object.freeze({
    subject: "One step left to start on Imprint",
    paragraphs: [
      "Thanks for signing up on Imprint. We noticed you haven't started a session yet, and there's one step left: please confirm your email to start annotating.",
      `Sign in, click ${CONFIRM_BUTTON_LABEL}, then click ${RESEND_BUTTON_LABEL}, since the first one only lasts a day. Then you're all set.`,
      `${firstSessionLine} ${whatYouDo}`,
    ],
    after: [],
    button: "Sign in to confirm",
    bell: Object.freeze({
      title: "Confirm your email",
      activity: "Please confirm your email to start annotating.",
    }),
  }),
});

export function greeting(username) {
  return username ? `Hey ${username}!` : "Hey!";
}

/** A user id as text, whether it came as an ObjectId or a string. */
export const idText = (id) => (id == null ? "" : String(id));

/** When the account was made: `createdAt`, or the time inside its ObjectId for an older row without one. */
export function signedUpAt(user) {
  const created = user?.createdAt ? new Date(user.createdAt).getTime() : NaN;
  if (!Number.isNaN(created)) return created;
  const id = idText(user?._id);
  if (/^[0-9a-f]{24}$/i.test(id)) return parseInt(id.slice(0, 8), 16) * 1000;
  return NaN;
}

// All text black. The button stays white on blue, and links blue.
const BLACK = "#000000";
const BLUE = "#004aad";
const p = (text) => `<p style="color:${BLACK};font-size:16px;line-height:1.6;margin:0 0 16px">${escapeHtml(text)}</p>`;

/**
 * The logo and the name at the top. A one-row table, which Gmail and Outlook both keep
 * on one line, with `align` for Outlook and `margin` for the rest.
 */
function header(origin) {
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 auto 24px"><tr>
<td style="vertical-align:middle;padding:0 10px 0 0"><a href="${origin}" style="text-decoration:none"><img src="${origin}${LOGO_PATH}" width="28" height="40" alt="${LOGO_ALT}" style="display:inline-block;vertical-align:middle;border:0"></a></td>
<td style="vertical-align:middle"><a href="${origin}" style="color:${BLACK};text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:bold;line-height:40px">Imprint</a></td>
</tr></table>`;
}

/**
 * The email and the bell entry for one person, from a campaign's words `c`: `{ subject,
 * paragraphs, after?, animation?, button, bell, secondary? }`. `links` is `{ origin,
 * action, unsubscribe, oneClick }`. The animation is in the html only.
 *
 * `secondary: { button, path }` adds a second button, and then both are built as tables.
 */
function renderMessage(user, links, c) {
  const hello = greeting(user?.username);
  const after = c.after || [];
  // The second button's address, on this site like the first
  const secondary = c.secondary ? `${links.origin}${c.secondary.path}` : null;

  const text = [
    hello,
    "",
    ...c.paragraphs.flatMap((x) => [x, ""]),
    ...after.flatMap((x) => [x, ""]),
    `${c.button}: ${links.action}`,
    "",
    ...(secondary ? [`${c.secondary.button}: ${secondary}`, ""] : []),
    ...SIGN_OFF,
    "",
    `${FOOTER} ${STOP}: ${links.unsubscribe}`,
  ].join("\n");

  const action = escapeHtml(links.action);
  const stop = escapeHtml(links.unsubscribe);
  const origin = escapeHtml(links.origin);
  const parts = [
    header(origin),
    p(hello),
    ...c.paragraphs.map(p),
    ...(c.animation
      ? [`<a href="${origin}/contribute" style="display:block;margin:0 0 16px"><img src="${origin}${ANIMATION_PATH}" width="600" alt="${escapeHtml(ANIMATION_ALT)}" style="display:block;width:100%;max-width:600px;height:auto;border:0"></a>`]
      : []),
    ...after.map(p),
    ...(secondary
      ? [
        buttonTable(action, c.button, "primary"),
        linkUnder(action, "0 0 16px"),
        buttonTable(escapeHtml(secondary), c.secondary.button, "secondary"),
        linkUnder(escapeHtml(secondary), "0 0 24px"),
      ]
      : [
        `<div style="text-align:center;margin:24px 0 8px"><a href="${action}" style="background-color:${BLUE};color:#ffffff;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block">${escapeHtml(c.button)}</a></div>`,
        linkUnder(action, "0 0 24px"),
      ]),
    `<p style="color:${BLACK};font-size:16px;line-height:1.6;margin:0 0 24px">${SIGN_OFF.map(escapeHtml).join("<br>")}</p>`,
    `<hr style="border:0;border-top:1px solid #e2e8f0;margin:0 0 16px">`,
    `<p style="color:${BLACK};font-size:12px;line-height:1.5;margin:0">${escapeHtml(FOOTER)} <a href="${stop}" style="color:${BLUE}">${STOP}</a></p>`,
  ];
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;padding:24px 16px;background:#ffffff;color:${BLACK}">
${parts.join("\n")}
</div>`;

  return {
    email: { subject: c.subject, text, html },
    // `href` is the page the bell message opens, a path on this site
    bell: { title: c.bell.title, activity: c.bell.activity, ...(c.bell.href ? { href: c.bell.href } : {}) },
  };
}

/** A button's address written out under it, small and centered. `href` is already escaped. */
function linkUnder(href, margin) {
  return `<p style="color:${BLACK};font-size:12px;text-align:center;margin:${margin}"><a href="${href}" style="color:${BLUE};word-break:break-all">${href}</a></p>`;
}

/** Both table buttons are this size, so the two match (the 2 px border inside it). */
export const BUTTON_WIDTH = 240;
export const BUTTON_HEIGHT = 44;

/**
 * A button that works in Gmail and Outlook: a one-cell table with a fixed size, since
 * Outlook ignores padding and width on a link. The link fills it, so all of it can be
 * clicked. `href` is already escaped. `kind` is "primary" or "secondary".
 */
function buttonTable(href, label, kind) {
  const fill = kind === "primary" ? BLUE : "#ffffff";
  const ink = kind === "primary" ? "#ffffff" : BLUE;
  const inner = BUTTON_HEIGHT - 4;
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin:${kind === "primary" ? "24px" : "0"} auto 8px"><tr>
<td align="center" valign="middle" width="${BUTTON_WIDTH}" height="${BUTTON_HEIGHT}" bgcolor="${fill}" style="width:${BUTTON_WIDTH}px;height:${BUTTON_HEIGHT}px;background-color:${fill};border:2px solid ${BLUE};border-radius:6px;mso-padding-alt:0;box-sizing:border-box"><a href="${href}" style="display:block;width:${BUTTON_WIDTH - 4}px;line-height:${inner}px;mso-line-height-rule:exactly;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:${ink};text-align:center;text-decoration:none;border-radius:6px">${escapeHtml(label)}</a></td>
</tr></table>`;
}

function welcomeNudgeMessage(user, variant, links) {
  const c = WELCOME_NUDGE_COPY[variant];
  if (!c) throw new Error(`welcome-nudge has no variant "${variant}"`);
  return renderMessage(user, links, { ...c, animation: true });
}

/**
 * Sorts every contributor into the audience or one reason for leaving them out: `{
 * eligible: [user], excluded: { reason: count }, failed: [user] }`. `failed` are those
 * whose earlier send failed and who would be in the audience now, for retry-failed.
 */
export async function sortAudience(db, campaignId, now = new Date()) {
  const users = await db
    .collection("users")
    .find(
      { role: { $in: ["user", null] } },
      { projection: { _id: 1, username: 1, email: 1, emailVerifiedAt: 1, createdAt: 1, isPilot: 1, emailOptOutAt: 1 } },
    )
    .toArray();

  const annotated = new Set(
    (await db.collection("annotations").distinct("userId", { status: "completed" })).map(idText),
  );
  const sends = new Map();
  for (const s of await db.collection("email_sends").find({ campaign: campaignId }, { projection: { userId: 1, status: 1, claimedAt: 1 } }).toArray()) {
    // A claim left "sending" for long is a run that stopped mid-send: the
    // email may not have gone, so it counts as failed and retry-failed takes it
    const stale = s.status === "sending" && now.getTime() - new Date(s.claimedAt).getTime() > STALE_CLAIM_MS;
    sends.set(idText(s.userId), stale ? "failed" : s.status);
  }

  const cutoff = now.getTime() - NUDGE_AFTER_MS;
  const excluded = Object.fromEntries(EXCLUSION_REASONS.map((r) => [r, 0]));
  const eligible = [];
  const failed = [];
  for (const user of users) {
    const id = idText(user._id);
    const signedUp = signedUpAt(user);
    const sent = sends.get(id);
    let reason = null;
    if (!user.email) reason = "noEmail";
    else if (user.isPilot) reason = "pilot";
    else if (user.emailOptOutAt) reason = "optedOut";
    else if (Number.isNaN(signedUp) || signedUp > cutoff) reason = "tooNew";
    else if (annotated.has(id)) reason = "hasAnnotation";
    else if (sent === "failed") reason = "failedBefore";
    else if (sent) reason = "alreadySent";

    if (reason) excluded[reason] += 1;
    if (reason === "failedBefore") failed.push(user);
    if (!reason) eligible.push(user);
  }
  return { eligible, excluded, failed };
}

export const welcomeNudge = Object.freeze({
  id: "welcome-nudge",
  variants: Object.freeze(["start", "confirm"]),
  /** The daily task sends it only after it has been sent once by hand. */
  manualFirst: true,
  sort(db, now = new Date()) {
    return sortAudience(db, this.id, now);
  },
  async audience(db, now = new Date()) {
    const { eligible } = await sortAudience(db, this.id, now);
    return eligible.map((u) => u._id);
  },
  variant(user) {
    return user?.emailVerifiedAt ? "start" : "confirm";
  },
  /** The button's address for a variant. Both go to /contribute: signed out, that is the sign-in. */
  actionPath() {
    return "/contribute";
  },
  message: welcomeNudgeMessage,
});

// ---------------------------------------------------------------------------
// Community milestones, the inactivity reminder, the exit questionnaire
// ---------------------------------------------------------------------------

/** The community milestones, in photos finished by contributors. More can be added to the list. */
export const MILESTONES = Object.freeze([1000, 1500, 2000, 2500]);
/** A contributor is reminded once their latest finished photo is this old. */
export const INACTIVE_AFTER_MS = 5 * DAY_MS;
/** At most this many reminders per person in the whole study. */
export const INACTIVITY_ROUNDS = 3;
export const EXIT_QUESTIONNAIRE_ID = "exit-questionnaire";
export const EXIT_QUESTIONNAIRE_PATH = "/contribute/exit-survey";
export const LEADERBOARD_ANNOUNCEMENT_ID = "leaderboard-announcement";
export const LEADERBOARD_PATH = "/contribute/leaderboard";

/** These campaigns have one version of their words. */
const ONE_VARIANT = "standard";
const ONE_VARIANT_LIST = Object.freeze([ONE_VARIANT]);

/** 1000 as "1,000" */
export const photosText = (n) => Number(n).toLocaleString("en-US");

/** The words of a milestone email. `next` is the next goal, or null for the last milestone. */
export function milestoneCopy(milestone, next = null) {
  const n = photosText(milestone);
  const why = "Every photo helps us understand sidewalks the way the people who walk them do.";
  return {
    subject: `We've reached ${n} photos on Imprint!`,
    paragraphs: [
      `Together, Imprint's contributors have now finished ${n} street photos, and you are part of that.`,
      next ? `${why} Our next goal is ${photosText(next)} photos.` : why,
    ],
    button: "Keep going",
    bell: {
      title: `${n} photos reached!`,
      activity: `Imprint's contributors have finished ${n} photos. Thank you for being part of it.`,
      href: "/contribute",
    },
  };
}

/** The words of the inactivity reminder, the same in each round. */
export const INACTIVITY_COPY = Object.freeze({
  subject: "Your sidewalks are waiting on Imprint",
  paragraphs: Object.freeze([
    "It's been a few days since your last session on Imprint, so this is a friendly reminder.",
    `A session of ${FIRST_SESSION.photos} photos takes about ${FIRST_SESSION.minutes} minutes, and it works on your phone, tablet or desktop. You can stop anytime.`,
  ]),
  button: "Continue annotating",
  bell: Object.freeze({
    title: "Ready for another session?",
    activity: `A session of ${FIRST_SESSION.photos} photos takes about ${FIRST_SESSION.minutes} minutes.`,
    href: "/contribute",
  }),
});

/** The words of the exit questionnaire invitation. */
export const EXIT_QUESTIONNAIRE_COPY = Object.freeze({
  subject: "One last thing from Imprint",
  paragraphs: Object.freeze([
    "The Imprint study is coming to a close. Thank you for being part of it.",
    "Before we wrap up, we'd love to hear about your experience. The exit questionnaire is optional and takes a few minutes. Your answers help us understand what worked and what didn't.",
  ]),
  button: "Answer the questionnaire",
  bell: Object.freeze({
    title: "Tell us about your experience",
    activity: "The optional exit questionnaire takes a few minutes.",
    href: EXIT_QUESTIONNAIRE_PATH,
  }),
});

/** The words of the leaderboard announcement. */
export const LEADERBOARD_ANNOUNCEMENT_COPY = Object.freeze({
  subject: "See where you stand on the Imprint leaderboard",
  paragraphs: Object.freeze([
    "We've added a leaderboard to Imprint. It ranks contributors by the photos they've finished, and every photo you finish counts toward your place.",
    "You choose whether your username is shown. If you'd rather not, you appear as a number instead, and you can change this anytime.",
    "Ready to move up the leaderboard?",
  ]),
  button: "See the leaderboard",
  secondary: Object.freeze({ button: "Start annotating", path: "/contribute" }),
  bell: Object.freeze({
    title: "New: the leaderboard",
    activity: "See where you stand among Imprint's contributors.",
    href: LEADERBOARD_PATH,
  }),
});

const USER_FIELDS = { _id: 1, username: 1, email: 1, emailVerifiedAt: 1, createdAt: 1, isPilot: 1, emailOptOutAt: 1 };

/** Every contributor account: `role` "user" or missing. Annotators and admins are never read. */
function contributorAccounts(db) {
  return db.collection("users").find({ role: { $in: ["user", null] } }, { projection: USER_FIELDS }).toArray();
}

/**
 * The sends of some campaigns: campaign id, then user id, to `{ status, at }`. One left
 * "sending" for long counts as failed.
 */
async function sendsByCampaign(db, campaignIds, now) {
  const out = new Map(campaignIds.map((id) => [id, new Map()]));
  const rows = await db
    .collection("email_sends")
    .find({ campaign: { $in: campaignIds } }, { projection: { campaign: 1, userId: 1, status: 1, claimedAt: 1, sentAt: 1 } })
    .toArray();
  for (const s of rows) {
    const stale = s.status === "sending" && now.getTime() - new Date(s.claimedAt).getTime() > STALE_CLAIM_MS;
    const at = new Date(s.sentAt ?? s.claimedAt).getTime();
    out.get(s.campaign)?.set(idText(s.userId), { status: stale ? "failed" : s.status, at: Number.isNaN(at) ? null : at });
  }
  return out;
}

/**
 * Each contributor's latest finished photo, as a time. `null` when they have one but
 * none with a usable date.
 */
async function latestPhotoTimes(db) {
  const latest = new Map();
  const rows = await db
    .collection("annotations")
    .find({ status: "completed", source: { $ne: "annotator" } }, { projection: { userId: 1, date: 1 } })
    .toArray();
  for (const a of rows) {
    const id = idText(a.userId);
    const t = a.date == null ? NaN : new Date(a.date).getTime();
    const kept = latest.get(id);
    if (Number.isNaN(t)) {
      if (kept === undefined) latest.set(id, null);
    } else if (kept == null || t > kept) latest.set(id, t);
  }
  return latest;
}

const BASE_REASONS = ["noEmail", "pilot", "optedOut"];
const SEND_REASONS = ["alreadySent", "failedBefore"];

/**
 * Sorts contributors for a campaign: the shared reasons first, then its own
 * `reasonFor(user, id)`, then a failed send, so `failed` holds only people who would be
 * in the audience now.
 */
function sortContributors(users, sent, ownReasons, reasonFor) {
  const excluded = Object.fromEntries([...BASE_REASONS, ...ownReasons, ...SEND_REASONS].map((r) => [r, 0]));
  const eligible = [];
  const failed = [];
  for (const user of users) {
    const id = idText(user._id);
    const status = sent.get(id)?.status;
    let reason = null;
    if (!user.email) reason = "noEmail";
    else if (user.isPilot) reason = "pilot";
    else if (user.emailOptOutAt) reason = "optedOut";
    else if (status && status !== "failed") reason = "alreadySent";
    else reason = reasonFor(user, id) || (status === "failed" ? "failedBefore" : null);

    if (reason) excluded[reason] += 1;
    if (reason === "failedBefore") failed.push(user);
    if (!reason) eligible.push(user);
  }
  return { eligible, excluded, failed };
}

/** What the new campaigns share: one version of the words, and `audience` as the ids `sort` lets through. */
function eventCampaign({ id, family = null, copy, actionPath, sort, ...rest }) {
  return Object.freeze({
    id,
    family,
    variants: ONE_VARIANT_LIST,
    variant: () => ONE_VARIANT,
    actionPath: () => actionPath,
    sort,
    async audience(db, now = new Date()) {
      return (await sort(db, now)).eligible.map((u) => u._id);
    },
    message: (user, variant, links) => renderMessage(user, links, copy),
    ...rest,
  });
}

/** The highest milestone the count has reached, or null below the first. */
export function milestoneDue(count, milestones = MILESTONES) {
  const reached = milestones.filter((m) => count >= m);
  return reached.length ? Math.max(...reached) : null;
}

/**
 * A community milestone, to contributors with a finished photo. Sent only while it is
 * the highest one reached, so one that was passed is never sent late.
 */
function milestoneCampaign(milestone, next) {
  const id = `milestone-${milestone}`;
  return eventCampaign({
    id,
    family: "milestone",
    milestone,
    copy: milestoneCopy(milestone, next),
    actionPath: "/contribute",
    async sort(db, now = new Date()) {
      const photos = await publicPhotoCount(db);
      const due = milestoneDue(photos) === milestone;
      if (!due) {
        const none = sortContributors([], new Map(), ["noPhoto"], () => null);
        return { ...none, info: { photos, due } };
      }
      const [users, sends, latest] = await Promise.all([contributorAccounts(db), sendsByCampaign(db, [id], now), latestPhotoTimes(db)]);
      const sorted = sortContributors(users, sends.get(id), ["noPhoto"], (user, userId) => (latest.has(userId) ? null : "noPhoto"));
      return { ...sorted, info: { photos, due } };
    },
  });
}

const inactivityId = (round) => `inactivity-${round}`;
const INACTIVITY_IDS = Object.freeze(Array.from({ length: INACTIVITY_ROUNDS }, (_, i) => inactivityId(i + 1)));

/**
 * Round `round` of the inactivity reminder: to a contributor with no photo for 5 days,
 * who has had exactly the rounds before and, after the first, finished a photo since
 * the last one. So one quiet spell is one email, and nobody gets more than three.
 */
function inactivityCampaign(round) {
  const id = inactivityId(round);
  return eventCampaign({
    id,
    family: "inactivity",
    round,
    // The animation, as welcome-nudge has it, after the "A session of 5
    // photos..." paragraph and before the button
    copy: { ...INACTIVITY_COPY, animation: true },
    actionPath: "/contribute",
    async sort(db, now = new Date()) {
      const [users, sends, latest] = await Promise.all([contributorAccounts(db), sendsByCampaign(db, INACTIVITY_IDS, now), latestPhotoTimes(db)]);
      const quietSince = now.getTime() - INACTIVE_AFTER_MS;
      return sortContributors(users, sends.get(id), ["noPhoto", "otherRound", "active", "notBack"], (user, userId) => {
        const last = latest.get(userId);
        if (last == null) return "noPhoto";
        let previous = null;
        for (let r = 1; r < round; r++) {
          previous = sends.get(inactivityId(r)).get(userId);
          if (!previous || previous.status === "failed") return "otherRound";
        }
        if (last > quietSince) return "active";
        if (previous && !(previous.at !== null && last > previous.at)) return "notBack";
        return null;
      });
    },
  });
}

/**
 * The exit questionnaire invitation, to every contributor. Sent by hand only
 * (`manualOnly`), whatever CAMPAIGN_AUTOSEND says.
 */
export const exitQuestionnaire = eventCampaign({
  id: EXIT_QUESTIONNAIRE_ID,
  manualOnly: true,
  copy: EXIT_QUESTIONNAIRE_COPY,
  actionPath: EXIT_QUESTIONNAIRE_PATH,
  async sort(db, now = new Date()) {
    const [users, sends] = await Promise.all([contributorAccounts(db), sendsByCampaign(db, [EXIT_QUESTIONNAIRE_ID], now)]);
    return sortContributors(users, sends.get(EXIT_QUESTIONNAIRE_ID), [], () => null);
  },
});

/**
 * The leaderboard announcement, to contributors with a finished photo. Sent once, by
 * hand only. `holdSameDay` would hold back anyone emailed in the last 20 hours, and is
 * off for this one.
 */
export const leaderboardAnnouncement = eventCampaign({
  id: LEADERBOARD_ANNOUNCEMENT_ID,
  manualOnly: true,
  holdSameDay: false,
  copy: LEADERBOARD_ANNOUNCEMENT_COPY,
  actionPath: LEADERBOARD_PATH,
  async sort(db, now = new Date()) {
    const [users, sends, latest] = await Promise.all([
      contributorAccounts(db),
      sendsByCampaign(db, [LEADERBOARD_ANNOUNCEMENT_ID], now),
      latestPhotoTimes(db),
    ]);
    return sortContributors(users, sends.get(LEADERBOARD_ANNOUNCEMENT_ID), ["noPhoto"], (user, userId) => (latest.has(userId) ? null : "noPhoto"));
  },
});

export const milestoneCampaigns = Object.freeze(MILESTONES.map((m, i) => milestoneCampaign(m, MILESTONES[i + 1] ?? null)));
export const inactivityCampaigns = Object.freeze(INACTIVITY_IDS.map((_, i) => inactivityCampaign(i + 1)));

export const CAMPAIGNS = Object.freeze(
  Object.fromEntries([welcomeNudge, ...milestoneCampaigns, ...inactivityCampaigns, exitQuestionnaire, leaderboardAnnouncement].map((c) => [c.id, c])),
);

/**
 * A family is a kind of email sent in rounds, named as one in CAMPAIGN_AUTOSEND.
 * `preview` is what a preview of it sends.
 */
export const FAMILIES = Object.freeze({
  milestone: Object.freeze({ members: milestoneCampaigns, preview: Object.freeze([milestoneCampaigns[0], milestoneCampaigns.at(-1)]) }),
  inactivity: Object.freeze({ members: inactivityCampaigns, preview: Object.freeze([inactivityCampaigns[0]]) }),
});

/** The order of one daily run (`campaign: "all"`). The exit questionnaire and the leaderboard announcement are never in it. */
export const AUTO_ORDER = Object.freeze([welcomeNudge, ...milestoneCampaigns, ...inactivityCampaigns]);

const own = (object, key) => typeof key === "string" && Object.prototype.hasOwnProperty.call(object, key);

export function findCampaign(id) {
  return own(CAMPAIGNS, id) ? CAMPAIGNS[id] : null;
}

/** A family by its name, or null. */
export function findFamily(name) {
  return own(FAMILIES, name) ? FAMILIES[name] : null;
}
