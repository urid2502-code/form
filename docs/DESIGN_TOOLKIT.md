# Design toolkit

Brief §02–§03. Verified 17 Dec 2026 against each repository's default branch. **Nothing third-party is installed in this repo yet**: the commands are candidates. Install project-scoped, pin the commit below, and install only one design-review skill.

## External (verified, not installed)
| Tool | Repo @ pinned commit | Path | License | Notes and risks |
|---|---|---|---|---|
| Frontend Design | anthropics/skills @ `c82f95bc9d46` | `skills/frontend-design/SKILL.md` | Apache-2.0 | Guidance only |
| Webapp Testing | anthropics/skills @ `c82f95bc9d46` | `skills/webapp-testing/SKILL.md` | Apache-2.0 | Runs Python scripts and servers. Overlaps with our Playwright capture. |
| Playwright MCP | microsoft/playwright-mcp @ `5b6f4fc2ab04`, npm `@playwright/mcp@0.0.87` | MCP server | Apache-2.0 | Browser automation; not a security boundary |
| Playwright Design Review | NimblePros/claude-plugins @ `2821356b3be0` | `plugins/playwright-testing/skills/playwright-design-review/SKILL.md` | **none found** | Can create GitHub issues. Prefer the alternative because of the license. |
| Design Review (alternative, chosen) | AslanMazhidov/design-review-skill @ `2d94565243e9` | `SKILL.md` | MIT | Needs Playwright MCP |
| Impeccable | pbakaus/impeccable @ `476a2f7f355f` | `.agents/skills/impeccable/SKILL.md` | Apache-2.0 | **Installs session/edit/stop hooks**: review hooks before enabling |
| UI/UX Pro Max | nextlevelbuilder/ui-ux-pro-max-skill @ `b8120d26abb9` | `.claude/skills/ui-ux-pro-max/SKILL.md` | MIT | Runs Python search scripts |
| Emil Design Eng | emilkowalski/skills @ `2f93ed7588b9` | `skills/emil-design-eng/SKILL.md` (+ apple-design, mobile-native, review-animations, break-ui) | MIT | Guidance only |
| Web Design Guidelines | vercel-labs/agent-skills @ `18e8440f8e9e` | `skills/web-design-guidelines/SKILL.md` | MIT | Bundled rules, no network |
| Baseline UI | **ibelick/skills** @ `9cbc21ecaadc` (not ui-skills) | `skills/baseline-ui/SKILL.md` | MIT | The brief's repo moved |
| iOS Platform Design | ehmo/platform-design-skills @ `38dad6e1e3c7` | `skills/ios/SKILL.md` | MIT | Only for a native stack; not used (web app) |
| Taste Skill (optional) | Leonxlnx/taste-skill @ `952435f63ace` | `skills/taste-skill/SKILL.md` | MIT | **Stop hook**, network photo downloads. Conflicts with our "no imagery" rule: skip. |

`npx skills` is the `skills` npm CLI v1.11.0 (vercel-labs/skills).

## Project-specific (in this repo)
`.claude/skills/`: `form-design-system`, `form-reference-fidelity`, `form-mobile-ux`, `form-visual-qa`, `form-anti-clutter`.
`.claude/agents/`: design-director, reference-implementation-engineer, mobile-ux-engineer, visual-qa-reviewer, accessibility-reviewer, design-simplification-reviewer. These are development helpers, not runtime coaches.

## Conflicts
Generative "taste" skills that add imagery, gradients or motion lose to `docs/DESIGN_SYSTEM.md` and the master prompt §78.
