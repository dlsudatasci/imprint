import React from "react";
import { cn } from "../cn";
import { TRAYS, TRAY_COPY, buildTrays, ghostSlotCount, PEEK_TAG, type buildPeekChips } from "@/features/annotate/objectTrays";
import { BOX_VISIBILITY_COPY } from "@/features/annotate/boxVisibility";
import { EyeIcon, EyeOffIcon } from "../icons";

/**
 * The contributor's answers under the photo: what is still to decide, then Not
 * obstructions, Obstructions and Not an object. Each object is a chip that opens its
 * panel. Its eye hides the box on the photo.
 *
 * A box off the sidewalk or marked Not an object has left the photo, so its chip has no
 * eye. Its panel shows it again, so the answer can be changed.
 *
 * It only draws: buildTrays makes the lists. Keep the box-review-section id, which the
 * tutorial points at.
 */
type Trays = ReturnType<typeof buildTrays>;
type TrayItem = Trays["toDecide"][number];
type Tone = "toDecide" | "notObstructions" | "obstructions" | "removed";

export interface ObjectTraysProps {
  trays: Trays;
  selectedId: string | null;
  /** Ids of boxes hidden on the photo */
  hiddenIds?: string[];
  /** Select the box and open its panel */
  onOpen(id: string): void;
  /** Hide or show one box on the photo */
  onToggleHidden?(id: string): void;
  /** Show every hidden box again */
  onShowAll?(): void;
  /** Hide every box on the photo */
  onHideAll?(): void;
  /** One list under the other, for the answers sheet on a phone */
  stacked?: boolean;
  /** The ids the touch tour points at, when there is no answers sheet to carry them (a tablet held sideways) */
  tourIds?: boolean;
  /** Step 1 answered Only a path */
  pathOnly?: boolean;
}

type ChipActions = Pick<ObjectTraysProps, "selectedId" | "onOpen" | "onToggleHidden"> & { hidden: Set<string> };

const LIST_IDS = {
  notObstructions: "object-tray-not-obstructions",
  obstructions: "object-tray-obstructions",
} as const;

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50";
// Touch screens: chips and eyes 40 px tall, 8 px apart. A mouse keeps the 28 px chips.
const CHIP_HEIGHT = "h-7 [@media(pointer:coarse)]:h-10";
const CHIP_GAP = "gap-1.5 [@media(pointer:coarse)]:gap-2";

// The open box's chip: filled and outlined in blue, so it is clear which
// object the panel is about
const SELECTED_CHIP = "border-primary bg-primary-50 text-ink ring-2 ring-primary/40";

const toneClass = (tone: Tone, drawn: boolean) => {
  switch (tone) {
    case "toDecide":
      return drawn
        ? "border-dashed border-success bg-surface text-ink hover:bg-success-soft"
        : "border-dashed border-warning bg-surface text-ink hover:bg-warning-soft";
    case "removed":
      return "border-line bg-surface text-muted hover:text-ink hover:border-subtle";
    default:
      return "border-line bg-surface text-ink hover:border-subtle";
  }
};

/** A pencil: this box was drawn by the person. Green like its box. */
export function DrawnMark() {
  return (
    <svg
      data-drawn
      aria-hidden="true"
      className="w-3 h-3 shrink-0 text-success"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.5 2.5l3 3L5.5 13.5 2 14l.5-3.5 8-8z" />
      <path d="M9 4l3 3" />
    </svg>
  );
}

// A press on a chip never reaches the canvas
const stopPress = (e: React.SyntheticEvent) => e.stopPropagation();

