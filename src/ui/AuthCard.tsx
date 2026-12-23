import React from 'react';
import Card from './Card';
import { cn } from './cn';
import { containerClass } from './Container';

/**
 * The card every sign-in and onboarding screen sits in, so they feel like one flow. No
 * shadow, since the card sits on the page and does not float over it.
 */
export interface AuthCardProps {
  title: string;
  /** Sits under the title. Accepts nodes so it can carry a link. */
  subtitle?: React.ReactNode;
  /** Logo or icon above the title. */
  masthead?: React.ReactNode;
  /** Rendered below the card, outside its border — e.g. "Back to home". */
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export default function AuthCard({
  title,
  subtitle,
  masthead,
  footer,
  className,
  children,
}: AuthCardProps) {
  return (
    <div className={cn('w-full max-w-md flex flex-col', className)}>
      <Card padding="none" large className="p-6 sm:p-10">
        <div className="flex flex-col items-center text-center mb-8">
          {masthead && <div className="mb-4">{masthead}</div>}
          <h1 className="font-display text-3xl font-extrabold leading-tight tracking-[-0.02em] text-ink text-balance">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-3 text-sm font-medium text-muted">{subtitle}</p>
          )}
        </div>
        {children}
      </Card>
      {footer && (
        <div className="mt-6 text-center text-sm font-medium text-muted">{footer}</div>
      )}
    </div>
  );
}

/** The page around an AuthCard. Login lays out its scene beside the card instead. */
export function AuthScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className={containerClass('page', 'flex flex-col items-center pt-8 pb-20 sm:pt-12 lg:pb-28')}>
      {children}
    </div>
  );
}
