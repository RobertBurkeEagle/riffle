# Riffle codebase map

**Riffle** is a local-first web app for continuous guitar practice: device profiles, skill/genre placement, multi-line roadmaps with a corridor hub map, lesson drills, a metronome practice room, a personal sheet library that extracts chords into a chord bank, a template learning prompt, and an optional Grok-powered assistant proxied by a small Node static/API server.

This folder is a **read-only audit artifact** (source was not modified). Use it before refactors or AI edits.

## Documents

| Doc | Description |
|-----|-------------|
| [00-inventory.md](./00-inventory.md) | Every inventoried file/dir with one-line purpose |
| [01-architecture.md](./01-architecture.md) | Stack, entry points, layers, Mermaid overview |
| [02-features/](./02-features/) | Per-feature maps (see below) |
| [03-data-model.md](./03-data-model.md) | Entities, ER diagram, read/write sites |
| [04-dependencies.md](./04-dependencies.md) | Internal graph, packages, circularity |
| [05-integrations.md](./05-integrations.md) | APIs, CDNs, env vars, platform APIs |
| [06-findings.md](./06-findings.md) | Quality audit + prioritized refactor batches |
| [07-ai-change-guide.md](./07-ai-change-guide.md) | Where to edit, conventions, fragile files |
| [ASSUMPTIONS.md](./ASSUMPTIONS.md) | Ambiguity decisions made unattended |
| [PROGRESS.md](./PROGRESS.md) | Checklist (should be fully checked when done) |

## Features (`02-features/`)

| Feature | File |
|---------|------|
| Shell & navigation | [shell-navigation.md](./02-features/shell-navigation.md) |
| Auth & profiles | [auth-profiles.md](./02-features/auth-profiles.md) |
| Skill check & onboarding | [skill-check-onboarding.md](./02-features/skill-check-onboarding.md) |
| Roadmaps & lessons | [roadmap-lessons.md](./02-features/roadmap-lessons.md) |
| Corridor dashboard & map | [corridor-dashboard.md](./02-features/corridor-dashboard.md) |
| Practice room | [practice-room.md](./02-features/practice-room.md) |
| Chord bank & finder | [chord-bank-finder.md](./02-features/chord-bank-finder.md) |
| Library / sheets | [library-sheets.md](./02-features/library-sheets.md) |
| Chord extraction | [chord-extraction.md](./02-features/chord-extraction.md) |
| Learning prompt | [learning-prompt.md](./02-features/learning-prompt.md) |
| AI assistant | [ai-assistant.md](./02-features/ai-assistant.md) |
| Preferences & backup | [preferences-backup.md](./02-features/preferences-backup.md) |

## Dead / orphaned (explicit)

Referenced in inventory + findings; not part of active runtime graph:

- ~~`backend/chords.js`, `backend/state.js`, `backend/store.js`~~ — **removed** in cleanup (DEAD-001 / A-001)
- ~~`eng.traineddata`~~ — **removed** (DEAD-002); CDN Tesseract remains
- `riffle-features.xlsx`, `ideas.txt` — planning scratch (inventory)
- Remediation log: [CLEANUP-PROGRESS.md](./CLEANUP-PROGRESS.md)
- `.impeccable/**`, `.specify/**`, `.cursor/commands/**`, `specs/**` — process/design (non-runtime)
- `package.json` `playwright` — unused by unit tests (DEAD-003)

## Verification summary

- Inventory entries are cited from architecture, features, data model, dependencies, integrations, findings, and/or the coverage tables below.
- Unit tests at map time: **67 passed** (`npm test`).
- Highest-priority fixes: Batch A in [06-findings.md](./06-findings.md) (XSS escape, hash stripping, API exposure, delete legacy).

## Inventory coverage (definition of done)

Every path from [00-inventory.md](./00-inventory.md) is mapped here to at least one other doc.

### Runtime product

