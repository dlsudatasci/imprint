import { connectToDatabase } from "@/util/mongodb";
import crypto from "crypto";
import { escapeHtml } from "@/util/escapeHtml.mjs";
import { hashToken } from "@/util/hashToken";
import { createMailTransport, linkMailHtml, mailFrom, siteOrigin } from "@/util/mailer";
import { normalizeEmail } from "@/util/validators/emailVerification.mjs";

/**
 * POST /api/auth/forgot-password — the first step of resetting a password.
 *
 * Creates a random token, emails it, and stores only a hashed copy that expires
 * after an hour. Storing the hash matters for the same reason it does for
 * passwords: anyone able to read the user records still can't use what they
 * find there to take over an account.
 *
 * The response is the same whether or not the address is registered, so this
 * can't be used to discover who has an account.
 *
 * Only applies to password accounts. Someone who signed up with Google has no
 * password to reset and is sent nothing.
 */
const handler = async (req, res) => {
    if (req.method !== "POST") {
        res.setHeader("Allow", ["POST"]);
        return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
    }

    // Trimmed and lowercased, as register stores it
    const email = normalizeEmail(req.body.email);

    // Guard the type before touching string methods — a JSON body can send an
    // object here, which would both crash .includes() and smuggle a Mongo
    // operator into the findOne below.
    if (typeof email !== "string" || !email.includes("@")) {
        return res.status(422).json({ message: "Invalid email address." });
    }

    try {
        const { db } = await connectToDatabase();

        const user = await db.collection("users").findOne({ email });
        // A Google account has no password. Giving it one would block Google
        // sign-in for that address (see signIn in [...nextauth].js).
        if (!user || typeof user.hashedPassword !== "string") {
            // Same 200 and same wording as the success path — anything else
            // turns this endpoint into an account-existence oracle
            return res.status(200).json({ message: "If that email exists, a reset link has been sent." });
        }

        // randomBytes, not Math.random: this value is the only thing standing
        // between a stranger and the account
        const token = crypto.randomBytes(32).toString("hex");

        // Only the hash is stored. Plain SHA-256 is fine here where it wouldn't
        // be for a password — 32 random bytes aren't guessable, so there's
        // nothing for a slow hash to protect against.
        const hashedToken = hashToken(token);

        const tokenExpiration = new Date();
        tokenExpiration.setHours(tokenExpiration.getHours() + 1);

        // Save token and expiration to user document
        await db.collection("users").updateOne(
            { email },
            {
                $set: {
                    resetPasswordToken: hashedToken,
                    resetPasswordExpire: tokenExpiration,
                }
            }
        );

        const resetUrl = `${siteOrigin()}/reset-password?token=${token}&email=${encodeURIComponent(email)}`;

        const mailOptions = {
            from: mailFrom(),
            to: email,
            subject: "Password Reset Request - Imprint",
            html: linkMailHtml({
                heading: "Password Reset Request",
                greeting: `Hello ${escapeHtml(user.username)},`,
                body: "We received a request to reset the password for your Imprint account. If you made this request, click the button below to reset your password. This link is only valid for 1 hour.",
                button: "Reset Password",
                url: resetUrl,
                ignore: "If you didn't request a password reset, you can safely ignore this email. Your password will not change.",
                fallback: "If the button doesn't work, copy and paste this link into your browser:",
            }),
        };

        // Send the email
        await createMailTransport().sendMail(mailOptions);

        return res.status(200).json({ message: "If that email exists, a reset link has been sent." });

    } catch (error) {
        console.error("Forgot Password Error:", error);
        return res.status(500).json({ message: "Internal Server Error" });
    }
};

export default handler;
