import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ObjectId } from "mongodb";
import { decode } from "next-auth/jwt";
import { createMockCollection, createMockDb } from "@/test-utils/api-helpers";

vi.mock("@/util/mongodb", () => ({ connectToDatabase: vi.fn() }));
vi.mock("next-auth", () => ({ default: vi.fn() }));

import { connectToDatabase } from "@/util/mongodb";
import { authOptions } from "@/pages/api/auth/[...nextauth].js";

/**
 * The sign-in callbacks' part in email verification: the
 * needsEmailVerification flag the pages route by, its refresh from the
 * database, and what the browser's session leaves out. The annotation routes
 * check the database themselves (annotationGet, annotationSubmit and
 * annotationComplete tests).
 */
const { jwt, session: sessionCallback, signIn } = authOptions.callbacks;
const USER_ID = "6ac4cfd8d52b60835699bbc4";

function db(findOne) {
  const users = createMockCollection({ findOne: vi.fn(findOne) });
  connectToDatabase.mockResolvedValue({ db: createMockDb({ users }) });
  return users;
}

beforeEach(() => vi.clearAllMocks());

describe("jwt callback: needsEmailVerification", () => {
  const passwordUser = (extra) => ({ _id: new ObjectId(USER_ID), username: "newuser", role: "user", age: "20-24", ...extra });

  it("is true for a password contributor whose address is not confirmed", async () => {
    const token = await jwt({ token: {}, user: passwordUser({ emailVerifiedAt: null }), account: { provider: "credentials" } });
    expect(token.user.needsEmailVerification).toBe(true);
  });

  it("is false once confirmed, and for annotators and admins", async () => {
    for (const extra of [{ emailVerifiedAt: new Date() }, { role: "annotator", emailVerifiedAt: null }, { role: "admin" }]) {
      const token = await jwt({ token: {}, user: passwordUser(extra), account: { provider: "credentials" } });
      expect(token.user.needsEmailVerification).toBe(false);
    }
  });

  it("is false for a Google sign-in, new or returning: Google has verified the address", async () => {
    db(async () => null);
    const fresh = await jwt({ token: {}, user: { email: "g@example.com", name: "G" }, account: { provider: "google" } });
    expect(fresh.user.needsEmailVerification).toBe(false);

    db(async () => ({ _id: new ObjectId(USER_ID), username: "guser", email: "g@example.com" }));
    const back = await jwt({ token: {}, user: { email: "G@Example.com" }, account: { provider: "google" } });
    expect(back.user.needsEmailVerification).toBe(false);
  });

  it("looks a Google account up by its address lowercased", async () => {
    const users = db(async () => null);
    await jwt({ token: {}, user: { email: " G@Example.COM" }, account: { provider: "google" } });
    expect(users.findOne).toHaveBeenCalledWith({ email: "g@example.com" });
  });
});

