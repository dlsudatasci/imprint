import { getServerSession } from "next-auth/next";
import { authOptions } from "./[...nextauth]";
import { connectToDatabase } from "@/util/mongodb";
import { validateDemographics, validateOccupation, validateCities } from "@/util/validators/completeProfile";
import { newGoogleAccountFields } from "@/util/validators/newAccountRole";
import { normalizeEmail } from "@/util/validators/emailVerification.mjs";
import { requestBody } from "@/util/requestBody";

/** The activity-feed line written when a profile is completed. */
const PROFILE_ACTIVITY = "Completed your profile";

/**
 * POST /api/auth/complete-profile — saves a contributor's demographic answers, which
 * unlocks annotating.
 *
 * They are research data: the study is about how different people judge the same
 * sidewalk. The cities also decide which photos the person is given first.
 */
export default function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ message: "Method not allowed" });
    }

    return (async () => {
        try {
            const session = await getServerSession(req, res, authOptions);

            if (!session || !session.user || !session.user.email) {
                return res.status(401).json({ message: "Unauthorized. Please log in first." });
            }

            const {
                frequentlyWalkedCities,
                age,
                gender,
                disability,
                commuteFrequency,
                educationalAttainment,
                occupation,
                walkingFrequency,
                accessibilityFamiliarity,
                priorAnnotationExperience,
                temporaryMobility,
            } = requestBody(req);

            const demoResult = validateDemographics({
                age, gender, disability, commuteFrequency,
                educationalAttainment, walkingFrequency,
                accessibilityFamiliarity, priorAnnotationExperience,
                temporaryMobility,
            });
            if (!demoResult.valid) {
                return res.status(400).json({ message: demoResult.message });
            }

            const occResult = validateOccupation(occupation);
            if (!occResult.valid) {
                return res.status(400).json({ message: occResult.message });
            }

            const cityResult = validateCities(frequentlyWalkedCities);
            if (!cityResult.valid) {
                return res.status(422).json({ message: cityResult.message });
            }

            const cities = Array.isArray(frequentlyWalkedCities) ? frequentlyWalkedCities : [];

            const { db } = await connectToDatabase();
            // Trimmed and lowercased, as register stores it
            const email = normalizeEmail(session.user.email);

            // An upsert, since a Google user may complete the profile before choosing a
            // username, and has no row yet. A password account always has one.
            const updateDoc = {
                $set: {
                    email,
                    name: session.user.name || "",
                    image: session.user.image || "",
                    frequentlyWalkedCities: cities,
                    age,
                    gender,
                    disability,
                    commuteFrequency,
                    educationalAttainment,
                    occupation: occupation.trim(),
                    walkingFrequency,
                    accessibilityFamiliarity,
                    priorAnnotationExperience,
                    temporaryMobility,
                    updatedAt: new Date(),
                },
                $setOnInsert: newGoogleAccountFields(),
            };

            await db.collection("users").updateOne(
                { email },
                updateDoc,
                { upsert: true }
            );

            // The activity feed's entry. A second write, since one update cannot both
            // create `activities` and add to it. Capped at the newest 100, like every
            // entry (userActivity.js).
            await db.collection("users").updateOne(
                { email },
                {
                    $push: {
                        activities: {
                            $each: [{ activity: PROFILE_ACTIVITY, date: new Date(), tag: "profile" }],
                            $slice: -100,
                        },
                    },
                }
            );

            return res.status(200).json({ message: "Profile successfully completed" });
        } catch (error) {
            console.error("Error completing profile:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    })();
}
