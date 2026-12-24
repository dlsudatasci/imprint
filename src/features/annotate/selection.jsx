import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { writeSession, writeTutorialFlag, clearSession } from "@/util/sessionCache";
import { CONTRIBUTOR_OPTIONS, sessionOptionsFor } from "./sessionOptions";
import SessionSizeOptions, { SESSION_PICKER_COPY as COPY } from "./SessionSizeOptions";
import { EMAIL_NOT_VERIFIED_CODE } from "@/util/validators/emailVerification.mjs";
import { prefetchImages } from "./imagePrefetch";
import { askActiveSession } from "@/util/activeSession";
import { loginPathFor } from "@/util/loginReturn.mjs";

import { Button, Card, Container } from "@/ui";

// The sizes on offer come from /api/annotationGet (sessionSizes), which knows
// whether this person is an annotator (10, 25, 50) or a contributor (5, 10, 20,
// 40) and rejects any count not on their list.

/** The browser refused to keep the photos: its storage is full or turned off */
export const STORAGE_FAILED = "Your browser could not keep this session's photos. Its storage is full or turned off. Free some space or try another browser, then start again.";

/**
 * The first screen of a new session: how many images to take, so there is an end in
 * sight.
 *
 * `sessionSizes` are the sizes this person may choose, asked for here when the page does
 * not know them. `onStarted` gets the batch, so the first image shows without a reload. Without it the
 * page reloads and reads the batch from the session cache. A contributor whose email is
 * not confirmed is sent to /check-email.
 */
export default function AnnotationSessionSelection({ onStarted, sessionSizes = null } = {}) {
  const router = useRouter();
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [poolExhausted, setPoolExhausted] = useState(false);
  const [options, setOptions] = useState(CONTRIBUTOR_OPTIONS);

  useEffect(() => {
    const offer = (sizes) => {
      if (!Array.isArray(sizes)) return;
      const annotator = sizes.join() !== CONTRIBUTOR_OPTIONS.map((o) => o.count).join();
      setOptions(sessionOptionsFor(sizes, { annotator }));
      setSelected((prev) => (sizes.includes(prev) ? prev : null));
    };
    if (sessionSizes) {
      offer(sessionSizes);
      return undefined;
    }
    let cancelled = false;
    askActiveSession()
      .then(({ ok, status, data }) => {
        if (cancelled) return;
        if (ok) offer(data?.sessionSizes);
        else if (status === 403 && data?.code === EMAIL_NOT_VERIFIED_CODE) router.replace("/check-email");
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [sessionSizes]);

  const startSession = async () => {
    if (!selected) return;
    setLoading(true);

    const requestBody = {
      annotationTotalCount: selected,
    };

    try {
      const annotationResponse = await fetch("/api/annotationGet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const annotationJson = await annotationResponse.json();

      if (annotationResponse.status === 403 && annotationJson?.code === EMAIL_NOT_VERIFIED_CODE) {
        router.replace("/check-email");
        return;
      }

      if (annotationResponse.status === 401) {
        // A full page load: the login page would send back anyone this page still counts
        // as signed in
        window.location.assign(loginPathFor("/contribute/annotate"));
        return;
      }

      if (!annotationResponse.ok) {
        console.error("Failed to start session:", annotationJson);
        alert(annotationJson.message || "Failed to start session. Please try again.");
        setLoading(false);
        return;
      }

      if (annotationJson.poolExhausted) {
        setPoolExhausted(true);
        setLoading(false);
        return;
      }

      // The session's length is the images actually served, which can be fewer
      // than chosen when the pool runs short, as a resume already counts it.
      // Recording the size chosen made the last position point past the end.
      try {
        writeSession({ total: annotationJson.imgRecords.length, current: 1, data: annotationJson });
      } catch (err) {
        // The session is started on the server, so starting again gives it back
        console.error("Failed to keep the session in this browser:", err);
        clearSession();
        alert(STORAGE_FAILED);
        setLoading(false);
        return;
      }
      // A real session, over the tutorial's practice photos if they were there
      writeTutorialFlag(false);

      if (onStarted) {
        // No reload, so the first photo can start downloading while the form
        // renders. isNavigatingImages is not set: nothing reads it on this
        // path, and left behind it would skip the next cold-visit check.
        prefetchImages([annotationJson.imgRecords[0]?.url], { priority: "high" });
        onStarted(annotationJson);
        return;
      }

      window.sessionStorage.setItem("isNavigatingImages", "true");
      router.reload();
    } catch (err) {
      console.error("Session start error:", err);
      alert("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  return (
    <Container as="section">
      <section className="pb-12 mt-12">
        <Card padding="none" className="px-8 sm:px-12 py-10 my-5 mb-32 relative overflow-hidden">

          <div className="relative z-10 text-center">
            {poolExhausted ? (
              <>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                  All images annotated
                </h2>
                <p className="mt-3 text-muted font-medium leading-relaxed mx-auto max-w-lg">
                  You have annotated every available image. Thank you for your
                  incredible contributions! We will notify you when more images
                  become available.
                </p>
                <div className="mt-10">
                  <Link href="/contribute" tabIndex={-1} className="inline-flex">
                    <Button>Return to Dashboard</Button>
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                  {COPY.title}
                </h2>
                <p className="mt-3 text-muted font-medium leading-relaxed mx-auto">
                  {COPY.lead}
                </p>

                <hr className="my-6 border-line-card" />

                <SessionSizeOptions options={options} selected={selected} onSelect={setSelected} disabled={loading} />

                {/* Action Buttons */}
                {/* Start Session above Cancel on a phone, Cancel first from 640 px */}
                <div className="flex flex-col-reverse sm:flex-row justify-center gap-4 mt-10">
                  {/* tabIndex -1: Tab stops on the Button, not the link and the Button */}
                  <Link
                    href={loading ? "" : "/contribute"}
                    tabIndex={-1}
                    className={`flex-1 sm:flex-none flex ${loading ? "opacity-50 pointer-events-none" : ""}`}
                  >
                    <Button variant="neutral" fullWidth>{COPY.cancel}</Button>
                  </Link>
                  <Button
                    className="flex-1 sm:flex-none"
                    onClick={startSession}
                    disabled={!selected || loading}
                  >
                    {loading ? COPY.starting : COPY.start}
                  </Button>
                </div>
              </>
            )}
          </div>
        </Card>
      </section>
    </Container>
  );
}
