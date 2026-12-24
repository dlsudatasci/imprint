import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The frame every pop-up shares: the dimmed page, Escape, and the scroll lock. It takes
 * the keyboard focus when it opens, keeps Tab inside, and gives the focus back when it
 * closes.
 *
 * It renders into <main>, where the font variables are set. Mount it only while it is
 * open.
 */
export interface DialogProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Named by one of these: a label, or the id of its heading. */
  'aria-label'?: string;
  'aria-labelledby'?: string;
  /** Escape was pressed. */
  onClose: () => void;
  /** Whether a click beside the pop-up closes it. */
  closeOnBackdrop?: boolean;
  /** Its padding and width, and the like. */
  className?: string;
  children: React.ReactNode;
}

export default function Dialog({ onClose, closeOnBackdrop = true, className = 'p-8 max-w-md', children, ...rest }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  // Read while rendering: a field inside may take the focus before the effect runs
  const opener = useRef(typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null));
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = opener.current;
    // The pop-up itself, so a screen reader says its name and no button is chosen
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      // The page's own shortcuts listen on the window, and are not for the pop-up
      e.stopPropagation();
      if (e.key === 'Escape') {
        close.current();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement;
      const inside = panel.current.contains(at) && at !== panel.current;
      if (!first) {
        e.preventDefault();
      } else if (e.shiftKey ? !inside || at === first : !inside || at === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-dialog-backdrop
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm font-sans antialiased"
      onClick={closeOnBackdrop ? (e) => { if (e.target === e.currentTarget) onClose(); } : undefined}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={cn('bg-surface rounded-modal w-full shadow-2xl border border-line-card text-left focus:outline-none', className)}
        {...rest}
      >
        {children}
      </div>
    </div>,
    document.querySelector('main') || document.body,
  );
}
