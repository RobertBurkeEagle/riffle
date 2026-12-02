# Progress

Resume from the first unchecked item if context is lost. Update after each area.

## Meta
- [x] Create output dirs (`docs/codebase-map/`, `02-features/`)
- [x] ASSUMPTIONS.md started
- [x] 00-inventory.md complete
- [x] README.md index
- [x] 01-architecture.md
- [x] 03-data-model.md
- [x] 04-dependencies.md
- [x] 05-integrations.md
- [x] 06-findings.md
- [x] 07-ai-change-guide.md
- [x] Verification pass (inventory ↔ docs)

## Inventory areas (checklist → later docs must cover)
- [x] Root configs & product docs (`package.json`, README, PRODUCT, DESIGN, .env*, .gitignore, ideas, xlsx, eng.traineddata)
- [x] App shell HTML (`riffle_web_app.html`)
- [x] CSS (`css/corridor.css`)
- [x] Fonts (`fonts/*`)
- [x] Assets (`assets/*`)
- [x] Vendor (`vendor/*`)
- [x] Backend server (`backend/assistant-server.js`)
- [x] Backend legacy (`backend/chords.js`, `state.js`, `store.js`)
- [x] `src/app.js` orchestration
- [x] `src/storage/profile-store.js`
- [x] Domain: skill-check, roadmap, corridor-map, exercises
- [x] Domain: lesson-player, practice-runner, transpose, learning-prompt
- [x] Domain: chord-catalog, library, extract-scan, extract-text, assistant
- [x] UI: chord-diagram, practice-stage, sheet-page-editor
- [x] Tests (`tests/unit/*`)
- [x] Specs 001–004 + specs README
- [x] Spec Kit (`.specify/`, `.cursor/commands/`)
- [x] Impeccable design tooling (`.impeccable/`)

## Features (02-features/)
- [x] auth-profiles
- [x] skill-check-onboarding
- [x] roadmap-lessons
- [x] corridor-dashboard
- [x] practice-room
- [x] chord-bank-finder
- [x] library-sheets
- [x] chord-extraction
- [x] learning-prompt
- [x] ai-assistant
- [x] preferences-backup
- [x] shell-navigation

## Audit
- [x] Findings collected during passes
- [x] Prioritized refactor plan

## Verification notes
- `npm test`: 67 pass / 0 fail (map session).
- Coverage tables in `README.md` close inventory paths that are process-only (specs plans/tasks, Spec Kit templates/commands, Impeccable JSON/PNG trees).
- Confirmed legacy: `backend/{chords,state,store}.js` unused by entry (A-001).
- Confirmed `dayCount` never increments (A-011 / DEAD-005).
