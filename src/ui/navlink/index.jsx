import NextLink from 'next/link';
import { useRouter } from 'next/router';

import { cn } from '../cn';

/**
 * Navigation link that marks the current page, matched by pathname, with `aria-current`
 * and weight. In the phone menu (`variant="menu"`) every row is ink, since muted rows
 * look switched off.
 */
export function isCurrentPath(pathname, href) {
  return pathname === href;
}

export default function Link({ href, children, className, onClick, variant = 'bar' }) {
  const router = useRouter();
  const current = isCurrentPath(router?.pathname, href);

  return (
    <NextLink
      href={href}
      onClick={onClick}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'text-sm transition-colors duration-300 ease-in-out',
        'rounded-control focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
        current ? 'font-semibold text-ink' : variant === 'menu' ? 'font-medium text-ink' : 'font-medium text-muted hover:text-ink',
        className,
      )}
    >
      {children}
    </NextLink>
  );
}
