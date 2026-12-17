---
name: form-design-system
description: FORM's tokens, navigation and components. Use before any UI change in this repo.
---

# FORM design system

1. Read `docs/DESIGN_SYSTEM.md` and the token block at the top of `app/globals.css`. Use tokens, never raw colours.
2. Navigation is fixed: five tabs (Today, Train, Log, Progress, Coaches) in `components/TabBar.tsx`. Profile and notifications live in `components/AppHeader.tsx`. Never add a sixth tab; secondary screens hang off a tab (research under Coaches, records under Progress, integrations under Profile).
3. Build screens from `components/ui.tsx`: `Section`, `Row`, `Segmented`, `Ring`, `Bar`, `LineChart`, `Back`. A new primitive goes in `ui.tsx` and `globals.css`, not inline in a page.
4. Icons come from `components/icons.tsx` (1.5 stroke, 24 grid). Add new ones there in the same style.
5. Every string goes in `lib/i18n.ts` in both `en` and `he`. Numbers inside Hebrew text get a bidi isolate.
6. Accent only for active nav, key values, primary actions, progress.
