import { readSessionData, readCurrentCount, writeSession, writeTutorialFlag, clearSession } from "@/util/sessionCache";
import { askActiveSession } from "@/util/activeSession";
import { cachedSessionCheck } from "@/util/validators/sessionSync";

/**
 * Brings the browser's saved session into step with the server's, since it may have
 * been finished on another device. The dashboard and the navbar show the saved copy at
 * once and then call this.
 *
 * Resolves to { active: false }, { active: true, current, total }, or null when the
 * server could not be asked, and then nothing changes.
 */
export async function syncCachedSession() {
  const hadCopy = readSessionData() !== null;
  let server = null;
  try {
    const { ok, data } = await askActiveSession();
    server = ok ? data : null;
  } catch {
    server = null;
  }
  if (!server) return null;
  // Finished or stopped on this page while the server was answering
  if (hadCopy && readSessionData() === null) return { active: false };

  const decision = cachedSessionCheck(readSessionData(), server);
  if (decision === "clear") {
    clearSession();
    return { active: false };
  }
  if (decision === "replace") {
    const current = server.currentCount || 1;
    writeSession({ total: server.imgRecords.length, current, data: server, reached: server.reachedCount });
    writeTutorialFlag(false);
    return { active: true, current, total: server.imgRecords.length };
  }
  return { active: true, current: readCurrentCount(), total: server.imgRecords.length };
}
