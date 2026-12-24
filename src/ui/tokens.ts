/**
 * The design tokens as JavaScript values, for styles built in code. The same values are
 * in the Tailwind theme and in globals.scss: `npm run lint:tokens` checks that they
 * agree.
 */
export const tokens = {
  color: {
    primary: '#004aad',
    primaryHover: '#003d8f',
    primary50: '#f0f4fa',
    primary100: '#e0e9f5',

    ink: '#111827',
    body: '#4b5563',
    muted: '#6b7280',
    subtle: '#9ca3af',

    surface: '#ffffff',
    surfaceSubtle: '#f9fafb',
    ground: '#f8f7f9',
    line: '#e5e7eb',
    lineCard: '#f3f4f6',

    danger: '#c81e1e',
    success: '#16a34a',
    successStrong: '#15803d',
    warning: '#d97706',
    warningStrong: '#b45309',
  },
  radius: {
    control: '0.75rem',
    card: '1rem',
    modal: '1.5rem',
  },
  duration: {
    fast: 150,
    base: 300,
  },
} as const;

export type Tokens = typeof tokens;
