/**
 * Checks a new local install by using it: signs in with each sample account,
 * finishes a contributor's session, and opens an annotator's session and the
 * admin figures. It leaves that session in the database, so run it on a new
 * install only (`docker compose down -v` starts one over).
 *
 * Usage:  node scripts/check-install.mjs [http://localhost:3000]
 */
const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const password = process.env.SAMPLE_PASSWORD || "imprint-sample";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(ok, what, detail = "") {
  if (!ok) throw new Error(`${what}${detail ? `: ${detail}` : ""}`);
  console.log(`  ok  ${what}`);
}

/** One person's browser: keeps its cookies between requests. */
function browser() {
  const cookies = new Map();
  return async (path, { json, form } = {}) => {
    const sending = json !== undefined || form !== undefined;
    const res = await fetch(new URL(path, `${base}/`), {
      method: sending ? "POST" : "GET",
      redirect: "manual",
      headers: {
        cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(sending ? { "content-type": form ? "application/x-www-form-urlencoded" : "application/json" } : {}),
      },
      body: form ? new URLSearchParams(form) : json !== undefined ? JSON.stringify(json) : undefined,
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(";");
      cookies.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { /* a page or a photo */ }
    return { status: res.status, body, text };
  };
}

async function signIn(username) {
  const go = browser();
  const { body } = await go("/api/auth/csrf");
  await go("/api/auth/callback/credentials", { form: { username, password, csrfToken: body?.csrfToken ?? "", json: "true" } });
  const session = await go("/api/auth/session");
  check(session.body?.user?.username === username, `${username} signs in`);
  return go;
}

/** The three sample photos, each once (src/util/sampleData.mjs), and each one loads. */
async function checkPhotos(go, batch, who) {
  const photos = batch.body?.imgRecords ?? [];
  const different = new Set(photos.map((photo) => photo.url)).size;
  check(photos.length === 3 && different === 3, `${who} gets the three sample photos`, batch.body?.message ?? `got ${photos.length}`);
  for (const photo of photos) {
    const { status } = await go(photo.url);
    if (status !== 200) throw new Error(`the photo ${photo.url} answered ${status}`);
  }
  return photos;
}

async function main() {
  let health = null;
  for (let i = 0; i < 60 && health?.status !== 200; i++) {
    if (i > 0) await wait(1000);
    health = await browser()("/api/health").catch(() => null);
  }
  check(health?.status === 200, "the site and its database answer");

  for (const page of ["/", "/about", "/demo", "/login", "/register"]) {
    const { status } = await browser()(page);
    check(status === 200, `${page} opens`, `answered ${status}`);
  }

  const contributor = await signIn("contributor");
  const batch = await contributor("/api/annotationGet", { json: { annotationTotalCount: 5 } });
  const photos = await checkPhotos(contributor, batch, "a contributor");
  for (const [i, photo] of photos.entries()) {
    const sent = await contributor("/api/annotationSubmit", {
      json: {
        imageID: photo.imageID,
        currentAnnotationCount: i + 2,
        hasSidewalk: true,
        sceneScale: 2,
        sceneLevel: { sidewalkWidth: "two_people", overallAccessibility: 4, surfaceEvenness: 3, surfaceType: "concrete", surfaceCondition: 3, roadBarrier: false },
        selectedObjectsID: photo.annotationList.map((box, b) => ({ ...box, onSidewalk: true, obstructs: b === 0, severity: b === 0 ? 2 : null })),
        newObjects: [],
      },
    });
    if (sent.status !== 200) throw new Error(`photo ${i + 1} was refused: ${sent.body?.message}`);
  }
  const done = await contributor("/api/annotationComplete", { json: {} });
  check(done.body?.newTotal === photos.length, "their answers are saved and the session finishes", done.body?.message);
  const recent = await contributor("/api/recentSessions");
  check(recent.body?.sessions?.length === 1, "the session is on their dashboard");

  const annotator = await signIn("annotator");
  const labels = await annotator("/api/annotationGet", { json: { annotationTotalCount: 10 } });
  await checkPhotos(annotator, labels, "an annotator");

  const admin = await signIn("admin");
  const stats = await admin("/api/admin/stats");
  check(stats.body?.totalAnnotations >= photos.length, "the admin page counts the answers", `answered ${stats.status}`);

  console.log("\nThe install works.");
}

main().catch((err) => {
  console.error(`  FAILED  ${err.message}`);
  process.exitCode = 1;
});
