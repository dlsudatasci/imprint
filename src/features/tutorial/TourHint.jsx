/**
 * A short line at the top that says where the tour or the practice is. `wide` is for
 * a full sentence, which wraps on a small phone.
 */
export default function TourHint({ children, input = "pointer", wide = false }) {
  return (
    <p
      role="status"
      className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-[60] px-3 py-2 bg-ink/85 text-white text-xs font-semibold ${wide ? "w-max max-w-[calc(100vw-32px)] text-center rounded-card" : "whitespace-nowrap rounded-full"}`}
      style={{ top: input === "touch" ? "calc(env(safe-area-inset-top) + 56px)" : "calc(var(--nav-h, 64px) + 12px)" }}
    >
      {children}
    </p>
  );
}
