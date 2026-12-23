import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ObjectId } from "mongodb";
import { createMockCollection, createMockDb } from "@/test-utils/api-helpers";

vi.mock("@/util/mongodb", () => ({ connectToDatabase: vi.fn() }));
vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next-auth/react", () => ({ useSession: vi.fn() }));
vi.mock("@/pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));
vi.mock("@/ui/page", () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock("@/features/layout/contentSkeleton", () => ({ default: () => null }));
vi.mock("./infoSection", () => ({ default: () => <div data-testid="dashboard-info" /> }));

import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import ContributePage, { getServerSideProps } from "@/pages/contribute/index";

const USER_ID = "6ac4cfd8d52b60835699bbc4";

// The login token as it was at sign-up: role "user". An admin has since made
// the account an annotator in the database.
const staleToken = () => ({
  user: { _id: USER_ID, username: "annotator-f", role: "user", hasCompletedTutorial: false },
});

function setupDb(dbUser) {
  getServerSession.mockResolvedValue(staleToken());
  const users = createMockCollection({ findOne: vi.fn().mockResolvedValue(dbUser) });
  connectToDatabase.mockResolvedValue({ db: createMockDb({ users }) });
}

beforeEach(() => vi.clearAllMocks());

// _app passes `session` to SessionProvider and not to the page, so the
// dashboard read the token's role and showed the contributor dashboard to
// annotators once the token was refetched
describe("contributor dashboard (/contribute)", () => {
  it("returns the database values as liveUser, apart from the session", async () => {
    setupDb({ _id: new ObjectId(USER_ID), role: "annotator", hasCompletedTutorial: true, totalAnnotations: 4, age: 30 });
    const { props } = await getServerSideProps({ req: {}, res: {} });
    expect(props.liveUser).toEqual({
      role: "annotator", hasCompletedTutorial: true, totalAnnotations: 4, isProfileIncomplete: false,
      needsEmailVerification: false,
    });
  });

  it("shows the lower dashboard to an annotator too, with the badge from the database", async () => {
    setupDb({ _id: new ObjectId(USER_ID), role: "annotator", hasCompletedTutorial: true, age: 30 });
    const { props } = await getServerSideProps({ req: {}, res: {} });
    // What _app passes on: everything except `session`
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose, as _app does
    const { session, ...pageProps } = props;
    useSession.mockReturnValue({ data: staleToken(), status: "authenticated" });
    const html = renderToStaticMarkup(<ContributePage {...pageProps} />);
    expect(html).toContain("dashboard-info");
    expect(html).toContain("Annotator");
  });

  it("still shows the lower dashboard to contributors", async () => {
    setupDb({ _id: new ObjectId(USER_ID), role: "user", hasCompletedTutorial: true, age: 30 });
    const { props } = await getServerSideProps({ req: {}, res: {} });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose, as _app does
    const { session, ...pageProps } = props;
    useSession.mockReturnValue({ data: staleToken(), status: "authenticated" });
    expect(renderToStaticMarkup(<ContributePage {...pageProps} />)).toContain("dashboard-info");
  });

  it("signs a deleted account out", async () => {
    setupDb(null);
    const { props } = await getServerSideProps({ req: {}, res: {} });
    expect(props).toMatchObject({ liveUser: null, accountGone: true });
    useSession.mockReturnValue({ data: staleToken(), status: "authenticated" });
    expect(renderToStaticMarkup(<ContributePage {...props} />)).not.toContain("dashboard-info");
  });

  it("falls back to the token when the database cannot be read", async () => {
    getServerSession.mockResolvedValue(staleToken());
    connectToDatabase.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { props } = await getServerSideProps({ req: {}, res: {} });
    expect(props.liveUser).toBeNull();
    useSession.mockReturnValue({ data: staleToken(), status: "authenticated" });
    expect(renderToStaticMarkup(<ContributePage liveUser={props.liveUser} />)).toContain("dashboard-info");
  });
});

// Email verification before annotation
describe("contributor dashboard and email verification", () => {
  const ready = { _id: new ObjectId(USER_ID), role: "user", hasCompletedTutorial: true, age: 30 };
  const render = async (dbUser) => {
    setupDb(dbUser);
    const { props } = await getServerSideProps({ req: {}, res: {} });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose, as _app does
    const { session, ...pageProps } = props;
    useSession.mockReturnValue({ data: staleToken(), status: "authenticated" });
    return { props, html: renderToStaticMarkup(<ContributePage {...pageProps} />) };
  };

  it("reads whether the address needs confirming from the database", async () => {
    const { props } = await render({ ...ready, emailVerifiedAt: null });
    expect(props.liveUser.needsEmailVerification).toBe(true);
    const confirmed = await render({ ...ready, emailVerifiedAt: new Date("2026-10-25") });
    expect(confirmed.props.liveUser.needsEmailVerification).toBe(false);
  });

  it("asks an unconfirmed contributor to confirm, in the main button and a notice, instead of Let's Annotate", async () => {
    const { html } = await render({ ...ready, emailVerifiedAt: null });
    expect(html).toContain("Confirm Your Email to Start");
    expect(html).toContain("Confirm your email address to start annotating.");
    expect(html).toContain('href="/check-email"');
    expect(html).not.toContain("Let&#x27;s Annotate!");
  });

  // On the server the tutorial and annotate buttons say Loading... until the
  // session check runs in the browser
  it("keeps the tutorial first, and still shows the notice", async () => {
    const { html } = await render({ ...ready, hasCompletedTutorial: false, emailVerifiedAt: null });
    expect(html).toContain("Loading...");
    expect(html).not.toContain("Confirm Your Email to Start");
    expect(html).toContain("Confirm your email address to start annotating.");
  });

  it("keeps the annotate button once confirmed, and never holds back an annotator", async () => {
    for (const dbUser of [{ ...ready, emailVerifiedAt: new Date() }, { ...ready, role: "annotator", emailVerifiedAt: null }]) {
      const { html } = await render(dbUser);
      expect(html).toContain("Loading...");
      expect(html).not.toContain("Confirm Your Email to Start");
      expect(html).not.toContain("Confirm your email address to start annotating.");
      expect(html).not.toContain('href="/check-email"');
    }
  });
});

// The exit questionnaire invitation
describe("the dashboard's Exit Questionnaire button", () => {
  const ready = { _id: new ObjectId(USER_ID), role: "user", hasCompletedTutorial: true, age: 30, emailVerifiedAt: new Date("2026-10-25") };
  function setupWith(dbUser, { sent = false, answered = false, failing = false } = {}) {
    getServerSession.mockResolvedValue(staleToken());
    const users = createMockCollection({ findOne: vi.fn().mockResolvedValue(dbUser) });
    const email_sends = createMockCollection({
      findOne: failing ? vi.fn().mockRejectedValue(new Error("down")) : vi.fn().mockResolvedValue(sent ? { _id: "s" } : null),
    });
    const exit_surveys = createMockCollection({ findOne: vi.fn().mockResolvedValue(answered ? { _id: "r" } : null) });
    connectToDatabase.mockResolvedValue({ db: createMockDb({ users, email_sends, exit_surveys }) });
    return { email_sends };
  }
  const render = async (...args) => {
    const mocks = setupWith(...args);
    const { props } = await getServerSideProps({ req: {}, res: {} });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose, as _app does
    const { session, ...pageProps } = props;
    useSession.mockReturnValue({ data: staleToken(), status: "authenticated" });
    return { props, mocks, html: renderToStaticMarkup(<ContributePage {...pageProps} />) };
  };

  it("shows for a contributor sent the invitation with no response, after Replay Tutorial, going to the questionnaire", async () => {
    const { html, props, mocks } = await render(ready, { sent: true });
    expect(props.liveUser.exitQuestionnaire).toBe(true);
    expect(html).toContain("Exit Questionnaire");
    expect(html).toContain('href="/contribute/exit-survey"');
    expect(html.indexOf("Replay Tutorial")).toBeLessThan(html.indexOf("Exit Questionnaire"));
    expect(mocks.email_sends.findOne.mock.calls[0][0]).toEqual({ campaign: "exit-questionnaire", userId: USER_ID, status: "sent" });
  });

  it("goes once they submit, and never shows without a send", async () => {
    for (const state of [{ sent: true, answered: true }, { sent: false }, { sent: false, answered: true }]) {
      const { html, props } = await render(ready, state);
      expect(props.liveUser.exitQuestionnaire, JSON.stringify(state)).toBeUndefined();
      expect(html).not.toContain("Exit Questionnaire");
    }
  });

  it("never shows to an annotator, and does not even ask", async () => {
    const { html, mocks } = await render({ ...ready, role: "annotator" }, { sent: true });
    expect(html).not.toContain("Exit Questionnaire");
    expect(mocks.email_sends.findOne).not.toHaveBeenCalled();
  });

  it("leaves the dashboard as it is when the invitation cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { html, props } = await render(ready, { failing: true });
    expect(props.liveUser).toMatchObject({ role: "user", hasCompletedTutorial: true });
    expect(props.liveUser.exitQuestionnaire).toBeUndefined();
    expect(html).toContain("dashboard-info");
  });
});
