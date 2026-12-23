import { useState } from "react";
import { isRateLimited, readJson, rateLimitMessage } from "@/features/auth/authResponse";

/**
 * The button that sends a new link to confirm an email address, on
 * /check-email and /verify-email. `offline` is the message for when the server
 * cannot be reached. Returns the state of the last try and the function that
 * sends one.
 */
export function useResendVerification(offline) {
  const [resend, setResend] = useState({ busy: false, message: "", ok: false });

  const sendNew = async () => {
    setResend({ busy: true, message: "", ok: false });
    try {
      const r = await fetch("/api/auth/resend-verification", { method: "POST" });
      const data = await readJson(r);
      // A 429 is the five-minute wait (the app's message) or the request limit
      const message = isRateLimited(r) ? rateLimitMessage(data) : data.message || offline;
      setResend({ busy: false, message, ok: r.ok });
    } catch {
      setResend({ busy: false, message: offline, ok: false });
    }
  };

  return { resend, sendNew };
}
