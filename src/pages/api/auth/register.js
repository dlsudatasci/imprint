import bcrypt from "bcryptjs";
import { connectToDatabase } from "@/util/mongodb";
import {
  signupProblem,
  EMAIL_PATTERN,
  MAX_EMAIL_LENGTH,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
} from "@/util/validation";
import { newAccountFields } from "@/util/validators/newAccountRole";
import { normalizeEmail, verificationExpiry } from "@/util/validators/emailVerification.mjs";
import { createVerificationToken, sendVerificationEmail } from "@/util/verificationEmail";
import { requestBody } from "@/util/requestBody";

/**
 * POST /api/auth/register — creates a password account and emails a link to confirm the
 * address, which works for 24 hours. A contributor cannot annotate until then. If the
 * mail cannot be sent the account is still created, with emailSent false.
 *
 * The address is stored in lower case, so the unique index allows one account per
 * address. A Google sign-in never attaches itself to an account made here, confirmed or
 * not.
 */
const handler = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }

  try {
    const { db } = await connectToDatabase();
    const {
      username,
      password,
      consentAgreed,
      ageConfirmed,
      email: sentEmail,
    } = requestBody(req);
    // Trimmed and lowercased before it is checked, compared or stored
    const email = normalizeEmail(sentEmail);

    // --- SECURITY VALIDATION ---
    // Everything here is untrusted and two of the three end up in a Mongo
    // query, so confirm they're strings before doing anything else with them.
    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      typeof email !== "string"
    ) {
      return res.status(422).json({ message: "Missing required fields." });
    }

    if (!EMAIL_PATTERN.test(email) || email.length > MAX_EMAIL_LENGTH) {
      return res.status(422).json({ message: "Invalid email address." });
    }

    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      return res.status(422).json({
        message: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      });
    }

    const problem = signupProblem({ username, consentAgreed, ageConfirmed });
    if (problem) return res.status(422).json({ message: problem });

    // ---------------------------

    // Checked one by one, so the form can point at the right field. This does say
    // whether an account exists, as any sign-up does.
    //
    // Two sign-ups at once can both pass. The unique indexes refuse the second, which
    // gets the same 409 below.
    const existingEmail = await db.collection("users").findOne({ email });
    if (existingEmail) {
      return res.status(409).json({ message: "This email is already registered." });
    }

    const existingUser = await db.collection("users").findOne({ username });
    if (existingUser) {
      return res.status(409).json({ message: "This username is taken." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const { token, hashedToken } = createVerificationToken();

    // Initial User Data
    const dateRegistered = new Date();
    const activities = [
      {
        activity: "Registered to Imprint",
        date: dateRegistered,
        tag: "register",
      },
    ];

    await db.collection("users").insertOne({
      username,
      hashedPassword,
      email,
      activities,
      totalAnnotations: 0,
      hasCompletedTutorial: false,
      // role "user" (contributor), or with SIGNUP_ROLE=annotator on the
      // server, role "annotator" and the annotator fields. A contributor also
      // gets isPilot true while SIGNUP_PILOT=true (see newAccountRole)
      ...newAccountFields(),
      consentAgreedAt: dateRegistered,
      ageConfirmedAt: dateRegistered,
      // Email verification: only the token's hash is stored
      emailVerifiedAt: null,
      emailVerifyToken: hashedToken,
      emailVerifyExpire: verificationExpiry(dateRegistered),
      emailVerifySentAt: dateRegistered,
      createdAt: dateRegistered,
      updatedAt: dateRegistered,
    });

    // A failed send keeps the account. The send time is cleared so the person
    // can ask for a new link straight away instead of waiting five minutes.
    let emailSent = true;
    try {
      await sendVerificationEmail({ to: email, username, token });
    } catch (mailError) {
      emailSent = false;
      console.error("Verification email failed:", mailError);
      try {
        await db.collection("users").updateOne({ email }, { $set: { emailVerifySentAt: null } });
      } catch (resetError) {
        console.error("Could not clear emailVerifySentAt:", resetError);
      }
    }

    return res.status(201).json({ message: "User created successfully", emailSent });

  } catch (error) {
    if (error?.code === 11000) {
      const message = error.keyPattern?.username ? "This username is taken." : "This email is already registered.";
      return res.status(409).json({ message });
    }
    console.error("Registration Error:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export default handler;