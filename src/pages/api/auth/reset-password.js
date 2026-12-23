import { connectToDatabase } from "@/util/mongodb";
import bcrypt from "bcryptjs";
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from "@/util/validation";
import { hashToken } from "@/util/hashToken";
import { normalizeEmail } from "@/util/validators/emailVerification.mjs";
import { requestBody } from "@/util/requestBody";

/**
 * POST /api/auth/reset-password — sets the new password. The token is hashed and
 * compared with the stored hash, must not have expired, and works once. Every failure
 * gets the same message, so it gives nothing away.
 *
 * Existing sign-ins stay valid after a reset, since they are not recorded on the server.
 */
const handler = async (req, res) => {
    if (req.method !== "POST") {
        res.setHeader("Allow", ["POST"]);
        return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
    }

    const { token, newPassword, email: sentEmail } = requestBody(req);
    // Trimmed and lowercased, as register stores it
    const email = normalizeEmail(sentEmail);

    // email goes into a Mongo query and token into a hash, so both have to be
    // strings before we touch them
    if (
        typeof email !== "string" ||
        typeof token !== "string" ||
        typeof newPassword !== "string"
    ) {
        return res.status(422).json({ message: "Missing required fields." });
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
        return res.status(422).json({
            message: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
        });
    }

    try {
        const { db } = await connectToDatabase();

        // Only a password account can be reset (see forgot-password.js)
        const user = await db.collection("users").findOne({ email });
        if (!user || typeof user.hashedPassword !== "string") {
            return res.status(400).json({ message: "Invalid or expired reset token." });
        }

        // Hash the cleartext token from the request to compare with DB
        const hashedToken = hashToken(token);

        // Check mapping validity and expiration
        const isValidToken = user.resetPasswordToken === hashedToken;
        const isTokenNotExpired = user.resetPasswordExpire && new Date(user.resetPasswordExpire) > new Date();

        if (!isValidToken || !isTokenNotExpired) {
            return res.status(400).json({ message: "Invalid or expired reset token." });
        }

        // Hash the new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Unsetting the token is what makes it single-use — without this the
        // link in the email would keep working for the rest of the hour
        await db.collection("users").updateOne(
            { email },
            {
                $set: { hashedPassword },
                $unset: {
                    resetPasswordToken: "",
                    resetPasswordExpire: "",
                }
            }
        );

        return res.status(200).json({ message: "Password has been successfully reset!" });

    } catch (error) {
        console.error("Reset Password Error:", error);
        return res.status(500).json({ message: "Internal Server Error" });
    }
};

export default handler;
