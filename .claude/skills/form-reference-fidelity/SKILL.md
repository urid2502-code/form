---
name: form-reference-fidelity
description: Compare a FORM screen with the approved references (geometry, typography, spacing) and correct it.
---

# Reference fidelity

1. References: `design/references/source/` (originals) and `design/references/screens/` (cropped per screen). Map in `design/references/manifest.json`.
2. Master prompt labels win over reference labels (tabs are Today/Train/Log/Progress/Coaches, not Home/Fuel/You). Never copy phone frames, status bars, marketing backgrounds, photos or the "Connected" states shown in reference B.
3. Capture the real screen (see `form-visual-qa`) at 390 px, dark, the same language as the reference.
4. Compare: hierarchy order, title size, metric size, row height, icon tile size, padding (20), section gaps (24–32), divider weight, accent use.
5. Fix in tokens/primitives first, page code last. Re-capture and update `design/comparisons/`.
6. Record score and remaining deviations in `docs/DESIGN_QA_REPORT.md` (rubric: layout 25, typography 15, spacing 15, minimalism 15, brand 10, mobile 10, a11y 5, interaction 5).
