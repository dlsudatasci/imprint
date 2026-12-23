import React from 'react';
import { cn } from './cn';

/**
 * Placeholder for content still loading, sized with `className` to match what replaces
 * it. Do not show a 0 instead, which people read as a real answer.
 */
export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  /** Pill radius, for avatars and badges. */
  round?: boolean;
}

export default function Skeleton({ className, round, ...rest }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse bg-line motion-reduce:animate-none',
        round ? 'rounded-full' : 'rounded',
        className,
      )}
      {...rest}
    />
  );
}