/** One object: its name opens the panel, and the eye hides or shows its box. */
function Chip({ item, tone, actions }: { item: TrayItem; tone: Tone; actions: ChipActions }) {
  const { selectedId, onOpen, hidden } = actions;
  // Off the photo already (and Not an object), so nothing to hide or show
  const offPhoto = item.offSidewalk || tone === "removed";
  const onToggleHidden = offPhoto ? undefined : actions.onToggleHidden;
  const isHidden = !offPhoto && hidden.has(item.id);
  const eyeLabel = isHidden ? BOX_VISIBILITY_COPY.show(item.label) : BOX_VISIBILITY_COPY.hide(item.label);
  return (
    <li
      className={cn(
        "inline-flex items-stretch shrink-0 rounded-control border text-xs font-semibold whitespace-nowrap transition-colors motion-safe:animate-tray-land",
        CHIP_HEIGHT,
        selectedId === item.id ? SELECTED_CHIP : toneClass(tone, item.drawn),
        isHidden && "opacity-60"
      )}
    >
      <button
        type="button"
        data-tray={tone}
        aria-current={selectedId === item.id ? "true" : undefined}
        data-hidden={isHidden || undefined}
        title={item.drawn ? TRAY_COPY.drawnTitle : undefined}
        onMouseDown={stopPress}
        onClick={(e) => {
          e.stopPropagation();
          onOpen(item.id);
        }}
        className={cn("inline-flex items-center gap-1.5 pl-2.5 rounded-control", onToggleHidden ? "pr-1" : "pr-2.5", FOCUS)}
      >
        {item.drawn && <DrawnMark />}
        {item.label}
        {item.drawn && <span className="sr-only">, {TRAY_COPY.drawnTitle.toLowerCase()}</span>}
      </button>
      {onToggleHidden && (
        <button
          type="button"
          data-eye
          aria-label={eyeLabel}
          aria-pressed={isHidden}
          title={eyeLabel}
          onMouseDown={stopPress}
          onClick={(e) => {
            e.stopPropagation();
            onToggleHidden(item.id);
          }}
          className={cn("grid place-items-center pl-0.5 pr-2 [@media(pointer:coarse)]:px-2.5 rounded-control text-muted hover:text-ink transition-colors", FOCUS)}
        >
          {isHidden ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
        </button>
      )}
    </li>
  );
}

/** Show all or Hide all, a text button at the right of the top line. */
function VisibilityButton({ label, onPress }: { label: string; onPress(): void }) {
  return (
    <button
      type="button"
      onMouseDown={stopPress}
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      className={cn("font-semibold text-primary hover:underline rounded [@media(pointer:coarse)]:min-h-[40px]", FOCUS)}
    >
      {label}
    </button>
  );
}

/** An empty slot: the shape of a chip, waiting for an answer. */
function EmptySlot() {
  return (
    <li
      aria-hidden="true"
      data-slot="empty"
      className={cn(CHIP_HEIGHT, "w-16 shrink-0 rounded-control border border-dashed border-line grid place-items-center text-sm leading-none text-subtle")}
    >
      +
    </li>
  );
}

function AnswerList({ tray, trays, actions, tourId }: {
  tray: "notObstructions" | "obstructions";
  trays: Trays;
  actions: ChipActions;
  tourId?: string;
}) {
  const items = trays[tray];
  const id = LIST_IDS[tray];
  const slots = ghostSlotCount(items.length, trays.toDecide.length, trays.total + trays.removed.length);
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="min-w-0 rounded-card border border-line bg-surface-subtle px-3 pt-2.5 pb-3">
      <h3 id={`${id}-title`} className="text-sm font-semibold text-ink mb-2">
        {tourId ? <span id={tourId}>{TRAY_COPY[tray]}</span> : TRAY_COPY[tray]}
      </h3>
      {items.length > 0 || slots > 0 ? (
        <ul className={cn("flex flex-wrap", CHIP_GAP)}>
          {items.map((item) => (
            <Chip key={item.id} item={item} tone={tray} actions={actions} />
          ))}
          {Array.from({ length: slots }, (_, i) => <EmptySlot key={`slot-${i}`} />)}
        </ul>
      ) : (
        <div aria-hidden="true" data-empty-list className="h-7" />
      )}
    </section>
  );
}

