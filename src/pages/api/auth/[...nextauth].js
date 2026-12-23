import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { connectToDatabase } from "@/util/mongodb";
import { normalizeEmail, needsEmailVerification } from "@/util/validators/emailVerification.mjs";
import { toSessionUser, withoutPrivateFields } from "@/util/sessionUser";

export const authOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        username: { label: "username", type: "text", placeholder: "username" },
        password: { label: "Password", type: "password" },
        rememberMe: { label: "Remember Me", type: "text" }
      },
      async authorize(credentials) {
        const { db } = await connectToDatabase();
        const { username, password } = credentials ?? {};

        // Both values land in a Mongo query / bcrypt call, so make sure they're
        // actually strings. A JSON login body could otherwise pass
        // {"username": {"$ne": null}} and have findOne match an arbitrary user.
        if (typeof username !== "string" || typeof password !== "string") {
          return null;
        }

        const user = await db.collection("users").findOne({ username });

        // Accounts created through Google have no password to compare against
        if (!user || typeof user.hashedPassword !== "string") {
          return null;
        }

        if (await bcrypt.compare(password, user.hashedPassword)) {
          return user;
        }
        return null;
      },
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_ID,
      clientSecret: process.env.GOOGLE_SECRET,
    }),
  ],
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
  },
  secret: process.env.NEXTAUTH_SECRET,
  callbacks: {
    /**
     * Runs when someone signs in.
     *
     * Signing up does not prove that you own the address, so a Google sign-in must not
     * take over a password account with the same one: someone could have made it under
     * your address. It sends them to the password form instead.
     */
    signIn: async ({ user, account }) => {
      if (account?.provider !== "google" || !user?.email) return true;

      try {
        const { db } = await connectToDatabase();
        const existing = await db
          .collection("users")
          .findOne({ email: normalizeEmail(user.email) }, { projection: { hashedPassword: 1 } });

        if (existing && typeof existing.hashedPassword === "string") {
          return "/login?error=UsePassword";
        }
      } catch (error) {
        // Fail closed: if we can't tell whether linking is safe, don't link
        console.error("Sign-in linking check failed", error);
        return false;
      }

      return true;
    },

    /**
     * Builds the token that becomes the sign-in cookie.
     *
     * Nothing reads the user record on each request, so a change made in the database
     * shows only once the token is rebuilt. The onboarding steps ask the browser to
     * refresh it, and pages that cannot use an old value read the database themselves.
     *
     * The token holds only SESSION_USER_FIELDS, so the cookie stays small.
     */
    jwt: async ({ token, user, account, trigger, session }) => {
      // Progress sent by the browser after an onboarding step. The profile and tutorial
      // flags only clear a reminder, so forging one gains nothing. The username and the
      // email check are read from the database.
      if (trigger === "update" && session) {
        // Never taken from the request, or a browser could claim someone else's
        // username. A new Google sign-in has no _id yet, so it is found by the address
        // Google verified.
        if (session.username && (token.user?._id || token.user?.email)) {
          try {
            const { db } = await connectToDatabase();
            const account = token.user._id
              ? { _id: new ObjectId(token.user._id) }
              : { email: normalizeEmail(token.user.email) };
            const dbUser = await db.collection("users").findOne(account, { projection: { username: 1 } });
            if (dbUser?.username) {
              token.user.username = dbUser.username;
              token.user.isNewGoogleUser = false;
              if (!token.user._id) token.user._id = dbUser._id.toString();
            }
          } catch (error) {
            console.error("Failed to refresh username", error);
          }
        }
        if (session.profileCompleted) {
          token.user.isProfileIncomplete = false;
        }
        if (session.tutorialCompleted) {
          token.user.hasCompletedTutorial = true;
        }
        // Read from the database, not the browser. The annotation routes check it
        // themselves too.
        if (session.emailVerified && token.user?._id) {
          try {
            const { db } = await connectToDatabase();
            const dbUser = await db
              .collection("users")
              .findOne({ _id: new ObjectId(token.user._id) }, { projection: { role: 1, emailVerifiedAt: 1 } });
            if (dbUser) {
              token.user.emailVerifiedAt = dbUser.emailVerifiedAt ?? null;
              token.user.needsEmailVerification = needsEmailVerification(dbUser);
            }
          } catch (error) {
            console.error("Failed to refresh email verification", error);
          }
        }
      }

      if (user) {
        token.user = user;
        // ObjectId doesn't survive JWT serialization; every downstream consumer
        // expects a string and wraps it back up with new ObjectId()
        if (token.user._id) {
          token.user._id = token.user._id.toString();
        }

        if (account && account.provider === "google") {
          try {
            const { db } = await connectToDatabase();
            // Google gives a profile, not our user record, so look that up. The signIn
            // callback has already ruled out a password account with this address.
            const dbUser = await db.collection("users").findOne({ email: normalizeEmail(user.email) });

            if (dbUser && dbUser.username) {
              token.user = {
                ...dbUser,
                _id: dbUser._id.toString()
              };
            } else {
              // Either brand new, or they bailed out of /choose-username last
              // time. Either way they still owe us a username.
              token.user.isNewGoogleUser = true;
            }
          } catch (error) {
            // Fail toward asking again — an extra onboarding prompt is a much
            // better outcome than a session with no username attached
            console.error("Error connecting to database during Google callback", error);
            token.user.isNewGoogleUser = true;
          }
        }

        // No username leads to /choose-username, and no age to /complete-profile.
        // Worked out from the record rather than stored, so they cannot get out of
        // step.
        token.user.isNewGoogleUser = !token.user.username;
        token.user.isProfileIncomplete = !token.user.age;
        // Email verification. Only page routing reads this: the annotation
        // routes check the database on every request. Google has verified the
        // address, and its accounts are created confirmed.
        token.user.needsEmailVerification =
          account?.provider === "google" ? false : needsEmailVerification(token.user);
      }

      // Older cookies, valid for up to 30 days, have no _id, and every endpoint needs
      // one. The email has to match too, so a username alone never gives anyone an
      // account.
      if (token.user && !token.user._id && token.user.username && token.user.email) {
        try {
          const { db } = await connectToDatabase();
          const dbUser = await db.collection("users").findOne({
            username: token.user.username,
            email: normalizeEmail(token.user.email),
          });
          if (dbUser) {
            token.user._id = dbUser._id.toString();
          }
        } catch (error) {
          console.error("Failed to self-heal token _id", error);
        }
      }

      // Only the fields the app reads, on every call. This is what keeps the
      // activity feed, the demographics and the password hash out of the
      // cookie, and what shrinks an older, larger cookie.
      if (token.user) {
        token.user = toSessionUser(token.user);
      }

      return token;
    },
    
    /**
     * What the browser gets to see. The token is already cut down to
     * SESSION_USER_FIELDS. The fields in NEVER_IN_SESSION are removed again, in case
     * one is ever added to it by mistake.
     */
    session: async ({ session, token }) => {
      if (token.user) {
        session.user = withoutPrivateFields(token.user);
      }
      return session;
    },
  },
};

/**
 * Wraps NextAuth so "Remember me for 30 days" can change the cookie's lifetime, which
 * it fixes in its options. So they are rebuilt on the request that carries the
 * password, which is the one that issues the cookie.
 */
export default async function auth(req, res) {
  const isCredentialsCallback =
    req.method === "POST" &&
    req.query?.nextauth?.includes("callback") &&
    req.query?.nextauth?.includes("credentials");

  let customOptions = { ...authOptions };

  if (isCredentialsCallback) {
    // Arrives as a string — signIn() serializes the checkbox through the form body
    const rememberMe = req.body?.rememberMe === "true";

    // Unchecked means a day; checked falls through to NextAuth's 30-day
    // default. Google sign-ins never reach here and always get the 30 days.
    if (!rememberMe) {
      customOptions.session = {
        ...customOptions.session,
        maxAge: 24 * 60 * 60,
      };
    }
  }

  return await NextAuth(req, res, customOptions);
}