/**
 * The tour's card, for both roles and both layouts. It is never taller than the
 * screen: the title and the buttons always show, and only the text between them
 * scrolls. A step can lower the cap with `--tour-max-h`.
 */

/** A step's text, built here so tourSteps.js stays plain data. */
export function TourStepBody({ step }) {
  if (!Array.isArray(step.points)) return <p>{step.content}</p>;
  // Each part after the first is spaced from the one before
  const parts = [];
  if (step.intro) parts.push((gap) => <p key="intro" className={gap}>{step.intro}</p>);
  if (step.points.length > 0) {
    parts.push((gap) => (
      <ol key="points" className={`list-decimal pl-5 space-y-1${gap ? ` ${gap}` : ""}`}>
        {step.points.map((point, i) => (
          <li key={point}>
            {point}
            {/* The sentence on the model's proposal, right after its point's text in the same style */}
            {step.pointNote?.after === i + 1 && <> <span data-point-note>{step.pointNote.text}</span></>}
          </li>
        ))}
      </ol>
    ));
  }
  if (step.after) parts.push((gap) => <p key="after" className={gap}>{step.after}</p>);
  if (step.note) parts.push((gap) => <p key="note" className={`${gap ? `${gap} ` : ""}text-muted`}>{step.note}</p>);
  // The laptop zoom line, a second muted line after the note
  if (step.zoomNote) parts.push((gap) => <p key="zoomNote" data-zoom-note className={`${gap ? `${gap} ` : ""}text-muted`}>{step.zoomNote}</p>);
  return <>{parts.map((part, i) => part(i > 0 ? "mt-2" : undefined))}</>;
}

/** The card. `footer` is the Step n of N row, `tooltipProps` react-joyride's. */
/* eslint-disable react/forbid-elements -- react-joyride tooltip controls: the tour library owns these elements' props and behaviour */
export default function TourCard({ tooltipProps, title, children, footer, onDismiss }) {
  return (
    <div
      {...tooltipProps}
      data-tour-card
      className="bg-surface rounded-card p-5 shadow-2xl w-[320px] max-w-[calc(100vw-32px)] max-h-[min(var(--tour-max-h,100vh),calc(100vh-32px))] supports-[height:100svh]:max-h-[min(var(--tour-max-h,100svh),calc(100svh-32px))] flex flex-col border border-line font-sans z-[10000]"
    >
      <div className="shrink-0 flex justify-between items-start mb-2">
        {title ? <h3 className="font-bold text-lg text-ink">{title}</h3> : <div />}
        <button
          onClick={(e) => {
            e.preventDefault();
            onDismiss();
          }}
          aria-label="Dismiss tour"
          className="text-subtle hover:text-body transition-colors duration-300 bg-surface-subtle hover:bg-line-card rounded-full shrink-0 w-6 h-6 flex items-center justify-center -mr-2 -mt-2"
        >
          ×
        </button>
      </div>
      {/* 16 px to the footer, its mt-4 alone: a mb-5 here as well left 36 px */}
      <div data-tour-body className="min-h-0 overflow-y-auto overscroll-contain text-body text-sm leading-relaxed">
        {children}
      </div>
      <div className="shrink-0 flex justify-between items-center mt-4">
        {footer}
      </div>
    </div>
  );
}
