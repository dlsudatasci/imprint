
import React from "react";
import { useSession } from "next-auth/react"; // Add this import
import Router from "next/router";

import { useAnnotateLayout } from "@/hooks/useAnnotateLayout";
import { useIsPhone } from "@/hooks/useIsPhone";
import { useTour } from "@/features/tutorial/useTour";
import TourHint from "@/features/tutorial/TourHint";
import { PRACTICE_COPY } from "@/features/tutorial/practiceCopy";

import Page from "@/ui/page";
import AnnotationSessionSelection from "@/features/annotate/selection";
import AnnotateForm from "@/features/annotate/form";
import AnnotationDone from "@/features/annotate/done";
import ContentSkeleton from "@/features/layout/contentSkeleton";
import {
  readTotalCount,
  readCurrentCount,
  readSessionData,
  readTutorialFlag,
  writeSession,
  writeTutorialFlag,
  clearSession,
  reachedFor,
  readReachedCount,
  writeReachedCount,
} from "@/util/sessionCache";
import { cachedSessionCheck } from "@/util/validators/sessionSync";

// How long the one-time line saying where the tour is stays up, as the
// practice's reminder on tutorial photo 2 did
export const TOUR_REMINDER_MS = 8000;
// How long the line waits before it shows: a phone that reopens a photo in
// full screen says so a moment after the page is drawn, and the line waits
// for full screen to be left
export const TOUR_REMINDER_SETTLE_MS = 300;

/**
 * The annotation flow. The screen follows from the session's counters:
 *
 *   no session          → choose a batch size
 *   current <= total    → annotate the current image
 *   current > total     → finished; finalise and celebrate
 *
 * The page reloads between images, so the session is kept in the local cache. On
 * a cold visit the cached copy is checked against the server's, in case the
 * session changed elsewhere.
 *
 * Contributors can open the tour on any photo (useTour). Annotators' sessions
 * have no tour.
 */
