import React from 'react';
import { cn } from './cn';

/** Small status pill. Pick `tone` for what it means, not for its color. */
export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  /** Renders a leading dot — useful for live/status readouts. */
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-subtle text-body border-line',
  info: 'bg-info-soft text-primary border-info-border',
  success: 'bg-success-soft text-success-strong border-success-border',
  warning: 'bg-warning-soft text-warning-strong border-warning-border',
  danger: 'bg-danger-soft text-danger border-danger-border',
};

const dots: Record<BadgeTone, string> = {
  neutral: 'bg-subtle',
  info: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

export default function Badge({
  tone = 'neutral',
  dot,
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap',
        'py-1 px-3 rounded-full border',
        'text-xs font-semibold',
        tones[tone],
        className,
      )}
      {...rest}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dots[tone])} />}
      {children}
    </span>
  );
}
