/* eslint-disable @next/next/no-img-element */
import React, { useCallback, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/router";
import { useSession } from "next-auth/react";

import { H1, H3, Button, Card, Badge, Container } from "@/ui";
import { getCrossedMilestone } from "@/util/milestones";
import { clearSession } from "@/util/sessionCache";
import { loginPathFor } from "@/util/loginReturn.mjs";
import NasaTlx from "@/features/contribute/NasaTlx";

// Only this screen needs it, so photos load without it. If it can't be loaded,
// the screen still finishes the session.
const DoneConfetti = dynamic(() => import("./DoneConfetti").catch(() => () => null), { ssr: false });

/** The screen's words while the session is being saved, and when it could not be. No em dashes and no semicolons (tested). */
export const DONE_COPY = Object.freeze({
  saving: "Saving your session...",
  notSaved: "Your session is not finished yet",
  failed: "Your answers are kept, but the session could not be finished. Check your connection and try again.",
  unsent: "Some photos in this session have not been sent yet. Your other answers are kept.",
  retry: "Try again",
  goOn: "Continue Session",
  dashboard: "Return to Dashboard",
});

/**
 * The screen after the last image. It is also where the work is committed: rendering
 * it calls /api/annotationComplete, which saves the pending annotations.
 */
export default function AnnotationDone({ data, total }) {
  const { data: session, status } = useSession();
  const loading = status === "loading";
  // "saving", "saved", "failed", or "unsent" when a photo was never sent
  const [saveState, setSaveState] = React.useState("saving");
  const [crossedMilestone, setCrossedMilestone] = React.useState(null);
  const [showNasaTlx, setShowNasaTlx] = React.useState(false);
  const [nasaTlxInfo, setNasaTlxInfo] = React.useState(null);
  const initialized = useRef(false);
  const router = useRouter();

  // This request is what saves the session, so nothing says it is done before then. It
  // can be sent again: the server counts a session once.
  const completeSession = useCallback(async () => {
    setSaveState("saving");
    try {
      const res = await fetch("/api/annotationComplete", { method: "POST" });
      const payload = await res.json();
      if (res.status === 401) {
        window.location.assign(loginPathFor("/contribute/annotate"));
        return;
      }
      if (!res.ok) {
        setSaveState(payload?.code === "SESSION_NOT_FINISHED" ? "unsent" : "failed");
        return;
      }

      // The server returns the before and after totals so we can tell whether
      // this batch crossed a milestone — the client can't work that out alone,
      // since the running total lives in the database
      if (payload.previousTotal !== undefined && payload.newTotal !== undefined) {
        const milestone = getCrossedMilestone(payload.previousTotal, payload.newTotal);
        if (milestone) setCrossedMilestone(milestone);
      }

      if (payload.shouldShowNasaTlx) {
        setNasaTlxInfo({
          sessionNumber: payload.sessionNumber,
          sessionId: payload.sessionId,
        });
        setTimeout(() => setShowNasaTlx(true), 2000);
      }
      // Again: a check of the session that began before this save can put the copy back
      clearSession();
      setSaveState("saved");
    } catch (err) {
      console.error("Failed to finalise session:", err);
      setSaveState("failed");
    }
  }, []);

  useEffect(() => {
    // Run once: StrictMode runs effects twice in development. A ref, so it causes no
    // render.
    if (initialized.current) return;
    initialized.current = true;

    // The batch is finished — drop the local mirror so the next visit starts
    // at the session-size picker rather than replaying this one
    clearSession();
    completeSession();
  }, [completeSession]);

  // No `typeof window` branch here: rendering different trees on the server and
  // on the client is precisely what breaks hydration. `loading` is true on both
  // for the first render, so gating on it alone is consistent.
  if (loading) return null;

  const annotationData = data;

  if (saveState !== "saved") {
    const saving = saveState === "saving";
    return (
      <Container as="section" className="flex flex-col items-center justify-center min-h-[70vh] py-12 text-center">
        <H1 className="mb-4">{saving ? DONE_COPY.saving : DONE_COPY.notSaved}</H1>
        {!saving && (
          <>
            <p role="alert" className="mb-8 max-w-xl text-lg text-body">
              {saveState === "unsent" ? DONE_COPY.unsent : DONE_COPY.failed}
            </p>
            <div className="flex flex-col items-center gap-4 w-full max-w-sm">
              {saveState === "unsent" ? (
                // The saved copy is gone, so the page asks the server for the session
                <Button fullWidth onClick={() => window.location.reload()}>{DONE_COPY.goOn}</Button>
              ) : (
                <Button fullWidth onClick={completeSession}>{DONE_COPY.retry}</Button>
              )}
              <Link href="/contribute" tabIndex={-1} className="w-full flex">
                <Button variant="neutral" fullWidth>{DONE_COPY.dashboard}</Button>
              </Link>
            </div>
          </>
        )}
      </Container>
    );
  }

  return (
    <>
      <NasaTlx
        open={showNasaTlx}
        sessionNumber={nasaTlxInfo?.sessionNumber}
        sessionId={nasaTlxInfo?.sessionId}
        onComplete={() => setShowNasaTlx(false)}
      />
      <DoneConfetti pieces={crossedMilestone ? 1200 : 500} />
      <Container as="section" className="flex flex-col items-center justify-center min-h-[70vh] py-12">

        {/* Main Hero Section */}
        <div className="text-center mb-10 max-w-2xl">
          <H1 className="mb-4">
            Incredible work{session?.user?.username ? `, ${session.user.username}` : ""}!
          </H1>
          <p className="text-xl text-body mb-2">
            You successfully completed a batch of <strong className="text-primary">{total} annotation{total === 1 ? '' : 's'}</strong>.
          </p>
          <p className="text-base text-muted">
            Every image you map brings us one step closer to truly accessible cities for everyone.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col items-center gap-4 w-full max-w-sm mb-16">
          {/* Links wrapping a Button take tabIndex -1, so Tab stops once, on the Button */}
          {session?.user?.isProfileIncomplete ? (
            <Link href="/complete-profile" tabIndex={-1} className="w-full flex">
              <Button fullWidth>Complete Profile to Continue</Button>
            </Link>
          ) : (
            <Button fullWidth onClick={() => router.reload(window.location.pathname)}>
              Start Another Session
            </Button>
          )}
          <Link href="/contribute" tabIndex={-1} className="w-full flex">
            <Button variant="neutral" fullWidth>{DONE_COPY.dashboard}</Button>
          </Link>

          {crossedMilestone && (
            <div className="mt-8 w-full">
              <div className="border-2 border-primary rounded-card px-6 py-5 text-center bg-surface">
                <p className="text-xs font-semibold text-primary mb-2">
                  New milestone
                </p>
                <p className="text-body font-medium">
                  Your annotations now cover the length of{' '}
                  <span className="text-ink font-bold">{crossedMilestone.place}</span>.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Image Gallery */}
        <Card padding="lg" className="w-full max-w-5xl">
          <div className="flex items-center justify-between mb-6 border-b border-line-card pb-4">
            <H3 className="m-0">Annotated Images</H3>
            <Badge tone="info">{data?.imgRecords?.length || 0} Total</Badge>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {annotationData?.imgRecords?.map((image, index) => (
              <div
                key={image._id}
                className="relative aspect-square overflow-hidden rounded-control border border-line"
              >
                <img
                  src={image.url}
                  alt={`Annotated image ${index + 1}`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>
        </Card>
      </Container>
    </>
  );
}