| Inventory paths | Covered in |
|-----------------|------------|
| `package.json`, `README.md`, `PRODUCT.md`, `DESIGN.md`, `.gitignore`, `.env.example`, `.env` | `01-architecture.md`, `05-integrations.md`, `07-ai-change-guide.md` |
| `ideas.txt`, `riffle-features.xlsx` | This README dead/orphan; `specs/README.md` via product process |
| `eng.traineddata` | `02-features/chord-extraction.md`, `06-findings.md` DEAD-002 |
| `riffle_web_app.html` | All feature docs + `01-architecture.md` |
| `css/corridor.css` | `shell-navigation`, `corridor-dashboard`, `01-architecture` |
| `fonts/GemunuLibre-Variable.ttf`, `fonts/SofiaSansCondensed-Variable.ttf` | `shell-navigation.md`, `01-architecture.md` (fonts/) |
| `assets/corridor-map.png` | `corridor-dashboard.md` |
| `vendor/tailwindcss.js`, `vendor/lucide.min.js` | `01-architecture.md`, `04-dependencies.md` |
| `backend/assistant-server.js` | `01-architecture`, `05-integrations`, `ai-assistant`, `chord-extraction` |
| `backend/chords.js`, `state.js`, `store.js` | `06-findings` DEAD-001, `04-dependencies`, A-001 |
| `src/app.js` | Every feature doc + SPAG-001 |
| `src/storage/profile-store.js` | `auth-profiles`, `03-data-model`, TEST-001 |
| `src/domain/*` (all 13 modules) | Matching feature docs + `04-dependencies` |
| `src/ui/*` (3 modules) | practice-room, chord-bank-finder, library-sheets |
| `tests/unit/*.test.js` (12 files) | `04-dependencies.md` test mapping table |

### Specs & Spec Kit

| Inventory paths | Covered in |
|-----------------|------------|
| `specs/README.md` | `01-architecture`, this README |
| `specs/001-core-learning-loop/spec.md`, `data-model.md`, `contracts/profile-store.md` | `03-data-model`, auth/skill/roadmap/practice features, PAT-* |
| `specs/001-core-learning-loop/plan.md`, `tasks.md`, `research.md`, `quickstart.md`, `gap-inventory.md`, `partner-b-acceptance.md`, `checklists/requirements.md` | Process docs — indexed here; content owns 001 planning (non-runtime) |
| `specs/002-library-chord-bank/spec.md`, `data-model.md`, `contracts/library-api.md` | library-sheets, chord-extraction, chord-bank-finder, `03-data-model` |
| `specs/002-library-chord-bank/plan.md`, `tasks.md`, `research.md`, `quickstart.md`, `checklists/requirements.md` | Process — indexed here |
| `specs/003-adaptive-ai-coach/spec.md`, `tasks.md`, `checklists/requirements.md` | `learning-prompt.md`, `ai-assistant.md` |
| `specs/004-mic-interactive-practice/spec.md`, `tasks.md`, `checklists/requirements.md` | `practice-room.md`, DEAD-004 |
| `.specify/memory/constitution.md` | `07-ai-change-guide.md`, root README / specs README |
| `.specify/templates/*.md` (4 templates) | Process — indexed here; used by Spec Kit commands |
| `.cursor/commands/speckit-constitution.md`, `speckit-specify.md`, `speckit-plan.md`, `speckit-tasks.md`, `speckit-implement.md` | Process — indexed here; `01-architecture` Spec Kit mention |

### Impeccable tooling

| Inventory paths | Covered in |
|-----------------|------------|
| `.impeccable/config.json`, `design.json`, `decision-payload.json`, `comp-round-payload.json`, `detect-hearth.json`, `audit-detect*.json` | A-003 / A-013; design tooling (non-runtime) indexed here |
| `.impeccable/briefs/riffle-shell.md`, `surfaces/riffle-web-app-html.md`, `critique/*.md` | Indexed here; informs `DESIGN.md` / shell visuals |
| `.impeccable/build/**`, `mocks/**`, `review/**`, `live/**` | Indexed here as design artifacts; `04-dependencies` notes Playwright + review `.mjs` |

### Excluded by rules (not product inventory debt)

`node_modules/`, `package-lock.json`, `.git/`, `docs/codebase-map/**` — see `00-inventory.md` exclusions.
