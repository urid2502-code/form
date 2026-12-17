# Design system

Source of truth: `app/globals.css` (tokens first, then primitives). Spec: master prompt §06–§15 and the design-engineering brief §04. References: `design/references/`.

## Principles
- Flat sections, thin dividers and whitespace instead of cards. No nested cards, gradients, glow or decorative motion.
- Accent (`--accent`) only for active navigation, key values, primary actions and progress.
- Every number in a Hebrew sentence is wrapped in a bidi isolate (`.ltr` or U+2068/U+2069).
- Colour never carries meaning alone: deltas always show a sign and unit.

## Tokens (dark, the default)
| Token | Value | Use |
|---|---|---|
| `--bg` | #0C0C0C | page |
| `--surface` / `--surface-2` / `--elevated` | #151515 / #1B1B1B / #222222 | icon tiles, inputs, sheets |
| `--text` / `--text-2` / `--muted` | #F5F5F5 / #A3A3A3 / #858585 | primary, secondary, labels |
| `--accent` / `--accent-pressed` / `--accent-subtle` | #75C9EF / #56B7E3 / #14242C | see above |
| `--divider` / `--border` | #242424 / #303030 | rows, outlines |
| `--success` / `--warning` / `--error` | #72B89B / #D6AD72 / #E27C7C | status, always with text |

Light mode (`prefers-color-scheme: light`) uses the same names with darker accent (#0E7DB0) for contrast. Old variable names (`--ink`, `--bad`, …) are aliases.

## Type, spacing, radii
- System font (SF Pro on Apple devices), tabular numerals for values.
- Sizes: metric 48, title 28, section 19, body 16, secondary 14, label 12, nav 10.5 (px).
- Spacing `--s1`…`--s8` = 4, 8, 12, 16, 20, 24, 32, 40. Page padding 20. Sections 32 apart.
- Radii: controls 10, surfaces 14, grouped 18. Touch targets at least 44×44.

## Components (`components/`)
| Component | Notes |
|---|---|
| `AppHeader` | `form.` wordmark (leading), bell with alert dot, avatar initial (trailing) |
| `TabBar` | Exactly five tabs: Today, Train, Log, Progress, Coaches. Floating capsule, translucent blur. Hidden on login, The Grill, workout player and chat. |
| `ui.tsx` | `Section`, `Row` (icon, kind, title, subtitle, trailing value, chevron), `Segmented`, `Ring` (with centre mark), `Bar`, `LineChart` (honest min/max scale, inverted for pace), `Back`, formatters |
| `Wordmark` | Lowercase italic `form` + ice-blue dot, live text (scales, no image) |
| `icons.tsx` | Thin 1.5-stroke line icons, 24 px grid |

Screen patterns: title header → optional segmented control → sections of flat rows. Advanced data sits behind a row or a `details.disclosure` (e.g. Garmin metrics on the activity screen).

## Motion and accessibility
150–250 ms transitions; none when `prefers-reduced-motion`. Blur is removed with `prefers-reduced-transparency`. Logical CSS properties throughout for RTL; chevrons and back arrows mirror in RTL.
