import React from "react";
import { H2, P } from "../Typography";
import { cn } from "../cn";
import { TRAY_COPY } from "@/features/annotate/objectTrays";

export interface Step1CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The photo: the tool's canvas, or the landing page preview's drawing */
  photo: React.ReactNode;
  /** The answers under the photo (ObjectTrays) */
  answers: React.ReactNode;
  /**
   * The instructions' id. null for the landing page's preview and the guide's
   * stills, which draw the card several times on one page.
   */
  instructionsId?: string | null;
  /** Step 1 answered Only a path: the paragraph about the path */
  pathOnly?: boolean;
  /** The path paragraph's touch words: "Tap", and "tap Add box" for the drag */
  touch?: boolean;
}

/** Before Step 1 is answered, and for a sidewalk */
export const STEP2_PARAGRAPH =
  "The dashed yellow boxes are suggested objects. Click each one, check its label, then answer whether it's on the sidewalk and whether it's an obstruction. If the photo shows two sidewalks, only the one nearest you counts. You can also drag your mouse to box objects on the sidewalk or path that we missed, whether or not they obstruct. Leave out objects that are not on the sidewalk.";

/** Step 1 answered Only a path, with the pointer's or the finger's words */
export const step2PathParagraph = (touch = false) =>
  touch
    ? "The dashed yellow boxes are suggested objects. Tap each one, check its label, then answer whether it obstructs the path. You can also tap Add box to box objects on the path that we missed, whether or not they obstruct."
    : "The dashed yellow boxes are suggested objects. Click each one, check its label, then answer whether it obstructs the path. You can also drag your mouse to box objects on the path that we missed, whether or not they obstruct.";

/**
 * Contributors' Step 2 card, despite the file's name: the heading
 * (TRAY_COPY.stepHeading), the instructions, the photo in its grey well, and
 * the answers under it. One copy for the tool's desktop layout and the landing
 * page's preview of the task, so a change shows in both. Other attributes (a
 * class, data attributes) go on the card.
 *
 * The instructions are one short paragraph that names the two questions by
 * what they ask. They do not number them, since the box panel does. The boxes
 * to draw are the objects we missed, obstructing or not, but not objects off
 * the sidewalk.
 *
 * Once Step 1 is answered Only a path (`pathOnly`) the paragraph is about the
 * path, with no sidewalk question, in "tap" words on a touch screen (`touch`).
 * Before Step 1 is answered, and for a sidewalk, it is the paragraph above.
 */
export default function Step1Card({ photo, answers, instructionsId = "step1-instructions", pathOnly = false, touch = false, className, ...rest }: Step1CardProps) {
  return (
    <div {...rest} data-step1-card className={cn("bg-surface rounded-card border border-line shadow-sm overflow-hidden", className)}>
      <div id={instructionsId ?? undefined} className="p-4 pb-3">
        <H2 className="text-lg font-bold text-ink mb-1">{TRAY_COPY.stepHeading}</H2>
        <P className="text-body text-sm">{pathOnly ? step2PathParagraph(touch) : STEP2_PARAGRAPH}</P>
      </div>
      <div data-step1-well className="bg-surface-subtle p-2 border-y border-line">
        {photo}
      </div>
      {answers}
    </div>
  );
}
