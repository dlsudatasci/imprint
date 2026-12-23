import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Button, Container, H2, P } from "@/ui";
import { cn } from "@/ui/cn";
import { CheckIcon } from "@/ui/icons";
import { useMediaQuery, REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery";
import { useAnnotateLayout, TOUCH_DEVICE_QUERY } from "@/hooks/useAnnotateLayout";
import { CHAPTERS, ENTRANCE_END, TICKS, demoFrame, tickOf } from "./howItWorks/demoScript";
import { touchFrame, touchTickOf } from "./howItWorks/touchScript";
import { HOW_IT_WORKS_COPY as COPY } from "./howItWorks/howItWorksCopy";
import { useScrollProgress } from "./howItWorks/useScrollProgress";

/**
 * The landing page's preview of the contributor task, played by scrolling: a tall
 * track holds a sticky frame, and how far it has scrolled is how far the preview
 * has played (demoScript.js).
 *
 * - Phones and tablets get the tool's own phone layout (TouchStage).
 * - With reduced motion it is one still per chapter, with buttons.
 * - The drawing is loaded in the browser only and hidden from screen readers,
 *   which get the chapters as a list.
 */

const DemoStage = dynamic(() => import("./howItWorks/DemoStage"), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-surface-subtle animate-pulse" />,
});

const TouchStage = dynamic(() => import("./howItWorks/TouchStage"), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-surface-subtle animate-pulse" />,
});

/** The still for each chapter with reduced motion: the moment it is about. */
export const STILL_TICKS = Object.freeze([
  tickOf("tree-severity", "end"),
  tickOf("lamp-sidewalk", "end"),
  tickOf("category-pick", "end"),
  tickOf("roadBarrier", "end"),
  TICKS,
]);

/** The same on phones and tablets. */
export const TOUCH_STILL_TICKS = Object.freeze([
  touchTickOf("tree-severity", "end"),
  touchTickOf("moto-no", "end"),
  touchTickOf("category-pick", "end"),
  touchTickOf("roadBarrier", "end"),
  TICKS,
]);

/** The tick the phone preview's first box opens at: the scroll cue shows before it */
export const SCROLL_CUE_END = touchTickOf("tree-open", "end");

/** Whether the phone and tablet preview shows its scroll cue at `progress` (0 to 1) */
export function showsScrollCue(progress) {
  const p = Number.isFinite(progress) ? progress : 0;
  return p * TICKS < SCROLL_CUE_END;
}

/**
 * How many screens tall the track is, and how much of a screen before the frame
 * pins the preview starts. They must agree with demoScript's ENTRANCE_END and with
 * the track's Tailwind classes, which are written out in full (tested).
 */
export const TRACK_SCREENS = 4.6;
export const LEAD_IN = 0.5;
/** How small the frame starts as it slides in */
const ENTRANCE_SCALE = 0.88;

/** How far the preview is through its chapter, 0 to 1, for the open step's bar. */
export function chapterShare(tick, chapters = CHAPTERS, end = TICKS) {
  let i = 0;
  chapters.forEach((c, k) => {
    if (tick >= c.start) i = k;
  });
  const start = chapters[i].start;
  const stop = i + 1 < chapters.length ? chapters[i + 1].start : end;
  const share = stop > start ? (tick - start) / (stop - start) : 1;
  return { index: i, share: share <= 0 ? 0 : share > 1 ? 1 : share };
}

/**
 * The rail's motion. The text and the steps' heights change over the same 400 ms
 * on the same curve, so the rail keeps its height and nothing jumps.
 */
const EASE = "motion-safe:duration-[400ms] motion-safe:ease-[cubic-bezier(0.2,0.8,0.2,1)]";
const UNFOLD = `grid motion-safe:transition-[grid-template-rows,opacity] ${EASE}`;
const SETTLE = `motion-safe:transition-[background-color,color] ${EASE}`;
/**
 * A step's share of the rail's height. The last step takes only what it needs, so
 * the line always ends on it.
 */
const STEP = `flex gap-4 motion-safe:transition-[flex-grow] ${EASE}`;