export default function AnnotatePage() {
  const { data: session, status } = useSession(); // Add this line
  const loading = status === "loading";

  const [state, setState] = React.useState({
    annotationTotalCount: null,
    annotationCurrentCount: null,
    annotationSetData: null,
    // The furthest image reached, for the progress strip
    annotationReachedCount: null,
  });

  // True until we know whether a session exists. Without it, someone resuming on
  // a new device would briefly see the batch-size picker.
  const [restoring, setRestoring] = React.useState(true);
  // The saved copy is checked once per page load: the effect below runs again
  // as the session settles, by when the moving-between-images flag is gone
  const sessionCheckedRef = React.useRef(false);

  // The tour on a contributor's photos. An annotator's has none, nor a cached
  // batch whose role is not known yet.
  const contributor = state.annotationSetData?.isAnnotator === false;
  const layout = useAnnotateLayout();
  const phone = useIsPhone();
  const [coarsePointer, setCoarsePointer] = React.useState(false);
  React.useEffect(() => {
    setCoarsePointer(Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
  }, []);
  // The full-screen photo on a phone: no tour and no line until it is left
  const [fullScreen, setFullScreen] = React.useState(false);
  const tour = useTour({
    layout,
    coarsePointer,
    phone,
    tablet: coarsePointer && phone === false,
    fullScreen,
    skipMissing: true,
  });
  const { showTour: openTour, stats: tourStats, resetStats: resetTourStats } = tour;
  // Counted per photo. Moving between photos reloads the page, so this only
  // matters when the picker shows photo 1 in place.
  React.useEffect(() => {
    resetTourStats();
  }, [state.annotationCurrentCount, resetTourStats]);

  // The one-time line saying where the tour is: once per account, on the
  // first photo shown while the batch says showTourHint. The cached batch is
  // told too, so the next photo, which reads it, does not show it again.
  const [tourHintOn, setTourHintOn] = React.useState(false);
  const tourHintDoneRef = React.useRef(false);
  const tourHintTimerRef = React.useRef(null);
  React.useEffect(() => () => clearTimeout(tourHintTimerRef.current), []);
  const onForm = state.annotationCurrentCount !== null
    && state.annotationTotalCount !== null
    && state.annotationCurrentCount <= state.annotationTotalCount;
  const wantsTourHint = contributor && onForm && state.annotationSetData?.showTourHint === true;
  React.useEffect(() => {
    if (!wantsTourHint || fullScreen || tourHintDoneRef.current) return undefined;
    const settle = setTimeout(() => {
      tourHintDoneRef.current = true;
      const cached = readSessionData();
      if (cached) writeSession({ data: { ...cached, showTourHint: false } });
      fetch("/api/user/tourHintSeen", { method: "POST" }).catch((err) => console.error("Failed to save tourHintSeen:", err));
      setTourHintOn(true);
      tourHintTimerRef.current = setTimeout(() => setTourHintOn(false), TOUR_REMINDER_MS);
    }, TOUR_REMINDER_SETTLE_MS);
    return () => clearTimeout(settle);
  }, [wantsTourHint, fullScreen]);
  // The laptop's message pill sits where the line does: a message hides it
  const onDesktopMessage = React.useCallback((shown) => {
    if (shown) setTourHintOn(false);
  }, []);
  const showTour = React.useCallback(() => {
    setTourHintOn(false);
    openTour();
  }, [openTour]);

  React.useEffect(() => {
    if (status === "loading") return;

    const localTotal = readTotalCount();
    const localCurrent = readCurrentCount();
    const localData = readSessionData();

    // The tutorial's practice photos are kept in the same place, but they are
    // not a session here: the server is asked instead
    const hasLocalSession = localTotal !== null && localCurrent !== null && localData && !readTutorialFlag();

    if (hasLocalSession) {
      setRestoring(false);

      // Set by the annotation tool just before it reloads the page, so we can
      // tell a deliberate move to the next image from a cold visit
      const isNavigating = sessionStorage.getItem("isNavigatingImages") === "true";
      if (isNavigating) {
        sessionStorage.removeItem("isNavigatingImages");
      }

      // On a cold visit, check that the saved copy is still the account's current
      // session, or Next would be refused (sessionSync.js). Moving between images
      // follows a save that just succeeded, so it does not ask.
      const firstRun = !sessionCheckedRef.current;
      sessionCheckedRef.current = true;
      if (firstRun && !isNavigating && localCurrent <= localTotal) {
        fetch("/api/annotationGet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((server) => {
            const decision = cachedSessionCheck(localData, server);
            if (decision === "keep") {
              // The server may know of images reached on another device
              const local = readReachedCount() ?? localCurrent;
              if (Number.isInteger(server.reachedCount) && server.reachedCount > local) {
                const reached = Math.min(server.reachedCount, localTotal);
                writeReachedCount(reached);
                setState((prevState) => ({ ...prevState, annotationReachedCount: Math.max(reached, prevState.annotationCurrentCount ?? 1) }));
              }
              return;
            }
            if (decision === "replace") {
              writeSession({ total: server.imgRecords.length, current: server.currentCount || 1, data: server, reached: server.reachedCount });
              writeTutorialFlag(false);
            } else {
              clearSession();
            }
            Router.reload();
          })
          .catch((err) => console.error("Failed to check the saved session:", err));
      }

      setState((prevState) => {
        // Only seed once. The effect reruns as the session settles, and
        // re-seeding would throw away progress made since.
        if (prevState.annotationCurrentCount !== null) return prevState;

        return {
          ...prevState,
          annotationCurrentCount: localCurrent,
          annotationTotalCount: localTotal,
          annotationSetData: localData,
          annotationReachedCount: reachedFor(localCurrent, localTotal),
        };
      });
    } else if (status === "authenticated" && session?.user?.username) {
      // Nothing cached — different browser, cleared storage, or a resume from
      // another device. The server holds the real session, so ask it. An empty
      // body means "just tell me what's active", never "start something new".
      fetch("/api/annotationGet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.isExistingSession && data.imgRecords && data.imgRecords.length > 0) {
            const totalCount = data.imgRecords.length;
            const currentCount = data.currentCount || 1;

            // Restore session locally, strictly trusting the server's accurate progress index
            writeSession({ total: totalCount, current: currentCount, data, reached: data.reachedCount });
            // Over the tutorial's practice photos, if they were there
            writeTutorialFlag(false);

            const isNavigating = sessionStorage.getItem("isNavigatingImages") === "true";
            if (isNavigating) {
              sessionStorage.removeItem("isNavigatingImages");
            }

            setState({
              annotationCurrentCount: currentCount,
              annotationTotalCount: totalCount,
              annotationSetData: data,
              annotationReachedCount: reachedFor(currentCount, totalCount),
            });
          }
        })
        .catch((err) => console.error("Failed to restore session:", err))
        .finally(() => setRestoring(false));
    } else {
      // Signed out, or signed in without a username yet. ContributeLayout
      // handles the redirect; there is nothing to restore.
      setRestoring(false);
    }
  }, [status, session]);

  // An older cached session has no isAnnotator. Ask the server once and add only
  // the role, so edits cached for the current image survive. If that fails, the
  // contributor view is shown, and the server still drops an annotator's scene
  // answers and severities.
  const needsRole =
    state.annotationSetData != null && typeof state.annotationSetData.isAnnotator !== "boolean";

  React.useEffect(() => {
    if (!needsRole) return;
    let cancelled = false;

    fetch("/api/annotationGet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
      .then((res) => res.json())
      .then((fresh) => {
        if (cancelled) return;
        const known = typeof fresh.isAnnotator === "boolean";
        setState((prevState) => {
          const data = { ...prevState.annotationSetData, isAnnotator: known ? fresh.isAnnotator : false };
          if (known) writeSession({ data });
          return { ...prevState, annotationSetData: data };
        });
      })
      .catch((err) => {
        console.error("Failed to read role for cached session:", err);
        if (cancelled) return;
        setState((prevState) => ({
          ...prevState,
          annotationSetData: { ...prevState.annotationSetData, isAnnotator: false },
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [needsRole]);

  // The picker started a session: show image 1 without a reload. The batch was
  // just made, so there is nothing to check it against.
  const startSession = React.useCallback((json) => {
    sessionCheckedRef.current = true;
    window.scrollTo(0, 0);
    setState({
      annotationCurrentCount: 1,
      annotationTotalCount: json.imgRecords.length,
      annotationSetData: json,
      annotationReachedCount: 1,
    });
  }, []);

  // Hold the page until we know whether a session exists (see `restoring`). The
  // skeleton, not null: the server renders one too, and hydration fails when the
  // first render differs.
  if (loading || restoring) {
    return (
      <Page title="Annotate - Imprint Contribute" contribute>
        <ContentSkeleton />
      </Page>
    );
  }

  const renderComponent = () => {
    /* If the user has no annotation sessions active */
    if (
      !state.annotationCurrentCount ||
      !state.annotationTotalCount
    ) {
      return (
        <AnnotationSessionSelection onStarted={startSession} />
      );
    }

    /* If the user has an on-going annotation session */
    if (
      state.annotationCurrentCount <= state.annotationTotalCount
    ) {
      if (needsRole) return <ContentSkeleton />;

      const data = state.annotationSetData;
      const singleImage =
        data.imgRecords[state.annotationCurrentCount - 1];

      return (
        <AnnotateForm
          data={singleImage}
          current={state.annotationCurrentCount}
          reached={state.annotationReachedCount ?? state.annotationCurrentCount}
          total={state.annotationTotalCount}
          allImages={data.imgRecords}
          isAnnotator={data.isAnnotator === true}
          tau={data.tau}
          // The tour, contributors only
          onShowTour={contributor ? showTour : undefined}
          tourTelemetry={contributor ? tourStats : undefined}
          onFocusChange={setFullScreen}
          onDesktopMessage={contributor ? onDesktopMessage : undefined}
        />
      );
    }

    /* If the user has finished all annotations */
    if (state.annotationCurrentCount > state.annotationTotalCount) {
      return (
        <AnnotationDone
          data={state.annotationSetData}
          total={state.annotationTotalCount}
          username={session?.user?.username}
        />
      );
    }

    return <ContentSkeleton />;
  };

  return (
    <Page
      title="Annotate - Imprint Contribute"
      description="Contribute to Imprint! Let's make our streets accessible for all."
      contribute
    >
      {renderComponent()}
      {contributor && onForm && (
        <>
          {tourHintOn && !fullScreen && (
            <TourHint input={tour.tourInput} wide>
              {tour.tourWords === "touch" ? PRACTICE_COPY.touchReminder : PRACTICE_COPY.reminder}
            </TourHint>
          )}
          {tour.element}
        </>
      )}
    </Page>
  );
}
