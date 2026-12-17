---
name: form-mobile-ux
description: Mobile checks for FORM - safe areas, keyboard, RTL, touch targets, reduced motion/transparency.
---

# Mobile UX

- Widths 375, 390, 393, 402, 430. No horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`).
- Touch targets ≥ 44×44 (links in section heads included). Inputs ≥ 16 px font so iOS doesn't zoom.
- Bottom content clears the floating tab bar (`--tabbar-h` + safe-area inset). Fixed composers use `env(safe-area-inset-bottom)`.
- Hebrew is default and RTL: logical properties only (`margin-inline-start`, `inset-inline`), chevrons mirror, numbers isolated.
- Respect `prefers-reduced-motion` and `prefers-reduced-transparency` (both handled in `globals.css`).
- No hover-only affordances. Disclosure uses `<details>` or `aria-expanded` buttons.
