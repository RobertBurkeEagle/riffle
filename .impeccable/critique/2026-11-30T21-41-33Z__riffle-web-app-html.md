---
target: riffle_web_app.html
total_score: 21
max_score: 40
na_heuristics: 
p0_count: 2
p1_count: 2
target_identity: "file:C:\\Users\\rober\\Documents\\Cursor\\Repos\\riffle\\riffle_web_app.html"
target_fingerprint: "sha256:c5e85dd435b9897c4c683e5ff10a97cf494ddfa6d82a94049192d9ccbd56a796"
target_path: "C:\\Users\\rober\\Documents\\Cursor\\Repos\\riffle\\riffle_web_app.html"
timestamp: 2026-11-30T21-41-33Z
slug: riffle-web-app-html
closed: true
---
# Critique: riffle_web_app.html

Method: dual-agent (A: design review · B: detector/browser)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | Hero says finish skill check while Progress shows Advanced; "Ready to practice" overclaims empty corridor |
| 2 | Match System / Real World | 2 | Guitar language fine; railroad/Central Station + Partner A / spec 002 leak |
| 3 | User Control and Freedom | 3 | Cancel/Back exist; skill-check modal weak escape (no Skip/Close) |
| 4 | Consistency and Standards | 1 | Two-Accent Rule broken: Overview amber CTAs vs sea-glass primaries elsewhere |
| 5 | Error Prevention | 2 | Guest path exists but limited persistence under-warned; duplicate Open/View Roadmap |
| 6 | Recognition Rather Than Recall | 3 | Map legend + callout + rail labels; empty map still demands metaphor recall |
| 7 | Flexibility and Efficiency | 2 | Pan/zoom + drills help; empty state forces Roadmap detour; mobile nav blocks |
| 8 | Aesthetic and Minimalist Design | 2 | Overview strip + twin CTAs + clock compete; Practice Start/Complete/Log equal weight |
| 9 | Error Recovery | 2 | Empty copy exists; recovery path muddy; Library empty points to specs |
| 10 | Help and Documentation | 2 | Inline hints OK; first-run metaphor unexplained; 9-step skill check unexplained length |
| **Total** | | **21/40** | **Acceptable** |

## Design Specificity Verdict

**LLM assessment:** Overview is authored Hearth Corridor (limestone, Gemunu "PRACTICE CONTINUES", lamp-amber CTA, interactive SVG Central Station). Secondary Operate views collapse into ivory cards + teal primaries — category-interchangeable SaaS chrome. Continuity is claimed in copy more than proven in empty-state behavior.

