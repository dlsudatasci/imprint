import { useEffect, useState, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import Router from "next/router";

import { loginPathFor } from "@/util/loginReturn.mjs";
import Page from "@/ui/page";
import { Button, Container, H1 } from "@/ui";
import AnnotateForm from "@/features/annotate/form";
import TUTORIAL_IMAGES from "@/data/tutorialImages";
import { clearSession, writeSession, writeTutorialFlag, readSessionData, readCurrentCount, hasCachedSession, readTutorialFlag, readReachedCount, writeReachedCount } from "@/util/sessionCache";
import ContentSkeleton from "@/features/layout/contentSkeleton";
import { useAnnotateLayout } from "@/hooks/useAnnotateLayout";
import { useIsPhone } from "@/hooks/useIsPhone";
import { useTour } from "@/features/tutorial/useTour";
import TourHint from "@/features/tutorial/TourHint";
import {
  PRACTICE_STEP_COUNT,
  PRACTICE_STEPS,
  PRACTICE_CONFIRM_MS,
  nextPracticeStep,
  practiceLockFor,
  practiceStepDone,
  practiceStepFor,
  practiceTargets,
} from "@/features/tutorial/practiceSteps";
import { PRACTICE_COPY, practiceLine, practiceNote } from "@/features/tutorial/practiceCopy";
import PracticeGuide from "@/features/tutorial/PracticeGuide";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/pages/api/auth/[...nextauth]";
import { isAnnotatorUser } from "@/util/userRole";
import { tutorialImageCount, FINISH_TUTORIAL_LABEL } from "@/util/tutorialVersion";

/** When the finished tutorial could not be saved. No em dashes and no semicolons (tested). */
export const TUTORIAL_FINISH_COPY = Object.freeze({
  title: "Almost done",
  failed: "You finished the tutorial, but it could not be saved. Check your connection and try again.",
  retry: "Try again",
});

// How long "Tap ? to see the tour again." stays up
const TOUR_HINT_MS = 4000;
// The first image's boxes as they start, read before the tool changes them:
// doing the practice again puts them back
const PRACTICE_IMAGE_JSON = JSON.stringify(TUTORIAL_IMAGES[0]);
// How long "Click the Practice button ... to redo the practice." stays up after Skip practice
const SKIP_HINT_MS = 6000;
const prefersReducedMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

// How many images the walkthrough runs through (util/tutorialVersion.js): one
// for contributors, three for annotators. Used by the counter, the progress
// strip, the saved copy and the completion check.

// Calls the annotate flow makes that must not reach the database during the
// tutorial — nothing here should count toward anyone's real contributions.
const MOCKED_ENDPOINTS = [
  "/api/annotationSubmit",
  "/api/updateSessionCount",
  "/api/annotationAbandon",
];

// The tour's steps and wording are in src/features/tutorial/tourSteps.js, so the
// "Step n of N" counter always matches them.

/**
 * The tutorial everyone completes before their first real session.
 *
 * It uses the real annotation form but intercepts its saving calls, so practice
 * works like the real task and writes nothing.
 *
 * Contributors practise on one photo, one action at a time, with the rest of the
 * tool locked (PracticeGuide, practiceSteps.js). A reload starts the practice
 * again. Annotators have three photos and a tour (useTour).
 *
 * Finishing the last photo marks the tutorial complete, which unlocks annotating.
 */
export default function TutorialPage({ isAnnotator = false }) {
  const { status, update } = useSession();
  const loading = status === "loading";
  // Everyone can do the tutorial on any device, so there is no device check.
  // The layout picks the tour.
  const layout = useAnnotateLayout();
  const [coarsePointer, setCoarsePointer] = useState(false);
  useEffect(() => {
    setCoarsePointer(Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
  }, []);
  // Phones and tablets get the touch tours, which point at the answers sheet.
  const phone = useIsPhone();
  const tablet = coarsePointer && phone === false;
  const imageCount = tutorialImageCount(isAnnotator);

  const [current, setCurrent] = useState(null);
  const [data, setData] = useState(null);
  // The furthest image reached: after going back, the images already done
  // stay done in the progress strip, and can be opened from it
  const [reached, setReached] = useState(null);
  const completingRef = useRef(false);
  // The practice batch is read once per page load. next-auth can run the load
  // effect again when the tab comes back into view, and a second run would
  // restart the tutorial and lose every answer.
  const loadedRef = useRef(false);
  // True when this page load started the tutorial afresh, not when it came from
  // another of its images. The tours run by themselves on a fresh start only.
  const freshStartRef = useRef(false);
  // The practice runs once per page load
  const practiceStartedRef = useRef(false);

  // Only true once DOM targets (.rp-stage etc) are confirmed in the page
  const [domReady, setDomReady] = useState(false);
  // Annotators move from Objects to Sidewalk to Obstructions on each image,
  // and each step has its own tour. Contributors stay on "objects"
  // throughout.
  const [annotatorStep, setAnnotatorStep] = useState("objects");
  // Steps whose tour has already run by itself. Like Objects, Sidewalk and
  // Obstructions walk the annotator through on the first image only, once
  // each. On later images the ? button shows them.
  const autoTouredRef = useRef(new Set());
  // The image on screen, read inside the step-change handler below
  const currentRef = useRef(current);
  currentRef.current = current;
  // Once a tour ends nothing on the screen points at it, so the first time it
  // ends the page says how to see it again, under the top bar or the navbar
  // null, "tour" (how to see it again) or "practice" (after Skip practice).
  const [tourHint, setTourHint] = useState(null);
  const tourHintShownRef = useRef(false);
  const tourHintTimerRef = useRef(null);
  // The full-screen photo on a phone. A tour's steps point at the top bar and
  // the answers sheet, which are not on the screen there, so a tour waits: one
  // that would start in full screen starts on leaving it.
  const [fullScreen, setFullScreen] = useState(false);
  useEffect(() => () => clearTimeout(tourHintTimerRef.current), []);
  // The laptop's message pill sits where the hint does. A message matters
  // more: the hint hides at once when one shows, and does not come up while
  // one shows.
  const messageShownRef = useRef(false);

  // The first time a tour ends, how to see it again
  const onTourEnd = useCallback(() => {
    if (!tourHintShownRef.current && !messageShownRef.current) {
      tourHintShownRef.current = true;
      setTourHint("tour");
      clearTimeout(tourHintTimerRef.current);
      tourHintTimerRef.current = setTimeout(() => setTourHint(null), TOUR_HINT_MS);
    }
  }, []);
  const tour = useTour({ isAnnotator, annotatorStep, layout, coarsePointer, phone, tablet, ready: domReady, fullScreen, onEnd: onTourEnd });
  const { tourInput, tourWords, setTourMode, remount, showTour: openTour } = tour;

  // The practice on the first image: the step on screen (0-based), or null
  // when there is none or it was skipped
  const [practiceStep, setPracticeStep] = useState(null);
  // The check mark on the new step's card, for a moment after a step is done
  const [practiceDone, setPracticeDone] = useState(false);
  // The tool's state from its last practice event
  const [practiceState, setPracticeState] = useState(null);
  const practiceStateRef = useRef(null);
  // Counts presses outside the card, which pulse the target once more
  const [practicePulse, setPracticePulse] = useState(0);
  const practiceTimerRef = useRef(null);
  const practiceOn = practiceStep !== null;
  // The practice's dark layer would cover the photo's Try again button
  const [photoFailed, setPhotoFailed] = useState(false);
  useEffect(() => () => clearTimeout(practiceTimerRef.current), []);

  const onPracticeEvent = useCallback((event) => {
    practiceStateRef.current = event.state;
    setPracticeState(event.state);
  }, []);

  // Skip practice: everything unlocked, and a line saying the button at the top
  // does the practice again, unless a message shows there
  const skipPractice = useCallback(() => {
    clearTimeout(practiceTimerRef.current);
    setPracticeDone(false);
    setPracticeStep(null);
    if (messageShownRef.current) return;
    setTourHint("practice");
    clearTimeout(tourHintTimerRef.current);
    tourHintTimerRef.current = setTimeout(() => setTourHint(null), SKIP_HINT_MS);
  }, []);

  // Starts the practice again. The form is taken off the page first, since the
  // tool saves edits as it goes. Then the first image's saved copy is reset, the
  // others' kept, and the form comes back with it.
  const [formKey, setFormKey] = useState(0);
  const [redoing, setRedoing] = useState(false);
  const dataRef = useRef(null);
  const redoPractice = useCallback(() => {
    clearTimeout(tourHintTimerRef.current);
    setTourHint(null);
    setTourMode("idle");
    setRedoing(true);
  }, [setTourMode]);
  useEffect(() => {
    if (!redoing) return;
    const saved = readSessionData() ?? dataRef.current;
    const fresh = { ...saved, imgRecords: saved.imgRecords.map((record, i) => (i === 0 ? JSON.parse(PRACTICE_IMAGE_JSON) : record)) };
    writeSession({ data: fresh });
    setData(fresh);
    practiceStateRef.current = null;
    setPracticeState(null);
    setPracticeDone(false);
    setPracticeStep(0);
    setFormKey((k) => k + 1);
    setRedoing(false);
  }, [redoing]);

  // Each step waits for its action, then the next line comes at once with a check
  // mark. Step 4 is skipped after a No at step 3, and step 7 goes back to step 6
  // if the drawn box goes.
  useEffect(() => {
    if (practiceStep === null) return;
    const stay = practiceStepFor(practiceStep, practiceState);
    if (stay !== practiceStep) {
      setPracticeStep(stay);
      return;
    }
    if (!practiceStepDone(practiceStep, practiceState)) return;
    setPracticeStep(nextPracticeStep(practiceStep, practiceState));
    if (prefersReducedMotion()) return;
    setPracticeDone(true);
    clearTimeout(practiceTimerRef.current);
    practiceTimerRef.current = setTimeout(() => setPracticeDone(false), PRACTICE_CONFIRM_MS);
  }, [practiceStep, practiceState]);

  // A press anywhere but the card: nothing happens there, and the target
  // pulses once more. No message.
  useEffect(() => {
    if (!practiceOn) return undefined;
    const onPress = (event) => {
      if (event.target?.closest?.("[data-practice-card]")) return;
      setPracticePulse((n) => n + 1);
    };
    document.addEventListener("pointerdown", onPress, true);
    return () => document.removeEventListener("pointerdown", onPress, true);
  }, [practiceOn]);
  const onDesktopMessage = useCallback((shown) => {
    messageShownRef.current = shown;
    if (!shown) return;
    clearTimeout(tourHintTimerRef.current);
    setTourHint(null);
  }, []);

  /** The ? button: the current step's tour from its first step. */
  const showTour = useCallback(() => {
    setTourHint(null);
    openTour();
  }, [openTour]);

  const handleAnnotatorStepChange = useCallback((step) => {
    setAnnotatorStep(step);
    remount();
    if (step !== "objects" && currentRef.current === 1 && freshStartRef.current && !autoTouredRef.current.has(step)) {
      autoTouredRef.current.add(step);
      setTourMode("touring");
    } else {
      // A tour left open in the previous step would otherwise carry over
      setTourMode("idle");
    }
  }, [remount, setTourMode]);

  // The tour is placed against real elements, so it cannot start until the canvas
  // has rendered. The tool mounts when the photo has loaded, with nothing to
  // listen for, so poll for the element.
  useEffect(() => {
    if (!current) return;

    setDomReady(false);
    setTourMode(null);
    setAnnotatorStep("objects");

    const interval = setInterval(() => {
      const target = document.querySelector(".rp-stage");
      if (target) {
        clearInterval(interval);
        // Walk them through it once on the first image; after that they've seen
        // the explanations, and the ? button shows them again. Not when they
        // come back to the first image. Contributors practise there instead.
        const firstVisit = current === 1 && freshStartRef.current;
        const practise = firstVisit && !isAnnotator;
        setTourMode(firstVisit && !practise ? "touring" : "idle");
        if (practise && !practiceStartedRef.current) {
          practiceStartedRef.current = true;
          setPracticeStep(0);
        }
        remount();
        setDomReady(true);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [current, isAnnotator, remount, setTourMode]);

  // The real annotation form, with fetch replaced while this page is open so its
  // three writes answer 200 and save nothing. In its own effect, so the load below
  // can run once.
  //
  // Guarded against wrapping twice: StrictMode runs effects twice in development,
  // and the original fetch would be lost.
  useEffect(() => {
    const originalFetch = window.fetch;
    if (originalFetch.__imprintTutorialShim) return undefined;

    const shim = async (...args) => {
      const [input] = args;
      const url = typeof input === "string" ? input : input?.url;

      if (MOCKED_ENDPOINTS.some((endpoint) => url?.startsWith(endpoint))) {
        return new Response(JSON.stringify({ message: "Mock success" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return originalFetch(...args);
    };
    shim.__imprintTutorialShim = true;
    window.fetch = shim;

    return () => {
      if (window.fetch === shim) window.fetch = originalFetch;
    };
  }, []);

  // Saves that the tutorial is done, then leaves for the dashboard. The practice copy
  // is kept until then, so a failed save can be tried again.
  const [finishFailed, setFinishFailed] = useState(false);
  const finishTutorial = useCallback(async () => {
    setFinishFailed(false);
    try {
      const res = await window.fetch("/api/user/completeTutorial", { method: "POST" });
      if (res.status === 401) {
        window.location.assign(loginPathFor("/contribute/tutorial"));
        return;
      }
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
    } catch (error) {
      console.error("Failed to save the finished tutorial:", error);
      setFinishFailed(true);
      return;
    }
    try {
      await update({ tutorialCompleted: true });
    } catch (error) {
      // Only the login's copy: the dashboard reads the database
      console.error("Failed to refresh the login:", error);
    }
    clearSession();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full page load on purpose
    window.location.href = "/contribute";
  }, [update]);

  // Main data loading effect
  useEffect(() => {
    if (status !== "authenticated") return;

    // The update() call in the completion path triggers a re-render that
    // re-runs this effect. Without this guard the re-run would re-write
    // the session and tutorial flag after clearSession() already removed them.
    if (completingRef.current) return;

    // Once per page load (see loadedRef)
    if (loadedRef.current) return;

    // A real session is saved on this device (reached with Back or the address
    // bar). Do not write the practice photos over it, or the annotate page would
    // send them as real ones.
    if (sessionStorage.getItem("isNavigatingImages") !== "true" && hasCachedSession() && !readTutorialFlag()) {
      Router.replace("/contribute");
      return;
    }

    loadedRef.current = true;
    const isNavigating = sessionStorage.getItem("isNavigatingImages") === "true";

    let currentCount = 1;
    // Annotators' three photos, or a contributor's first. TUTORIAL_IMAGES keeps
    // all three for annotators and the landing page's previews.
    let currentData = { imgRecords: TUTORIAL_IMAGES.slice(0, imageCount) };

    if (!isNavigating) {
      writeSession({ current: 1, total: imageCount, data: currentData });
      writeTutorialFlag(true);
      freshStartRef.current = true;
    } else {
      sessionStorage.removeItem("isNavigatingImages");
      const savedCount = readCurrentCount();
      const savedData = readSessionData();
      if (savedCount !== null && savedData) {
        currentCount = savedCount;
        currentData = savedData;
        // A copy saved by the three-photo tutorial: a contributor keeps the first
        // photo only. Annotators' copies have three, so nothing changes.
        if (savedCount <= imageCount && Array.isArray(savedData.imgRecords) && savedData.imgRecords.length > imageCount) {
          currentData = { ...savedData, imgRecords: savedData.imgRecords.slice(0, imageCount) };
          writeSession({ total: imageCount, current: savedCount, data: currentData });
        }
      }
    }

    const handleState = async () => {
      if (currentCount > imageCount) {
        completingRef.current = true;
        finishTutorial();
        return;
      }

      // The furthest image reached: the first on a fresh start, else at least the one on screen
      const reachedCount = Math.min(
        imageCount,
        Math.max(isNavigating ? (readReachedCount() ?? 1) : 1, currentCount)
      );
      writeReachedCount(reachedCount);
      setReached(reachedCount);
      setCurrent(currentCount);
      setData(currentData);
    };

    handleState();
  }, [status, finishTutorial, imageCount]);

  // No `typeof window` branch here: rendering different trees on the server and
  // on the client is precisely what breaks hydration. `loading` is true on both
  // for the first render, so gating on it alone is consistent.
  if (loading || layout === null) return <Page title="Tutorial - Imprint Contribute" contribute><ContentSkeleton /></Page>;
  if (finishFailed) {
    return (
      <Page title="Tutorial - Imprint Contribute" contribute>
        <Container as="section" width="reading" className="py-24 text-center">
          <H1 className="mb-4">{TUTORIAL_FINISH_COPY.title}</H1>
          <p role="alert" className="mb-8 text-lg text-muted">{TUTORIAL_FINISH_COPY.failed}</p>
          <Button onClick={finishTutorial}>{TUTORIAL_FINISH_COPY.retry}</Button>
        </Container>
      </Page>
    );
  }
  if (!current || !data) return <Page title="Loading Tutorial..." contribute><ContentSkeleton /></Page>;

  dataRef.current = data;
  const singleImage = data.imgRecords[current - 1];
  // A contributor's first image: the button at the top does the practice
  // again, in place of the tour. The tour stays on the other images, and for
  // annotators.
  const practiceButton = !isAnnotator && current === 1;
  const practice = practiceOn
    ? {
      step: PRACTICE_STEPS[practiceStep],
      lock: practiceLockFor(practiceStep),
      targets: practiceTargets(practiceStep, practiceState, tourWords),
    }
    : null;

  return (
    <Page
      title="Tutorial - Imprint Contribute"
      description="Learn how to annotate images."
      contribute
    >
      <div className="bg-blue-50 border-b border-blue-200 py-3 text-center">
        <span className="text-primary font-semibold text-sm">
          You are in Tutorial Mode. Your submissions will not be saved.
        </span>
      </div>

      {!redoing && <AnnotateForm
        key={formKey}
        data={singleImage}
        current={current}
        reached={reached}
        total={imageCount}
        allImages={data.imgRecords}
        isTutorial
        // The last photo's button, the first for contributors, the third for annotators
        finishLabel={FINISH_TUTORIAL_LABEL}
        isAnnotator={isAnnotator}
        onAnnotatorStepChange={handleAnnotatorStepChange}
        onDesktopMessage={onDesktopMessage}
        // The ? button that opens the tour again, not shown during the practice.
        // On a contributor's first image it restarts the practice.
        onShowTour={practice ? undefined : practiceButton ? redoPractice : showTour}
        tourButton={practiceButton ? { label: PRACTICE_COPY.redoButton, title: PRACTICE_COPY.redoTitle } : null}
        onFocusChange={setFullScreen}
        onPhotoFailed={setPhotoFailed}
        onPracticeEvent={practice ? onPracticeEvent : undefined}
        practiceLock={practice ? practice.lock : null}
        practiceHighlight={practice?.targets.highlight ? { ...practice.targets.highlight, pulse: practicePulse } : null}
      />}

      {practice && domReady && !redoing && !photoFailed && (
        <PracticeGuide
          step={practiceStep + 1}
          total={PRACTICE_STEP_COUNT}
          // A step with a fallback (Step 2 on touch) says to tap the Step 2
          // line only until the sheet is up, then the laptop's line
          line={practiceLine(practice.step.key, practice.targets.fallback ? "pointer" : tourWords, practice.targets.line)}
          fallbackLine={practice.targets.fallback ? practiceLine(practice.step.key, tourWords) : undefined}
          note={practiceNote(practice.step.key)}
          done={practiceDone}
          targets={practice.targets}
          onSkip={skipPractice}
          layout={layout}
          reducedMotion={prefersReducedMotion()}
        />
      )}

      {tourHint && !fullScreen && (
        // The Skip practice hint is a sentence: it wraps on a small phone
        <TourHint input={tourInput} wide={tourHint === "practice"}>
          {/* On a laptop the tour ends scrolled down, with the strip's Tour
              button out of view at the top of the page */}
          {tourHint === "practice"
            ? (tourWords === "touch" ? PRACTICE_COPY.touchSkipHint : PRACTICE_COPY.skipHint)
            : tourInput === "touch" ? "Tap ? to see the tour again." : "Click Tour at the top of the page to see the tour again."}
        </TourHint>
      )}

      {/* Joyride guided tour — only in touring mode */}
      {tour.element}
    </Page>
  );
}

/**
 * Looks up the person's role, for the annotator tour. From the database, since the
 * session token would miss a role set after sign-in.
 */
export async function getServerSideProps(context) {
  const session = await getServerSession(context.req, context.res, authOptions);
  // Falls back to the contributor wording when the lookup fails; the tutorial itself still works
  const isAnnotator = await isAnnotatorUser(session);
  return { props: { session: session ?? null, isAnnotator } };
}
