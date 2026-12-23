import React, { useId } from 'react';
import { cn } from './cn';

/**
 * Checkbox with its label. The box never shrinks: in a flex row a raw one gets smaller
 * when its label wraps. ESLint rejects a raw checkbox outside src/ui.
 */
export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  /** Text or inline content (for example a link) shown beside the box. */
  label: React.ReactNode;
  /** Extra classes for the wrapper, e.g. spacing. */
  className?: string;
  /** Classes for the label text, for the rare screen that needs a quieter tone. */
  labelClassName?: string;
}

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, className, labelClassName, id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        className={cn(
          // A 20px box beside a 20px first line, so it stays level when the label wraps.
          'shrink-0 w-5 h-5 cursor-pointer accent-primary',
          'disabled:opacity-50 disabled:cursor-not-allowed',
        )}
        {...rest}
      />
      <label htmlFor={inputId} className={cn('text-sm leading-5 font-medium text-body cursor-pointer', labelClassName)}>
        {label}
      </label>
    </div>
  );
});

export default Checkbox;
