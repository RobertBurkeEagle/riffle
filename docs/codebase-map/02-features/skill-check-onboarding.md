# Feature: Skill check & onboarding

## Purpose

Place the learner (beginner/intermediate/advanced), capture genres, known songs, and learning focus before generating roadmaps.

## Sub-features

- Six scored skill questions (`SKILL_QUESTIONS`)
- Intake wizard steps: genres, songs, focus (`WIZARD_INTAKE_STEPS`)
- Finish writes profile + may trigger roadmap generation path
- Rerun from preferences

## Files involved

| File | Role |
|------|------|
| `src/domain/skill-check.js:1-124` | Questions, scoring, parseKnownSongs, normalizeFocus |
| `src/app.js:111`, `366-543` | Wizard UI state + `renderSkillCheckStep` / `finishSkillWizard` |
| `riffle_web_app.html` | `#skill-check-modal` markup |
| `tests/unit/skill-check.test.js` | Unit coverage |
| `specs/001-core-learning-loop/spec.md` | Spec |

## Data flow

```mermaid
flowchart LR
  Q[Skill questions] --> Score[skillLevelFromScore]
  Score --> Intake[genres / songs / focus]
  Intake --> Profile[currentUser fields]
  Profile --> Persist[persistCurrentUser]
  Persist --> Prompt[schedulePromptRefresh]
```

## Inputs / outputs

- **In:** option scores 0–2 per question; genre checkboxes; free-text songs; focus id.
- **Out:** `skillLevel`, `genres`, `knownSongs`, `learningFocus`, `skillCheckDone: true` (`src/app.js:502+` finish path; `skill-check.js:87-91` thresholds 0–4 / 5–8 / 9+).

## Dependencies

- Auth (`enterApp` opens check if `!skillCheckDone` — `src/app.js:340`)
- Roadmap generation (uses skill + genres)
- Learning prompt (hash includes skill/genres/focus)

## Known issues

- Spec `data-model.md` still documents old 3-question thresholds (`specs/001-core-learning-loop/data-model.md:42`) while code uses 6 questions / max 12 (`skill-check.js:79-91`) — **spec drift** (PAT-001).
