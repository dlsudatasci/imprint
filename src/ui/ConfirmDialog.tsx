import React from 'react';
import Button from './Button';
import Dialog from './Dialog';

/**
 * Confirmation for an action that cannot be undone, in the shared Dialog.
 */
export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  /** Label for the confirming action. Say what happens, not "OK". */
  confirmLabel: string;
  cancelLabel?: string;
  /** Renders the confirm action in the danger variant. */
  destructive?: boolean;
  /** Keeps the confirm action disabled, e.g. until a confirmation is typed. */
  confirmDisabled?: boolean;
  /** Why the last try failed, shown above the actions. */
  error?: string | null;
  /** Extra content between the description and the actions, e.g. a confirmation field. */
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive,
  confirmDisabled,
  error,
  children,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <Dialog aria-label={title} onClose={onCancel}>
      <h3 className="font-display text-2xl font-bold text-ink mb-3">{title}</h3>
      {description && (
        <p className="text-muted mb-8 leading-relaxed font-medium">{description}</p>
      )}
      {children && <div className="mb-8 -mt-4">{children}</div>}
      {error && (
        <p role="alert" className="mb-6 -mt-4 text-sm font-medium text-danger">{error}</p>
      )}
      <div className="flex gap-3 justify-end">
        <Button variant="neutral" size="sm" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button
          variant={destructive ? 'danger' : 'primary'}
          size="sm"
          onClick={onConfirm}
          disabled={confirmDisabled}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