export default function ObjectTrays({ trays, selectedId, hiddenIds = [], onOpen, onToggleHidden, onShowAll, onHideAll, stacked = false, tourIds = false, pathOnly = false }: ObjectTraysProps) {
  const { toDecide, notObstructions, obstructions, removed, total } = trays;
  const hidden = new Set(hiddenIds);
  const actions: ChipActions = { selectedId, onOpen, onToggleHidden, hidden };
  // Only boxes that can be on the photo count as hidden (not one off the
  // sidewalk, nor one marked Not an object)
  const everyItem = [...toDecide, ...notObstructions, ...obstructions].filter((item) => !item.offSidewalk);
  const hiddenCount = everyItem.filter((item) => hidden.has(item.id)).length;
  const showHideAll = Boolean(onHideAll) && hiddenCount < everyItem.length;

  return (
    <div id="box-review-section" className="px-4 pt-3.5 pb-4">
      {/* Still to decide down to the Obstructions card, with no padding, for
          the phone tour's Your Answers step to light exactly that */}
      <div id="box-review-lists">
        <div id={tourIds ? "box-review-section-peek" : undefined} className={cn("flex flex-wrap items-center min-h-[28px]", CHIP_GAP)}>
          {toDecide.length > 0 ? (
            <>
              <span className="text-sm font-semibold text-ink mr-1">
                {TRAY_COPY.toDecideTitle} <span className="font-medium text-muted tabular-nums">{toDecide.length}</span>
              </span>
              <ul className="contents">
                {toDecide.map((item) => (
                  <Chip key={item.id} item={item} tone="toDecide" actions={actions} />
                ))}
              </ul>
            </>
          ) : total > 0 || removed.length > 0 ? (
            <span className="text-sm font-semibold text-success-strong">{TRAY_COPY.allAnswered}</span>
          ) : (
            <span className="text-sm text-muted">{pathOnly ? TRAY_COPY.noObjectsPath : TRAY_COPY.noObjects}</span>
          )}
          {((hiddenCount > 0 && onShowAll) || showHideAll) && (
            <span data-hidden-summary className="ml-auto inline-flex items-center gap-3 pl-2 text-xs text-muted whitespace-nowrap">
              {hiddenCount > 0 && onShowAll && (
                <>
                  {BOX_VISIBILITY_COPY.hiddenCount(hiddenCount)}
                  <VisibilityButton label={BOX_VISIBILITY_COPY.showAll} onPress={onShowAll} />
                </>
              )}
              {showHideAll && <VisibilityButton label={BOX_VISIBILITY_COPY.hideAll} onPress={onHideAll!} />}
            </span>
          )}
        </div>

        <div className={cn("grid gap-3 mt-3", stacked ? "grid-cols-1" : "grid-cols-2")}>
          <AnswerList tray={TRAYS.notObstructions as "notObstructions"} trays={trays} actions={actions} />
          <AnswerList
            tray={TRAYS.obstructions as "obstructions"}
            trays={trays}
            actions={actions}
            tourId={tourIds ? "box-review-obstructions-peek" : undefined}
          />
        </div>
      </div>

      {removed.length > 0 && (
        <div className={cn("flex flex-wrap items-center mt-3", CHIP_GAP)}>
          <span className="text-xs font-medium text-muted mr-1">{TRAY_COPY.removed}</span>
          <ul className="contents">
            {removed.map((item) => (
              <Chip key={item.id} item={item} tone="removed" actions={actions} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export interface SheetStepHeadingProps {
  /** "Step 1 of 3: Objects", "Step 1: Identify Objects" */
  heading: string;
  /** Boxes hidden on the photo, and every box in the image */
  hiddenCount: number;
  boxCount: number;
  onShowAll(): void;
  /** Absent: no Hide all, as in the tutorial's practice, where no box can be hidden */
  onHideAll?(): void;
}

/**
 * The answers sheet's first row: the step's name, with Show all and Hide all, so a hidden
 * box is a tap away without pulling the sheet up.
 */
export function SheetStepHeading({ heading, hiddenCount, boxCount, onShowAll, onHideAll }: SheetStepHeadingProps) {
  const button = cn("h-10 px-2 text-xs font-semibold text-primary rounded-control whitespace-nowrap", FOCUS);
  return (
    <div className="h-10 flex items-center justify-between gap-3">
      <p className="text-xs font-bold text-muted truncate">{heading}</p>
      {boxCount > 0 && (
        <span className="shrink-0 -mr-2 inline-flex items-center">
          {hiddenCount > 0 && (
            <button type="button" onClick={onShowAll} className={button}>
              {BOX_VISIBILITY_COPY.showAll} <span className="font-medium text-muted tabular-nums">{hiddenCount}</span>
            </button>
          )}
          {onHideAll && hiddenCount < boxCount && (
            <button type="button" onClick={onHideAll} className={button}>
              {BOX_VISIBILITY_COPY.hideAll}
            </button>
          )}
        </span>
      )}
    </div>
  );
}

type Peek = ReturnType<typeof buildPeekChips>;

/**
 * Next at the top of the sheet. Plain text, so Next Image stays the one filled button,
 * but still 44 px tall for a finger.
 */
export function SheetNextButton({ onPress }: { onPress(): void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      className={cn(
        "shrink-0 -mr-2 h-11 pl-2 pr-1 inline-flex items-center gap-0.5 rounded-control text-sm font-semibold text-primary",
        "transition-opacity duration-200 active:opacity-40 active:duration-0",
        FOCUS
      )}
    >
      {TRAY_COPY.next}
      <svg aria-hidden="true" viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 3.5L10.5 8 6 12.5" />
      </svg>
    </button>
  );
}

export interface ObjectTraysPeekProps {
  trays: Trays;
  /** Every object in one row with what is left first (buildPeekChips) */
  peek: Peek;
  selectedId: string | null;
  /** Select the box and open its panel */
  onOpen(id: string): void;
  /** Open the first object still to decide */
  onNext(): void;
  /** "Step 3: Rate the Sidewalk, 1 of 6 answered" */
  sceneLine: string;
  /** Show Step 3 */
  onShowScene(): void;
  /** Ids of boxes hidden on the photo, for the first row's Show all */
  hiddenIds?: string[];
  /** With onShowAll, the first row: the step's name with Show all and, with onHideAll, Hide all */
  onShowAll?(): void;
  onHideAll?(): void;
  /** Step 1 answered Only a path */
  pathOnly?: boolean;
}

// A chip's tag at the top of the sheet: red for what is left, as on the
// annotators' chips, solid blue for Yes, light blue for No, grey for Not an object
const PEEK_TAG_CLASS: Record<string, string> = {
  toDecide: "bg-danger-soft text-danger",
  noSeverity: "bg-danger-soft text-danger",
  obstruction: "bg-primary text-white",
  notObstruction: "bg-blue-50 text-primary border border-blue-200",
  removed: "bg-surface-subtle text-muted border border-line",
};

/** Every object as a chip in one row, what is left first, with a tag for its answer. */
function PeekChips({ peek, selectedId, onOpen }: { peek: Peek; selectedId: string | null; onOpen(id: string): void }) {
  return (
    <ul
      id="box-review-chips-peek"
      aria-label="Objects in this image"
      className={cn("h-11 flex items-center overflow-x-auto overscroll-x-contain", CHIP_GAP)}
    >
      {peek.chips.map((item) => (
        <li key={item.id} className="shrink-0">
          <button
            type="button"
            aria-current={selectedId === item.id ? "true" : undefined}
            title={item.drawn ? TRAY_COPY.drawnTitle : undefined}
            onMouseDown={stopPress}
            onClick={(e) => {
              e.stopPropagation();
              onOpen(item.id);
            }}
            className={cn(
              "h-10 px-2.5 inline-flex items-center gap-1.5 rounded-control border whitespace-nowrap",
              selectedId === item.id ? SELECTED_CHIP : "border-line bg-surface",
              FOCUS
            )}
          >
            {item.drawn && <DrawnMark />}
            <span className="text-xs font-semibold text-ink">{item.label}</span>
            {item.drawn && <span className="sr-only">, {TRAY_COPY.drawnTitle.toLowerCase()}</span>}
            <span className={cn("text-xs font-bold rounded-control px-1", PEEK_TAG_CLASS[item.status])}>{PEEK_TAG[item.status]}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The top of the answers sheet, always in view. Every row has a fixed height, so the
 * photo does not resize as objects are answered. The touch tour points at it
 * (box-review-section-peek).
 */
export function ObjectTraysPeek({ trays, peek, selectedId, onOpen, onNext, sceneLine, onShowScene, hiddenIds = [], onShowAll, onHideAll, pathOnly = false }: ObjectTraysPeekProps) {
  const { toDecide, total, removed } = trays;
  // As in ObjectTrays: no box off the photo
  const everyItem = [...toDecide, ...trays.notObstructions, ...trays.obstructions].filter((item) => !item.offSidewalk);
  const hidden = new Set(hiddenIds);
  return (
    <div id="box-review-section-peek" className="px-4 pb-2">
      {onShowAll && (
        <SheetStepHeading
          heading={TRAY_COPY.stepHeading}
          hiddenCount={everyItem.filter((item) => hidden.has(item.id)).length}
          boxCount={everyItem.length}
          onShowAll={onShowAll}
          onHideAll={onHideAll}
        />
      )}
      <div className="h-11 flex items-center justify-between gap-3">
        {peek.left > 0 ? (
          <>
            <span className="text-sm font-semibold text-ink">
              {TRAY_COPY.toDecideTitle} <span className="font-medium text-muted tabular-nums">{peek.left}</span>
            </span>
            <SheetNextButton onPress={onNext} />
          </>
        ) : total > 0 || removed.length > 0 ? (
          <span className="text-sm font-semibold text-success-strong">{TRAY_COPY.allAnswered}</span>
        ) : (
          <span className="text-xs text-muted line-clamp-2">{pathOnly ? TRAY_COPY.noObjectsTouchPath : TRAY_COPY.noObjectsTouch}</span>
        )}
      </div>
      <PeekChips peek={peek} selectedId={selectedId} onOpen={onOpen} />
      <button
        type="button"
        id="scene-level-peek"
        onClick={onShowScene}
        className={cn("mt-1 h-6 w-full text-left text-xs text-muted truncate rounded", FOCUS)}
      >
        {sceneLine}
      </button>
    </div>
  );
}
