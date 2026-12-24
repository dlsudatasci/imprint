/** @type {import('tailwindcss').Config} */
const defaultTheme = require('tailwindcss/defaultTheme');

/**
 * The design tokens: color, type, radius and elevation. globals.scss and src/ui/tokens.ts
 * repeat them, so change all three (`npm run lint:tokens` checks). See
 * docs/design-system/README.md.
 */
module.exports = {
  // All of src/: a folder left out would lose its classes with no error.
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // ---- Brand -------------------------------------------------------
        primary: {
          DEFAULT: "#004aad",
          hover: "#003d8f",   // darkens on hover; see F6
          50: "#f0f4fa",      // brand-tinted washes, replacing Tailwind blue-*
          100: "#e0e9f5",
        },

        // ---- Text ---------------------------------------------------------
        // `accent` is retained as an alias of `ink` so existing utilities keep
        // working; both resolve to the value 54 headings already ship.
        ink: "#111827",
        accent: "#111827",
        body: "#4b5563",
        muted: "#6b7280",
        subtle: "#9ca3af",

        // ---- Surfaces -----------------------------------------------------
        surface: {
          DEFAULT: "#ffffff",
          subtle: "#f9fafb",
        },
        ground: "#f8f7f9",
        offwhite: "#f8f7f9", // legacy alias
        line: {
          DEFAULT: "#e5e7eb", // default border
          card: "#f3f4f6",    // card / panel edges
        },

        // ---- Semantic ---- By meaning: red for errors, green for success, amber for
        // warnings. Each has a soft background and a border for banners.
        danger: {
          DEFAULT: "#c81e1e",
          soft: "#fef2f2",
          border: "#fecaca",
        },
        success: {
          DEFAULT: "#16a34a",
          strong: "#15803d", // text
          soft: "#f0fdf4",
          border: "#bbf7d0",
        },
        warning: {
          DEFAULT: "#d97706",
          strong: "#b45309", // text
          soft: "#fffbeb",
          border: "#fde68a",
        },
        info: {
          DEFAULT: "#004aad",
          soft: "#f0f4fa",
          border: "#e0e9f5",
        },
      },

      fontFamily: {
        // Body and UI. Everything that isn't a heading.
        sans: ["var(--font-jakarta)", ...defaultTheme.fontFamily.sans],
        // Display. Headings only — see docs/design-system/README.md §2.
        display: ["var(--font-ysabeau)", ...defaultTheme.fontFamily.sans],
      },

      borderRadius: {
        control: "0.75rem", // 12px — buttons, inputs, icon buttons
        card: "1rem",       // 16px — cards, panels, wells
        modal: "1.5rem",    // 24px — modals, auth cards, hero panels
      },

      // No custom boxShadow. Surfaces are separated by borders, and the only
      // shadow in use is Tailwind's own shadow-2xl on true overlays.

      // The one motion in the contributor answer trays: a tile lands in its
      // tray. Used as motion-safe:animate-tray-land, so it is off for people
      // who ask for reduced motion.
      keyframes: {
        "tray-land": {
          from: { transform: "scale(.92)", opacity: ".4" },
          to: { transform: "none", opacity: "1" },
        },
        // The practice's outline pulses by its opacity only, since the card is placed
        // by its size. Used as motion-safe:animate-practice-pulse.
        "practice-pulse": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: ".3" },
        },
      },
      animation: {
        "tray-land": "tray-land 180ms ease-out both",
        "practice-pulse": "practice-pulse 1200ms ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
