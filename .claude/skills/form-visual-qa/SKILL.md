---
name: form-visual-qa
description: Run FORM locally in demo mode, capture real screenshots at all widths and languages, compare, correct, repeat.
---

# Visual QA loop

1. `npm run api` (local API, PGlite, demo data seeded) in one terminal.
2. Build the static app for `/form`: set `NEXT_PUBLIC_BASE_PATH=/form` and `NEXT_PUBLIC_API_URL=http://localhost:8787`, run `npm run build`, serve `out/` at `http://localhost:3100/form/`.
3. Capture with Playwright (headless Chrome): for each lang (he, en) set `localStorage.form_mode = "demo"` and `form_locale`, POST `/locale` with `x-form-mode: demo`; for widths 375/390/393/402/430 and dark (+ light at 390) screenshot every route full-page to `design/screenshots/<lang>-<scheme>-<width>-<screen>.png`. Record horizontal overflow and tap targets < 32 px.
4. Build side-by-sides with the references into `design/comparisons/`.
5. Look at every image. Fix, rebuild, recapture. Never edit baselines to hide a failure.
6. Update `docs/DESIGN_QA_REPORT.md`.