describe("jwt callback: refreshing after the address is confirmed", () => {
  const stale = () => ({ user: { _id: USER_ID, username: "newuser", role: "user", needsEmailVerification: true } });

  it("reads the database and clears the flag when it says confirmed", async () => {
    const users = db(async () => ({ role: "user", emailVerifiedAt: new Date("2026-10-25") }));
    const token = await jwt({ token: stale(), trigger: "update", session: { emailVerified: true } });
    expect(users.findOne).toHaveBeenCalledWith({ _id: new ObjectId(USER_ID) }, { projection: { role: 1, emailVerifiedAt: 1 } });
    expect(token.user.needsEmailVerification).toBe(false);
  });

  it("keeps the flag when the browser says confirmed but the database does not", async () => {
    db(async () => ({ role: "user", emailVerifiedAt: null }));
    const token = await jwt({ token: stale(), trigger: "update", session: { emailVerified: true } });
    expect(token.user.needsEmailVerification).toBe(true);
  });

  it("keeps the flag when the database cannot be read", async () => {
    connectToDatabase.mockRejectedValue(new Error("down"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const token = await jwt({ token: stale(), trigger: "update", session: { emailVerified: true } });
    errorSpy.mockRestore();
    expect(token.user.needsEmailVerification).toBe(true);
  });
});

describe("session callback", () => {
  it("never sends the link's hash or timing to the browser, and keeps the flag", async () => {
    const out = await sessionCallback({
      session: {},
      token: {
        user: {
          _id: USER_ID, username: "newuser", needsEmailVerification: true, emailVerifiedAt: null,
          emailVerifyToken: "a".repeat(64), emailVerifyExpire: new Date(), emailVerifySentAt: new Date(), hashedPassword: "x",
        },
      },
    });
    for (const field of ["emailVerifyToken", "emailVerifyExpire", "emailVerifySentAt", "hashedPassword"]) {
      expect(out.user).not.toHaveProperty(field);
    }
    expect(out.user.needsEmailVerification).toBe(true);
  });
});

describe("signIn callback", () => {
  it("compares the Google address lowercased with the password accounts", async () => {
    const users = db(async () => ({ hashedPassword: "x" }));
    const result = await signIn({ user: { email: "Pw.User@Example.com" }, account: { provider: "google" } });
    expect(users.findOne).toHaveBeenCalledWith({ email: "pw.user@example.com" }, { projection: { hashedPassword: 1 } });
    expect(result).toBe("/login?error=UsePassword");
  });
});

describe("jwt callback: the username and account come from the database", () => {
  const OTHER_ID = "bbbbbbbbbbbbbbbbbbbbbbbb";

  it("a new Google sign-in cannot take over another account by claiming its username", async () => {
    // The victim's record is found by username, and nobody has this Google address
    db(async (filter) => (filter.username === "victim" && !filter.email ? { _id: new ObjectId(OTHER_ID), username: "victim", role: "admin" } : null));
    const signedIn = await jwt({ token: {}, user: { email: "new@example.com", name: "New" }, account: { provider: "google" } });
    const forged = await jwt({ token: signedIn, trigger: "update", session: { username: "victim" } });
    expect(forged.user._id).toBeUndefined();
    expect(forged.user.username).toBeUndefined();
    expect(forged.user.isNewGoogleUser).toBe(true);
    // Nor on the next request, when a token without an _id is looked up
    const next = await jwt({ token: forged });
    expect(next.user._id).toBeUndefined();
  });

  it("a signed-in person cannot rename themselves in their own session", async () => {
    db(async () => ({ _id: new ObjectId(USER_ID), username: "real_name" }));
    const token = await jwt({ token: { user: { _id: USER_ID, username: "real_name", email: "me@example.com" } }, trigger: "update", session: { username: "someone_else" } });
    expect(token.user.username).toBe("real_name");
    expect(token.user._id).toBe(USER_ID);
  });

  it("picks up the saved username and the account's id once a Google sign-in has chosen one", async () => {
    const users = db(async (filter) => (filter.email === "new@example.com" ? { _id: new ObjectId(USER_ID), username: "picked" } : null));
    const token = await jwt({ token: { user: { email: "New@Example.com", isNewGoogleUser: true } }, trigger: "update", session: { username: "picked" } });
    expect(users.findOne).toHaveBeenCalledWith({ email: "new@example.com" }, { projection: { username: 1 } });
    expect(token.user).toMatchObject({ _id: USER_ID, username: "picked", isNewGoogleUser: false });
  });

  it("still asks for a username when the database cannot be read", async () => {
    connectToDatabase.mockRejectedValue(new Error("down"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const token = await jwt({ token: { user: { email: "new@example.com", isNewGoogleUser: true } }, trigger: "update", session: { username: "picked" } });
    errorSpy.mockRestore();
    expect(token.user.isNewGoogleUser).toBe(true);
    expect(token.user.username).toBeUndefined();
  });
});

describe("Remember me for 30 days", () => {
  const secret = "a-test-secret-of-reasonable-length-1234567890";
  const HOUR = 60 * 60 * 1000;
  const user = { _id: new ObjectId(USER_ID), username: "newuser", role: "user", age: "20-24" };
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-01-05T08:00:00Z") }));
  afterEach(() => vi.useRealTimers());

  // As NextAuth does on every page load: read the cookie, then write it again for 30 days
  const encode = (token) => authOptions.jwt.encode({ token, secret, maxAge: 30 * 24 * 60 * 60 });
  const renew = async (cookie) => encode(await jwt({ token: await decode({ token: cookie, secret }) }));
  const logIn = async (account, rememberMe) => encode(await jwt({ token: {}, user: { ...user, rememberMe }, account }));

  it("unticked, ends a day after the login however often the cookie is renewed", async () => {
    let cookie = await logIn({ provider: "credentials" }, false);
    for (let i = 0; i < 23; i++) {
      vi.advanceTimersByTime(HOUR);
      cookie = await renew(cookie);
    }
    expect((await decode({ token: cookie, secret })).user.username).toBe("newuser");
    vi.advanceTimersByTime(HOUR + 60 * 1000);
    await expect(decode({ token: cookie, secret })).rejects.toThrow();
  });

  it("ticked, or with Google, lasts 30 days from the last visit", async () => {
    db(async () => user);
    for (const provider of ["credentials", "google"]) {
      const cookie = await logIn({ provider }, provider === "credentials");
      vi.advanceTimersByTime(20 * 24 * HOUR);
      const renewed = await renew(cookie);
      vi.advanceTimersByTime(20 * 24 * HOUR);
      expect((await decode({ token: renewed, secret })).user.username).toBe("newuser");
    }
  });

  it("is not kept with the person's details", async () => {
    const token = await jwt({ token: {}, user: { ...user, rememberMe: true }, account: { provider: "credentials" } });
    expect(token.user).not.toHaveProperty("rememberMe");
  });
});
