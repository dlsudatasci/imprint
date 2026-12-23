import React from 'react';
import { cn } from './cn';

/**
 * The page shell: every page's width and side edges, so everything on it lines up. Use it
 * instead of Tailwind's `container`, which snaps between fixed widths as the window is
 * resized.
 */

export type ContainerWidth = 'page' | 'reading' | 'form' | 'wide';

export interface ContainerProps extends React.HTMLAttributes<HTMLElement> {
  /** `page` (1280) is the default; `wide` (1600) for annotation; `reading` (768) for prose; `form` (448). */
  width?: ContainerWidth;
  /** Rendered element — most call sites are section/nav/footer, not div. */
  as?: React.ElementType;
  /** Layout only: vertical padding, flex, margins. Not width or side padding. */
  className?: string;
  children: React.ReactNode;
}

/* Side padding: px-5 suits a phone, and is too tight on a wider screen. */
const SHELL = 'w-full mx-auto px-5 sm:px-6 lg:px-10';

const widths: Record<ContainerWidth, string> = {
  wide: 'max-w-[1600px]',
  page: 'max-w-7xl',
  reading: 'max-w-3xl',
  form: 'max-w-md',
};

/**
 * The shell's classes alone, for the annotation screen: it is a Container only on the
 * desktop, and must keep the same element so the tool is not rebuilt.
 */
export function containerClass(width: ContainerWidth = 'page', className?: string) {
  return cn(SHELL, widths[width], className);
}

/*
 * The ref is needed: CityStats watches it to fade in. Without it the section stays
 * invisible, with no error.
 */
const Container = React.forwardRef<HTMLElement, ContainerProps>(function Container(
  { width = 'page', as: Component = 'div', className, children, ...rest },
  ref,
) {
  // The `as` union collapses `children` to `never` in JSX, and typing a
  // polymorphic forwardRef properly needs generic machinery that buys nothing
  // here. ContainerProps above is the surface callers actually see.
  const El = Component as 'div';
  const forwarded = ref as React.Ref<HTMLDivElement>;

  return (
    <El
      ref={forwarded}
      className={containerClass(width, className)}
      {...rest}
    >
      {children}
    </El>
  );
});

export default Container;
