import { loginPathFor } from "@/util/loginReturn.mjs";

/** What the Stop and Pause dialogs say when the server did not answer. No em dashes and no semicolons (tested). */
export const SESSION_REQUEST_COPY = Object.freeze({
  stopFailed: "Your session could not be stopped. Check your connection and try again.",
  pauseFailed: "Your session could not be paused. Check your connection and try again.",
  loginEnded: "Your login ended. Taking you to log in.",
});

async function post(path, body) {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    return res.status;
  } catch {
    return 0;
  }
}

/** Null for a status that is fine, or the message to show. An ended login leads to the login page. */
function problemOf(status, failed) {
  if (status >= 200 && status < 300) return null;
  if (status === 401) {
    window.location.assign(loginPathFor("/contribute/annotate"));
    return SESSION_REQUEST_COPY.loginEnded;
  }
  return failed;
}

/** Stops the session in progress. Null when it is stopped, or the message to show. */
export async function stopSession() {
  const status = await post("/api/annotationAbandon");
  // 404: already stopped, in another tab or on another device
  return status === 404 ? null : problemOf(status, SESSION_REQUEST_COPY.stopFailed);
}

/** Saves the photo to resume at. Null when it is saved, or the message to show. */
export async function pauseSession(currentAnnotationCount) {
  const status = await post("/api/updateSessionCount", { currentAnnotationCount });
  return problemOf(status, SESSION_REQUEST_COPY.pauseFailed);
}
