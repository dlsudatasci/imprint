/**
 * Joins class names, dropping empty ones. It does not merge Tailwind classes: which of
 * two conflicting ones wins depends on the stylesheet. So `className` is for layout only,
 * and a new look is a new variant.
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
