# Design QA report

17 Dec 2026. Real screenshots of the static build with the local API in demo mode (synthetic data), headless Chrome.
Widths 375/390/393/402/430 (core tabs), 390 for every screen, Hebrew and English, dark (light at 390 for Today, Log, Progress).
Files: `design/screenshots/<lang>-<scheme>-<width>-<screen>.png` (78), side-by-sides in `design/comparisons/`, raw checks in `design/screenshots/report.json`.

**Automated checks:** no horizontal overflow on any of the 78 captures. Every link and button is at least 32 px; the only smaller hits are native `<input>` controls (the checkbox in Profile).

Scores use the brief's internal rubric (layout 25, typography 15, spacing 15, minimalism 15, brand 10, mobile 10, accessibility 5, interaction 5). They are an honest self-assessment against the references, not a measured pixel match. Generated references are not exact targets.

| Screen | Reference | Score | Main deductions |
|---|---|---|---|
| Today `/` | A-today | 92 | Demo banner pushes content down (only in demo). Real data shows one session on this day vs two in the reference. Fuel macros sit under the tab bar until scrolled. |
| Train `/train/` | B-train | 93 | Sessions are flat rows, not the reference's grouped cards (intentional per §08). "Adjust today" chips add a second block. |
| Session `/train/session` | A-strength | 90 | Demo day is a run, so the strength layout (numbered list) is only visible on lift days. "Start Workout" hidden while manual entry is off; replaced by "record on Garmin". |
| Activity `/train/activity` | — (derived) | 93 | Dense second stats row for runs. |
| Log `/log/` | B-fuel | 91 | No Today/Plan segmented control (no plan view yet). Proposed-targets banner is a box. |
| Progress `/progress/` | B-progress | 92 | Goals section precedes the main trend; charts have no area fill (kept flat on purpose). |
| Records, Weekly | — (derived) | 93 | Long Hebrew labels shortened after the first pass. |
| Coaches `/coaches/` | B-coaches | 94 | Coach names Pace/Atlas/Fuel/Reset per master prompt §23 instead of "Running Coach" etc. |
| Chat `/coaches/chat` | B-chat | 88 | Without an AI key the screen shows an explanation and an inactive composer; the message bubbles can't be compared. |
| Integrations `/devices/` | B-integrations | 93 | No brand logos (trademarks; thin line icons instead). Statuses are real, not "Connected" placeholders. |
| Profile `/profile/` | A-profile | 88 | Profile is a long settings form below the native-list header rows; the reference is list-only. |
| The Grill `/onboarding/` | — | 92 | Large empty area below a one-line question. |

**Fixed during QA:** banner and segmented control spacing, Grill step counter bidi ("1 11 מתוך"), tap targets for the wordmark and section links, sleep shown as `6:30 h`, readiness score in accent with a pulse mark inside a larger ring, record labels wrapping, calories without thousands separators, MyFitnessPal date shown as ISO.

**Not verified:** a real iPhone (Safari, safe areas with the home indicator, Dynamic Type), screen readers (VoiceOver), and the signed-in production view with real data.

**Functional:** 60 automated tests pass; typecheck and both builds pass.
