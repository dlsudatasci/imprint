import { useRef } from "react";
import dynamic from "next/dynamic";
import { TICKS, demoFrame } from "@/features/home/howItWorks/demoScript";
import { touchFrame } from "@/features/home/howItWorks/touchScript";
import { STILL_TICKS, TOUCH_STILL_TICKS } from "@/features/home/HowItWorks";
import { useAnnotateLayout, TOUCH_DEVICE_QUERY } from "@/hooks/useAnnotateLayout";
import { useMediaQuery } from "@/hooks/useMediaQuery";

const loading = () => <div className="h-full w-full bg-surface-subtle animate-pulse motion-reduce:animate-none" />;
const DemoStage = dynamic(() => import("@/features/home/howItWorks/DemoStage"), { ssr: false, loading });
const TouchStage = dynamic(() => import("@/features/home/howItWorks/TouchStage"), { ssr: false, loading });

/** The laptop picture's frame, the same */
const DESKTOP_FRAME = "relative aspect-[16/10] w-full overflow-hidden rounded-card border border-line bg-ground";

/** The phone picture's frame: screen-shaped, and never wider than a small tablet. */
const TOUCH_FRAME = "relative mx-auto aspect-[9/16] w-full max-w-[400px] overflow-hidden rounded-card border border-line bg-ground sm:aspect-[3/4] sm:max-w-[560px]";

/**
 * A still of the landing page's preview, for the annotation guide. It is drawn from the
 * tool's own components, so it changes with the tool. `index` is the chapter. Phones and
 * tablets get the phone layout's still. Hidden from screen readers, since the guide's
 * text says what it shows.
 */
export default function GuideStill({ index }) {
  const captionRef = useRef(null);
  const layout = useAnnotateLayout();
  const coarse = useMediaQuery(TOUCH_DEVICE_QUERY) === true;

  if (layout === "sheet") {
    const frame = touchFrame(TOUCH_STILL_TICKS[index] / TICKS);
    return (
      <div data-guide-still="touch" className={TOUCH_FRAME}>
        <div className="absolute inset-0" inert aria-hidden="true">
          <TouchStage frame={frame} coarse={coarse} instant />
        </div>
      </div>
    );
  }

  return (
    <div data-guide-still={layout === "desktop" ? "desktop" : undefined} className={DESKTOP_FRAME}>
      <div className="absolute inset-0" inert aria-hidden="true">
        {layout === "desktop" ? <DemoStage frame={demoFrame(STILL_TICKS[index] / TICKS)} captionRef={captionRef} instant /> : loading()}
      </div>
    </div>
  );
}
