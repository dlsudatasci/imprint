let asking = null;

/**
 * Asks the server for the session in progress, without starting one. The navbar and the
 * page both need it as they load, so calls made at the same time share one request.
 *
 * Gives { ok, status, data }, with `data` null when the answer is not JSON. It rejects
 * when there is no connection. Nothing may change `data`, since others hold it too.
 */
export function askActiveSession() {
  asking ??= fetch("/api/annotationGet", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  })
    .then(async (res) => ({ ok: res.ok, status: res.status, data: await res.json().catch(() => null) }))
    .finally(() => { asking = null; });
  return asking;
}
