import { getServerSession } from "next-auth/next";
import { authOptions } from "./[...nextauth]";
import { connectToDatabase } from "@/util/mongodb";
import { signupProblem } from "@/util/validation";
import { newGoogleAccountFields } from "@/util/validators/newAccountRole";
import { normalizeEmail } from "@/util/validators/emailVerification.mjs";
import { requestBody } from "@/util/requestBody";

/**
 * POST /api/auth/choose-username — saves the username a Google sign-in picks, once. For a
 * first sign-in this is where the account is created, with its address already
 * confirmed by Google.
 */
export default function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ message: "Method not allowed" });
    }

    // Wrapped so the outer function stays sync — Next.js is happy with either,
    // but this keeps the method guard above from needing an await
    return (async () => {
        try {
            const session = await getServerSession(req, res, authOptions);

            if (!session || !session.user || !session.user.email) {
                return res.status(401).json({ message: "Unauthorized. Please log in first." });
            }

            const { username, consentAgreed, ageConfirmed } = requestBody(req);

            // Type check first: an object here would sail past the length check
            // (undefined > 50 is false), reach findOne as a Mongo operator, and
            // then get stored as the account's username.
            if (typeof username !== "string" || !username.trim()) {
                return res.status(400).json({ message: "Please choose a username." });
            }

            const problem = signupProblem({ username, consentAgreed, ageConfirmed });
            if (problem) return res.status(422).json({ message: problem });

            const { db } = await connectToDatabase();
            // Trimmed and lowercased, as register stores it
            const email = normalizeEmail(session.user.email);

            // Only for an account with no username yet. Sending the saved name again is
            // fine: the page does so when its first answer was lost.
            const account = await db.collection("users").findOne({ email }, { projection: { username: 1 } });
            if (account?.username === username) {
                return res.status(200).json({ message: "Username saved successfully" });
            }
            if (account?.username) {
                return res.status(409).json({ message: "This account already has a username. Log in again to continue." });
            }

            const existingUserWithUsername = await db.collection("users").findOne({ username });

            if (existingUserWithUsername) {
                return res.status(409).json({ message: "Username is already taken" });
            }

            // $set for what Google owns and may have changed since last login;
            // $setOnInsert for the fields that define a fresh account and must
            // never be reset by someone revisiting this page
            const updateDoc = {
                $set: {
                    email,
                    name: session.user.name || "",
                    image: session.user.image || "",
                    username,
                    consentAgreedAt: new Date(),
                    ageConfirmedAt: new Date(),
                    updatedAt: new Date(),
                },
                $setOnInsert: newGoogleAccountFields(),
            };

            await db.collection("users").updateOne(
                { email },
                updateDoc,
                { upsert: true }
            );

            return res.status(200).json({ message: "Username saved successfully" });
        } catch (error) {
            // Someone else saved the same name between the check and the write
            if (error?.code === 11000 && error.keyPattern?.username) {
                return res.status(409).json({ message: "Username is already taken" });
            }
            console.error("Error saving username:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    })();
}