/**
 * The chapters on a laptop: steps on a line beside the preview, the current one
 * open, its line filling as the page scrolls (`share`, or null for none).
 *
 * aria-hidden, since screen readers get the chapters from the heading's list. Only
 * `children`, the reduced-motion buttons, are outside that.
 */
function StepRail({ active, share = null, children }) {
  const last = COPY.chapters.length - 1;
  return (
    <div data-rail className="flex w-[280px] xl:w-[320px] shrink-0 flex-col">
      {COPY.chapters.map((c, i) => {
        const open = i === active;
        const done = i < active;
        // How much of the line down to the next step is filled
        const fill = done ? 1 : open && share !== null ? share : 0;
        return (
          <div
            key={c.title}
            data-step={done ? "done" : open ? "open" : "next"}
            className={cn(STEP, i === last ? "grow-0 basis-auto" : open ? "basis-0 grow-[3]" : "basis-0 grow")}
          >
            <div aria-hidden="true" className="flex flex-col items-center">
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums",
                  SETTLE,
                  open ? "bg-primary text-white" : done ? "bg-primary-100 text-primary" : "bg-line text-muted"
                )}
              >
                {done ? <CheckIcon size={16} /> : i + 1}
              </span>
              {i < last && (
                // The line down to the next step: filled with the scroll through this step, transform only
                <div className="my-2 w-0.5 flex-1 overflow-hidden rounded-full bg-line">
                  <div data-step-bar className="h-full w-full origin-top bg-primary" style={{ transform: `scaleY(${fill})` }} />
                </div>
              )}
            </div>
            <div className={cn("min-w-0 flex-1", i < last && "pb-6")}>
              <p aria-hidden="true" className={cn("font-display text-lg xl:text-xl font-bold leading-8 tracking-tight", SETTLE, open ? "text-ink" : done ? "text-body" : "text-muted")}>
                {c.title}
              </p>
              <div data-unfold className={cn(UNFOLD, open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                <div className="min-h-0 overflow-hidden">
                  <p aria-hidden="true" className="pt-1 text-sm leading-6 font-medium text-body">{c.text}</p>
                  {open && children}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * The screen below the sticky navbar. svh where the browser has it, so a phone's
 * address bar showing and hiding does not change it.
 */
const SCREEN_BELOW_NAV = "h-[calc(100vh-var(--nav-h))] supports-[height:100svh]:h-[calc(100svh-var(--nav-h))]";
const STICKY_FRAME = `sticky top-[var(--nav-h)] ${SCREEN_BELOW_NAV}`;

/** The preview's frame, beside the step rail on a laptop (DESKTOP_ROW). */
const FRAME_BOX = "relative h-full overflow-hidden rounded-card border border-line bg-ground";
/**
 * At most 760 px tall. The close shot is about 723 px tall at the preview's widest,
 * so a taller row would leave empty ground under the lists.
 */
const DESKTOP_ROW = "flex h-full max-h-[760px] w-full gap-8 xl:gap-10";
/** The row's container, centring the row when the screen is taller than it */
const DESKTOP_SHELL = "flex flex-col justify-center";

/** The scroll-played preview */
function ScrollPreview() {
  const trackRef = useRef(null);
  const frameRef = useRef(null);
  const progress = useScrollProgress(trackRef, frameRef, { lead: LEAD_IN });
  const frame = demoFrame(progress);
  const { share } = chapterShare(progress * TICKS);
  // 0 to 1 while the frame slides in, then 1: it grows to full size as it pins
  const entrance = Math.min(1, (progress * TICKS) / ENTRANCE_END);

  return (
    // TRACK_SCREENS (4.6) screens tall. svh where the browser has it, so a
    // phone's address bar showing and hiding does not change the track, and
    // vh before that. Tailwind needs the classes written out in full.
    <div ref={trackRef} data-track className="relative h-[460vh] supports-[height:100svh]:h-[460svh]">
      <div ref={frameRef} className={STICKY_FRAME}>
        <Container className={cn("h-full py-4 lg:py-6", DESKTOP_SHELL)}>
          {/* The rail and the preview arrive together, growing in as they pin */}
          <div
            data-frame
            className={DESKTOP_ROW}
            style={entrance < 1 ? { transform: `scale(${ENTRANCE_SCALE + (1 - ENTRANCE_SCALE) * entrance})`, transformOrigin: "50% 0" } : undefined}
          >
            <StepRail active={frame.chapter} share={share} />
            <div className={cn(FRAME_BOX, "min-w-0 flex-1")}>
              <div className="absolute inset-0" inert aria-hidden="true">
                <DemoStage frame={frame} />
              </div>
            </div>
          </div>
        </Container>
      </div>
    </div>
  );
}

/** Reduced motion: one still per chapter, stepped by hand, beside the same rail */
function StepPreview() {
  const [index, setIndex] = useState(0);
  const frame = demoFrame(STILL_TICKS[index] / TICKS);
  const total = COPY.chapters.length;
  return (
    <Container className={cn(SCREEN_BELOW_NAV, "py-4 lg:py-6", DESKTOP_SHELL)}>
      <div className={DESKTOP_ROW}>
        <StepRail active={index}>
          <div className="mt-3 flex gap-2">
            <Button variant="neutral" size="sm" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              {COPY.previous}
            </Button>
            <Button size="sm" disabled={index === total - 1} onClick={() => setIndex(index + 1)}>
              {COPY.next}
            </Button>
          </div>
        </StepRail>
        <div className={cn(FRAME_BOX, "min-w-0 flex-1")}>
          <div className="absolute inset-0" inert aria-hidden="true">
            <DemoStage frame={frame} instant />
          </div>
        </div>
      </div>
    </Container>
  );
}

/**
 * The current chapter on phones and tablets: a band at the top, so it never covers
 * the answers sheet. Every chapter's text is laid in the same place, so the band
 * keeps one height. aria-hidden, as the rail is.
 */
function TouchCaption({ active, progress = null, children }) {
  const chapter = COPY.touchChapters[active];
  const total = COPY.touchChapters.length;
  return (
    <div data-caption className="relative z-30 shrink-0 border-b border-line bg-surface px-4 py-3">
      <div aria-hidden="true">
        <div className="flex items-center gap-3">
          <p className="text-xs font-semibold text-primary whitespace-nowrap">{COPY.stepOf(active + 1, total)}</p>
          <div className="flex flex-1 gap-1">
            {COPY.touchChapters.map((c, i) => (
              <span key={c.title} className={cn("h-1 flex-1 rounded-full", i <= active ? "bg-primary" : "bg-line")} />
            ))}
          </div>
        </div>
        <p className="mt-1.5 font-display text-lg leading-6 font-bold tracking-tight text-ink truncate">{chapter.title}</p>
        <div data-band-text className="mt-0.5 grid text-sm leading-5 font-medium text-body">
          {COPY.touchChapters.map((c, i) => (
            <p key={c.title} className={cn("[grid-area:1/1]", i !== active && "invisible")}>
              {c.text}
            </p>
          ))}
        </div>
      </div>
      {children}
      {progress !== null && (
        // How far through the preview
        <div aria-hidden="true" className="absolute left-0 -bottom-px h-1 bg-primary" style={{ width: `${progress * 100}%` }} />
      )}
    </div>
  );
}

/** "Keep scrolling to play". Hidden from screen readers, which get the list. */
function ScrollCue({ shown }) {
  return (
    <div
      data-scroll-cue
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-6 z-40 flex justify-center motion-safe:transition-opacity motion-safe:duration-300",
        shown ? "opacity-100" : "opacity-0"
      )}
    >
      <p className="flex items-center gap-1.5 rounded-full bg-ink/85 px-3 py-2 text-xs font-semibold text-white shadow-lg">
        {COPY.scrollCue}
        <svg aria-hidden="true" className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" />
        </svg>
      </p>
    </div>
  );
}

/** The scroll-played preview on phones and tablets: the band, then the tool's phone screen */
function TouchScrollPreview({ coarse }) {
  const trackRef = useRef(null);
  const frameRef = useRef(null);
  const progress = useScrollProgress(trackRef, frameRef, { lead: LEAD_IN });
  const frame = touchFrame(progress);
  const entrance = Math.min(1, (progress * TICKS) / ENTRANCE_END);

  return (
    // The same track as on a laptop (ScrollPreview)
    <div ref={trackRef} data-track className="relative h-[460vh] supports-[height:100svh]:h-[460svh]">
      <div ref={frameRef} className={STICKY_FRAME}>
        <Container className="h-full py-4 lg:py-6">
          <div
            data-frame
            className={cn(FRAME_BOX, "flex flex-col")}
            style={entrance < 1 ? { transform: `scale(${ENTRANCE_SCALE + (1 - ENTRANCE_SCALE) * entrance})`, transformOrigin: "50% 0" } : undefined}
          >
            <TouchCaption active={frame.chapter} progress={progress} />
            <div className="relative min-h-0 flex-1" inert aria-hidden="true">
              <TouchStage frame={frame} coarse={coarse} />
              <ScrollCue shown={showsScrollCue(progress)} />
            </div>
          </div>
        </Container>
      </div>
    </div>
  );
}

/** Reduced motion on phones and tablets: one still per chapter, stepped by hand */
function TouchStepPreview({ coarse }) {
  const [index, setIndex] = useState(0);
  const frame = touchFrame(TOUCH_STILL_TICKS[index] / TICKS);
  const total = COPY.touchChapters.length;
  return (
    <Container className={cn(SCREEN_BELOW_NAV, "py-4 lg:py-6")}>
      <div className={cn(FRAME_BOX, "flex flex-col")}>
        <TouchCaption active={index}>
          <div className="mt-3 flex gap-2">
            <Button variant="neutral" size="sm" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              {COPY.previous}
            </Button>
            <Button size="sm" disabled={index === total - 1} onClick={() => setIndex(index + 1)}>
              {COPY.next}
            </Button>
          </div>
        </TouchCaption>
        <div className="relative min-h-0 flex-1" inert aria-hidden="true">
          <TouchStage frame={frame} coarse={coarse} instant />
        </div>
      </div>
    </Container>
  );
}

export default function HowItWorks() {
  const reduced = useMediaQuery(REDUCED_MOTION_QUERY);
  // "sheet" wherever the tool itself uses its phone and tablet layout, null until the browser has answered
  const layout = useAnnotateLayout();
  const coarse = useMediaQuery(TOUCH_DEVICE_QUERY) === true;
  const touch = layout === "sheet";
  // The server and the first render have no layout, so the laptop text, with the same titles
  const chapters = touch ? COPY.touchChapters : COPY.chapters;
  return (
    <section id="how-it-works" aria-labelledby="how-it-works-title" className="scroll-mt-16 pt-16 lg:pt-24">
      <Container className="text-center pb-8 lg:pb-12">
        <p className="text-sm font-semibold text-primary">{COPY.eyebrow}</p>
        <H2 className="mt-3 text-4xl sm:text-5xl lg:text-6xl tracking-tight">
          <span id="how-it-works-title">{COPY.title}</span>
        </H2>
        <P className="mt-4 mx-auto max-w-2xl text-lg">{COPY.intro}</P>
        <ol className="sr-only">
          {chapters.map((c) => (
            <li key={c.title}>
              {c.title}. {c.text}
            </li>
          ))}
        </ol>
      </Container>
      {/* Until the browser says whether reduced motion is on, and which layout
          the tool would use: one screen of placeholder, so the page without
          JavaScript is not 7 screens of nothing */}
      {reduced === null || layout === null ? (
        <Container>
          <div className="h-[60vh] rounded-card border border-line bg-surface-subtle" />
        </Container>
      ) : touch ? (
        reduced ? <TouchStepPreview coarse={coarse} /> : <TouchScrollPreview coarse={coarse} />
      ) : reduced ? (
        <StepPreview />
      ) : (
        <ScrollPreview />
      )}
    </section>
  );
}
