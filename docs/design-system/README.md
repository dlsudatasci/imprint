# Imprint design system

The rules for how Imprint looks. The components are in [`src/ui`](../../src/ui), and every
screen is built from them. The values are in `tailwind.config.js`, with copies in
`src/pages/_app/globals.scss` and `src/ui/tokens.ts` for code that can't use a Tailwind class.
`npm run lint:tokens` checks that the three agree.

If a screen needs a look that isn't here, add it to `src/ui` instead of styling it in the page.

## 1. Colour

| Token | Value | Use it for |
|---|---|---|
| `primary` | `#004aad` | the main action, links, chosen answers |
| `primary-hover` | `#003d8f` | a filled button under the cursor |
| `primary-50`, `primary-100` | `#f0f4fa`, `#e0e9f5` | tinted backgrounds |
| `ink` | `#111827` | headings and main text |
| `body` | `#4b5563` | running text |
| `muted` | `#6b7280` | labels, captions and placeholders |
| `subtle` | `#9ca3af` | decoration, and text on the dark footer. Too faint for text on a light background |
| `surface`, `surface-subtle` | `#ffffff`, `#f9fafb` | cards, and wells inside them |
| `ground` | `#f8f7f9` | the page background |
| `line`, `line-card` | `#e5e7eb`, `#f3f4f6` | borders |
| `danger`, `success`, `warning`, `info` | red, green, amber, blue | messages and statuses, each with a `soft` and a `border` shade. Green and amber text uses the `strong` shade |

Never write a hex colour in a class name. ESLint warns about it.

## 2. Type

| Role | Typeface | Class |
|---|---|---|
| Headings | Ysabeau | `font-display`, the default for `h1` to `h3` |
| Everything else | Plus Jakarta Sans | `font-sans` |

- Use the components in `Typography.tsx`: `Display` and `Headline` for the public pages' big
  headings, `H1` to `H3` elsewhere, `P` for text and `Meta` for captions. They set the size,
  spacing and line height together.
- Weights: `font-extrabold` for page titles, `font-bold` for section titles, `font-semibold`
  for labels and `font-medium` for text.
- Large figures use Plus Jakarta Sans with `tabular-nums`, because Ysabeau's figures drop
  below the line.

## 3. Page width and spacing

- `<Container>` sets the page width and side padding. Don't use Tailwind's `container`: it
  snaps between sizes and lines up with nothing else.
- Spacing steps: 8, 12, 16, 24, 32, 48 and 80 px (`2`, `3`, `4`, `6`, `8`, `12`, `20`).

## 4. Corners

| Token | Size | Use it for |
|---|---|---|
| `rounded-control` | 12 px | buttons and inputs |
| `rounded-card` | 16 px | cards and panels |
| `rounded-modal` | 24 px | dialogs and the sign-in card |
| `rounded-full` | | badges and round buttons |

## 5. Borders and shadows

Cards are separated by a border, not a shadow. Only something that floats over the page, such
as a dialog or a dropdown, has a shadow (`shadow-2xl`). The public pages' navbar is the one
see-through surface (`.nav-material`).

## 6. Motion

- Colour changes take 300 ms (`transition-colors`). Buttons don't lift or glow under the
  cursor, and shrink slightly while pressed.
- Everything that moves must stop, or change at once, with `prefers-reduced-motion`.
- On phones the answers sheet follows the finger and settles on a spring with no bounce
  (`sheetSnap.js`).

## 7. Buttons

Use `<Button>`, or `<IconButton>` for an icon alone. A raw `<button>` in a page is a lint
warning.

| Variant | Use it for |
|---|---|
| `primary` | the page's one main action |
| `secondary` | an outlined alternative in blue |
| `neutral` | a plain outlined action |
| `danger` | deleting or stopping |
| `plain` | a small text action in a list |

Sizes are `md` (the default) and `sm`. `className` is for layout only.

## 8. Form fields

Use `<Input>`. It has a visible label, a recessed background, a blue focus ring, and an error
state.

### 8a. Checkbox and radio

Use `<Checkbox>` and `<Radio>`, never a raw input. A raw one shrinks when its label wraps onto
two lines, so two boxes with the same classes end up different sizes. The same goes for any
fixed-size element beside text that can wrap: give it `shrink-0`.

## 9. Annotation screen

- **Layout.** From 1024 px wide with a mouse, the page has the photo, the answers under it and
  the questions beside it. On a smaller screen, and on every phone and tablet, the photo fills
  the screen and the answers sit in a sheet that is pulled up (`useAnnotateLayout`).
- **Box colours.** Dashed amber is a suggestion still to decide, solid amber is an answered
  suggestion, and green is a box the person drew. The chips under the photo match.
- **Canvas.** The photo and the boxes are two canvases stacked exactly on top of each other.
  Never give either one a border, padding or outline, or boxes are stored in the wrong place.
- **Touch.** Every button is at least 44 px tall, text is at least 12 px, and inputs are 16 px
  so iOS does not zoom in. The wording says "tap", not "click".
- **Scrolling.** On a phone only the sheet scrolls. Don't call `scrollIntoView` there, because
  it also moves the photo.
- **Preview.** The landing page's preview is drawn from the same components, so a change to
  the tool shows there too. It finds the controls by `data-control` and `data-scene-option`,
  so keep those attributes.

## 10. Icons

The icons are in `src/ui/icons`. They take the colour of the text around them. Use one only
where the label can't do the job alone, never as decoration beside a heading or as a list
bullet, and don't use emoji as icons.
