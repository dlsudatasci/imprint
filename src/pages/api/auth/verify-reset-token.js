import { connectToDatabase } from "@/util/mongodb";
import { hashToken } from "@/util/hashToken";
import { normalizeEmail } from "@/util/validators/emailVerification.mjs";
import { requestBody } from "@/util/requestBody";

/**
 * POST /api/auth/verify-reset-token — says whether a reset link still works, so the page
 * can tell before someone types a new password. It changes nothing, and the reset itself
 * (/api/auth/reset-password) checks again.
 *
 * Always 200 with a valid flag. An error counts as invalid, since the way out is the
 * same: a new link.
 */
const handler = async (req, res) => {
    if (req.method !== "POST") {
        res.setHeader("Allow", ["POST"]);
        return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
    }

    const { token, email: sentEmail } = requestBody(req);
    // Trimmed and lowercased, as register stores it
    const email = normalizeEmail(sentEmail);

    if (typeof email !== "string" || typeof token !== "string") {
        return res.status(400).json({ valid: false });
    }

    try {
        const { db } = await connectToDatabase();
        const user = await db.collection("users").findOne({ email });

        // If no user or they have no active reset token
        if (!user || !user.resetPasswordToken || !user.resetPasswordExpire) {
            return res.status(200).json({ valid: false });
        }

        const hashedToken = hashToken(token);
        const isValidToken = user.resetPasswordToken === hashedToken;
        const isTokenNotExpired = new Date(user.resetPasswordExpire) > new Date();

        if (isValidToken && isTokenNotExpired) {
            return res.status(200).json({ valid: true });
        }

    } catch (error) {
        console.error("Token Verification Error:", error);
    }

    return res.status(200).json({ valid: false });
};

export default handler;
