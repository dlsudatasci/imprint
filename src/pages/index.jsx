import { useCallback, useEffect, useState } from "react";
import Page from "@/ui/page";
import { LoadingScreen } from "@/ui";
import { useIsomorphicLayoutEffect } from "@/hooks/useIsomorphicLayoutEffect";
import Hero from "@/features/home/hero";
import CityStats from "@/features/home/CityStats";
import HowItWorks from "@/features/home/HowItWorks";
import ClosingSection from "@/features/home/ClosingSection";

/**
 * The landing page.
 *
 * The intro animation sits over the page, which loads behind it, at most once a
 * day per browser. It lifts once the figures have arrived and the walk has
 * reached its greeting, since cutting it short looks like a glitch.
 */

/** localStorage key holding when the intro animation was last shown. */
const LOADER_SEEN_KEY = "imprint:introSeenAt";
/** How long before it plays again. A day is often enough to still feel like a welcome. */
const LOADER_COOLDOWN_MS = 24 * 60 * 60 * 1000;
/** Matches the overlay's CSS transition, below. */
const EXIT_MS = 350;
/** Widest viewport that gets no intro. Keep in step with `max-[559px]` below. */
const PHONE_MAX_PX = 559;

export default function Index() {
  const [selectedCity, setSelectedCity] = useState(null);
  const [dataReady, setDataReady] = useState(false);
  const [loopDone, setLoopDone] = useState(false);
  // "mounted" until the localStorage check runs, then either "showing" or "gone".
  const [intro, setIntro] = useState("showing");

  const showLoader = intro !== "gone";
  const exiting = intro === "exiting";

  // Stable identities: both are in effect dependency lists downstream, and a new
  // function each render would refire the fetch or restart the animation.
  const handleFirstLoad = useCallback(() => setDataReady(true), []);
  const handleLoopComplete = useCallback(() => setLoopDone(true), []);
  const handleSkip = useCallback(() => { setDataReady(true); setLoopDone(true); }, []);

  // Skip the intro for anyone who has seen it recently. A layout effect, so the
  // overlay is gone before the first paint rather than flashing for a frame.
  useIsomorphicLayoutEffect(() => {
    let seenAt = 0;
    try {
      seenAt = Number(window.localStorage.getItem(LOADER_SEEN_KEY)) || 0;
    } catch {
      // Private mode, or storage disabled. Showing the intro is the safe
      // fallback — it costs a few seconds, it does not break anything.
    }
    if (seenAt && Date.now() - seenAt < LOADER_COOLDOWN_MS) setIntro("gone");
    // Phones skip it. PHONE_MAX_PX below hides the server-rendered overlay at
    // the same width, so they never see it before this runs either.
    if (window.innerWidth <= PHONE_MAX_PX) setIntro("gone");
  }, []);

  // Both conditions met: stamp the cooldown and start the exit.
  useEffect(() => {
    if (intro !== "showing" || !dataReady || !loopDone) return;
    try {
      window.localStorage.setItem(LOADER_SEEN_KEY, String(Date.now()));
    } catch {
      // Nothing to do; it just means they see it again next time.
    }
    setIntro("exiting");
  }, [intro, dataReady, loopDone]);

  // Unmount once the fade has run. On its own on purpose: an effect that both sets
  // "exiting" and watches `intro` would cancel its own timer, leaving an invisible
  // overlay that still locks scrolling.
  useEffect(() => {
    if (intro !== "exiting") return;
    const t = setTimeout(() => setIntro("gone"), EXIT_MS);
    return () => clearTimeout(t);
  }, [intro]);

  // Never let the loading screen become the page: treat the figures as ready after
  // a few seconds, even if the request hangs. The rest of the page still works.
  useEffect(() => {
    const t = setTimeout(() => setDataReady(true), 6000);
    return () => clearTimeout(t);
  }, []);

  // The overlay is fixed, so the page behind it would otherwise still scroll.
  useEffect(() => {
    if (!showLoader) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [showLoader]);

  return (
    <Page
      title="Imprint"
      description="Welcome to Imprint! A crowdsourcing platform for mapping what gets in the way on Metro Manila's sidewalks."
      contribute={false}
    >
      {showLoader && (
        <LoadingScreen
          fullscreen
          className="max-[559px]:hidden"
          exiting={exiting}
          onLoopComplete={handleLoopComplete}
          onSkip={handleSkip}
        />
      )}

      <Hero selectedCity={selectedCity} onCitySelect={setSelectedCity} />
      <CityStats selectedCity={selectedCity} onFirstLoad={handleFirstLoad} />
      <HowItWorks />
      <ClosingSection />
    </Page>
  );
}
