import React, { useId } from 'react';
import { cn } from './cn';

/**
 * Radio button with its label, by the same rules as Checkbox. Group them with one `name`
 * in a <fieldset> with a <legend>.
 */
export interface RadioProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  label: React.ReactNode;
  className?: string;
  labelClassName?: string;
}

const Radio = React.forwardRef<HTMLInputElement, RadioProps>(function Radio(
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
        type="radio"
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

export default Radio;