**Deterministic scan:** 14 CLI findings on riffle_web_app.html (exit 2): low-contrast×1 (#5a7a4e on #e4ddd2, 3.6:1), cramped-padding×6, design-system-color×1 (#5A7A4E undocumented), nested-cards×4, repeating-stripes-gradient×1, em-dash-overuse×1. Likely false positives: cramped-padding on layout wrappers; cream-palette/repeating-stripes against intentional limestone world; design-system-color as doc drift.

**Visual overlays:** Injection succeeded (live-server port 8400); overlay DOM showed cream-palette, repeating-stripes-gradient, nested-cards on Overview/Practice/Library. [Human] tab labeling unsupported by browser tools. CDP console stream empty; evidence from overlay DOM + detect API.

## Overall Impression

Overview proves the world can be product-specific. Operate continuity — the actual product job — fails the empty-corridor primary path via contradictory copy, duplicate CTAs, mobile nav collision, and accent inconsistency. Biggest opportunity: one honest amber path from empty Overview to "what's next."

## What's Working

1. **Overview signature map** — SVG Central Station, dashed genre preview routes, legend, amber hub ring, pan/zoom/Reset, callout New roadmap.
2. **Brand + type on Overview** — Gemunu display, Sofia Condensed UI, limestone/ivory/walnut, sea-glass active rail inset.
3. **Practice Room chord stage** — Large progression + beat chips; readable practice focus once arrived.

## Priority Issues

### [P0] Continuity copy lies on empty Overview
- **What:** Hero subcopy "Finish the skill check…" and CTA Open Roadmap even when skill is Advanced; twin View Roadmap duplicates the job.
- **Why it matters:** Breaks primary Operate job — know what's next → Resume/Open lesson.
- **Fix:** Branch on skillCheckDone + roadmap: incomplete skill → Continue skill check; skill done, no line → Build your first line; has next → Resume Practice. Demote/remove duplicate.
- **Suggested command:** /impeccable clarify

### [P0] Mobile Operate chrome (~≤900px)
- **What:** Rail wrap nav ~273–322px tall; guest footer hidden; nav can intercept map/roadmap clicks.
- **Why it matters:** Primary path and guest-risk signal vanish on phone/stand viewports.
- **Fix:** Compact horizontal or bottom nav; persistent Guest · local only chip; keep CTAs clear of nav hit-testing.
- **Suggested command:** /impeccable adapt

### [P1] Two-Accent Rule abandoned off-Overview
- **What:** Practice Start, Auth Sign in, Skill Next, Roadmap New roadmap, intake Generate line use sea-glass fills instead of lamp amber.
- **Why it matters:** "Go" is unteachable; Overview amber feels accidental.
- **Fix:** All primary commits → .btn-primary (amber + ink-deep); sea-glass for nav/focus/path only.
- **Suggested command:** /impeccable colorize

### [P1] Guest high-stakes under-communicated
- **What:** Operate shows Guest (local) only in rail footer (mobile-hidden); PRODUCT requires limited-persistence communication.
- **Why it matters:** Continuity anxiety is the emotional risk of the product.
- **Fix:** Persistent non-blocking chip/banner: Guest progress stays on this device + Create profile link.
- **Suggested command:** /impeccable harden

### [P2] Empty / stub surfaces speak engineering
- **What:** Library Partner A / spec 002; Overview notes about future mic; Progress/Library strip noise before a line exists.
- **Why it matters:** Extraneous load; dilutes railroad story.
- **Fix:** User-facing empty states only; collapse strip until real progress exists.
- **Suggested command:** /impeccable distill

## Persona Red Flags

**Alex (Power User):** Duplicate Open/View Roadmap; empty map forces Roadmap detour; Practice Start teal not amber; mobile nav steals viewport/intercepts actions.

**Jordan (First-Timer):** PRACTICE CONTINUES with nothing to continue; railroad jargon without hero legend; 9-step skill check no skip; Library Partner A/spec 002; drills compete with skill-check narrative.

**Sam (Accessibility-Dependent):** Mobile guest identity hidden; empty dashed map low-information; inconsistent teal vs amber primaries; small map labels; skill-check dialog no dismiss — keyboard trap in 9-step tunnel.

**Returning home guitarist:** Wants Resume Practice; gets Open Roadmap + stale skill-check copy; Ready to practice + clock imply session-ready with zero stations; Guest easy to miss; short session needs one amber control.

## Minor Observations

- Auth card sparse limestone; guitar Lucide mark not corridor-specific
- Roadmap duplicates Overview map without callout panel
- Practice Complete / Log only equal weight beside Start
- Document title still marketing ("Professional Guitar Learning")
- Motion + prefers-reduced-motion craft on Overview is solid
- Detector low-contrast on #5A7A4E moss-like green — real a11y risk if used as body text on limestone
- nested-cards hits on map-callout / practice-stage / library — partially structural; distill/layout may flatten

## Cognitive Load

6/8 checklist failures (high). Decision points >4 options: empty Overview CTAs+drills+map; genre chips×5; Practice mode/difficulty/transpose/Start cluster.

## Emotional Journey

Visual peak on Overview map; valley on empty corridor + contradictory coaching + guest under-warn; skill check calm but gatey; session end via Practice drills bypasses continuity narrative.

## Questions to Consider

1. If the only honest empty-state CTA is Build your first line, why is the headline still Practice continues?
2. Should the corridor ship as signature if empty-state stations never teach lock/next/complete?
3. Is sea-glass-as-primary leftover app-accent habit that invalidated the Two-Accent Rule?
4. Is a 9-step skill check compatible with 15-minute continuity-first sessions?
