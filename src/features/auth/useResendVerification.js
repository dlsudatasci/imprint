import { useState } from "react";
import { isRateLimited, readJson, rateLimitMessage } from "@/features/auth/authResponse";

/**
 * Sends a new link to confirm an email address, and gives the state of the last
 * try. `offline` is the message for when the server cannot be reached.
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
