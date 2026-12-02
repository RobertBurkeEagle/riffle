# 00 — Inventory

Complete file list (excluding `node_modules/`, `.git/`, lockfiles, and this `docs/codebase-map/` output). One-line purpose per file. Every entry must be covered by a later doc or listed as dead/orphaned in verification.

## Root

| Path | Purpose |
|------|---------|
| `package.json` | npm package: ES modules; scripts `start` → assistant server, `test` → node:test unit suite; declares `playwright` as only (dev) dependency. |
| `README.md` | Project overview, Spec Kit pointers, run instructions, account continuity notes. |
| `PRODUCT.md` | Impeccable product schema: users, purpose, positioning, constraints, brand. |
| `DESIGN.md` | Design tokens / Hearth Corridor visual system (colors, typography, surfaces). |
| `.env.example` | Documents `XAI_API_KEY`, optional `XAI_BASE_URL` / `XAI_MODEL`. |
| `.env` | Local secrets (gitignored); loaded by `backend/assistant-server.js`. **Not committed; do not cite contents.** |
| `.gitignore` | Ignores OS/editor junk and `.env` / `.env.*` (keeps `.env.example`). |
| `ideas.txt` | Product brainstorm scratchpad (Spec Kit source). |
| `riffle-features.xlsx` | Spreadsheet feature planning artifact (non-runtime). |
| `eng.traineddata` | Tesseract English traineddata blob at repo root (OCR asset; usage via CDN Tesseract unverified for this path). |
| `riffle_web_app.html` | App shell: markup for auth, views, modals, assistant; loads Tailwind/Lucide/PDF.js/Tesseract + `src/app.js`. |

## App shell & presentation

| Path | Purpose |
|------|---------|
| `css/corridor.css` | Corridor/Hearth UI styles (shell, map, practice, sheets, assistant). |
| `fonts/GemunuLibre-Variable.ttf` | Display/serif brand font. |
| `fonts/SofiaSansCondensed-Variable.ttf` | UI sans/condensed font. |
| `assets/corridor-map.png` | Corridor map plate / decorative map imagery. |
| `vendor/tailwindcss.js` | Vendored Tailwind browser build (CDN-style, local). |
| `vendor/lucide.min.js` | Vendored Lucide icons browser build. |

## Backend

| Path | Purpose |
|------|---------|
| `backend/assistant-server.js` | **Active** Node HTTP server: static file serve + `/api/assistant/chat` + `/api/assistant/extract-chords` (xAI proxy). |
| `backend/chords.js` | **Legacy** browser chord OCR/PDF extract (ported into `src/domain/extract-*`); unused by current entry. |
| `backend/state.js` | **Legacy** in-memory workspace state + seed documents; unused by current entry. |
| `backend/store.js` | **Legacy** IndexedDB workspace persist for old state; unused by current entry. |

## `src/` — orchestration

| Path | Purpose |
|------|---------|
| `src/app.js` | Monolithic UI controller: auth, all views, practice, library, assistant; exposes handlers on `window`; boots app. |

## `src/storage/`

| Path | Purpose |
|------|---------|
| `src/storage/profile-store.js` | localStorage profile accounts/session; signup/auth/guest; password SHA-256; profile shape + migration. |

## `src/domain/`

| Path | Purpose |
|------|---------|
| `src/domain/skill-check.js` | Skill questions, scoring → skill level, focus options, known-songs parse. |
| `src/domain/roadmap.js` | Multi-roadmap generate/migrate/select; phases/lessons; next-lesson helpers; genre labels. |
| `src/domain/corridor-map.js` | Builds SVG hub-map model (stations/routes) from roadmaps. |
| `src/domain/exercises.js` | Lesson content/drills, exercise session builder, practice-history events, transpose helpers for practice. |
| `src/domain/lesson-player.js` | Lesson drill resolution, step cues, BPM, practice-mode bridging from lessons. |
| `src/domain/practice-runner.js` | Pure practice clock: beats, strum tokens, tick/continue/remap. |
| `src/domain/transpose.js` | Chord symbol transpose ±6 semitones. |
| `src/domain/learning-prompt.js` | Template learning-prompt build/hash/auto-refresh (no LLM). |
| `src/domain/assistant.js` | Assistant system prompt + history cap + `fetch` to `/api/assistant/chat`. |
| `src/domain/chord-catalog.js` | Chord qualities, open/barre voicings, symbol parse/normalize, chord-bank upsert. |
| `src/domain/library.js` | Library/folder CRUD, caps, accept chords into bank, query/stats. |
| `src/domain/extract-text.js` | Text → chord symbols heuristics (token regex, lyric filters). |
| `src/domain/extract-scan.js` | Image/PDF → vision API / Tesseract / pdf.js → extract-text; file helpers. |

## `src/ui/`

| Path | Purpose |
|------|---------|
| `src/ui/chord-diagram.js` | SVG fretboard diagram HTML + practice chord paging. |
| `src/ui/practice-stage.js` | Shared practice stage / beat-dots / shape-review HTML. |
| `src/ui/sheet-page-editor.js` | Canvas markup editor for sheet pages (draw/undo/save). |

## Tests

| Path | Purpose |
|------|---------|
| `tests/unit/assistant.test.js` | Unit tests for assistant helpers. |
| `tests/unit/chord-catalog.test.js` | Unit tests for chord catalog. |
| `tests/unit/corridor-map.test.js` | Unit tests for corridor map builder. |
| `tests/unit/exercises.test.js` | Unit tests for exercises. |
| `tests/unit/learning-prompt.test.js` | Unit tests for learning prompt. |
| `tests/unit/lesson-player.test.js` | Unit tests for lesson player. |
| `tests/unit/library-extract.test.js` | Unit tests for library + extract. |
| `tests/unit/practice-chord-page.test.js` | Unit tests for practice chord paging. |
| `tests/unit/practice-runner.test.js` | Unit tests for practice clock. |
| `tests/unit/roadmap.test.js` | Unit tests for roadmap. |
| `tests/unit/skill-check.test.js` | Unit tests for skill check. |
| `tests/unit/transpose.test.js` | Unit tests for transpose. |

## Specs (product / Spec Kit)

| Path | Purpose |
|------|---------|
| `specs/README.md` | Spec index and MVP definition. |
| `specs/001-core-learning-loop/spec.md` | Core loop requirements. |
| `specs/001-core-learning-loop/plan.md` | Implementation plan. |
| `specs/001-core-learning-loop/tasks.md` | Task breakdown. |
| `specs/001-core-learning-loop/data-model.md` | Profile/data model for 001. |
| `specs/001-core-learning-loop/research.md` | Research notes. |
| `specs/001-core-learning-loop/quickstart.md` | Quickstart for 001. |
| `specs/001-core-learning-loop/gap-inventory.md` | Gaps vs prototype. |
| `specs/001-core-learning-loop/partner-b-acceptance.md` | Partner B acceptance criteria. |
| `specs/001-core-learning-loop/checklists/requirements.md` | Requirements checklist. |
| `specs/001-core-learning-loop/contracts/profile-store.md` | Profile store contract. |
| `specs/002-library-chord-bank/spec.md` | Library/chord bank requirements. |
| `specs/002-library-chord-bank/plan.md` | Plan. |
| `specs/002-library-chord-bank/tasks.md` | Tasks. |
| `specs/002-library-chord-bank/data-model.md` | Library data model. |
| `specs/002-library-chord-bank/research.md` | Research. |
| `specs/002-library-chord-bank/quickstart.md` | Quickstart. |
| `specs/002-library-chord-bank/checklists/requirements.md` | Checklist. |
| `specs/002-library-chord-bank/contracts/library-api.md` | Library API contract. |
| `specs/003-adaptive-ai-coach/spec.md` | Adaptive coach requirements. |
| `specs/003-adaptive-ai-coach/tasks.md` | Tasks. |
| `specs/003-adaptive-ai-coach/checklists/requirements.md` | Checklist. |
| `specs/004-mic-interactive-practice/spec.md` | Mic practice requirements (P2). |
| `specs/004-mic-interactive-practice/tasks.md` | Tasks. |
| `specs/004-mic-interactive-practice/checklists/requirements.md` | Checklist. |

## Spec Kit tooling

| Path | Purpose |
|------|---------|
| `.specify/memory/constitution.md` | Binding product/engineering principles. |
| `.specify/templates/checklist-template.md` | Spec checklist template. |
| `.specify/templates/plan-template.md` | Plan template. |
| `.specify/templates/spec-template.md` | Spec template. |
| `.specify/templates/tasks-template.md` | Tasks template. |
| `.cursor/commands/speckit-constitution.md` | Cursor command: constitution. |
| `.cursor/commands/speckit-specify.md` | Cursor command: specify. |
| `.cursor/commands/speckit-plan.md` | Cursor command: plan. |
| `.cursor/commands/speckit-tasks.md` | Cursor command: tasks. |
| `.cursor/commands/speckit-implement.md` | Cursor command: implement. |

## Impeccable design tooling (`.impeccable/`)

Non-runtime design workflow artifacts. Grouped; individual binaries/JSON are tooling outputs.

| Path / group | Purpose |
|--------------|---------|
| `.impeccable/config.json` | Impeccable project config. |
| `.impeccable/design.json` | Design system dump. |
| `.impeccable/decision-payload.json` | Design decision payload. |
| `.impeccable/comp-round-payload.json` | Comp round payload. |
| `.impeccable/detect-hearth.json` | Detection / hearth probe data. |
| `.impeccable/audit-detect.json` | Audit detect snapshot. |
| `.impeccable/audit-detect-after.json` | Post-change audit detect. |
| `.impeccable/audit-detect-final.json` | Final audit detect. |
| `.impeccable/briefs/riffle-shell.md` | Design brief for shell. |
| `.impeccable/surfaces/riffle-web-app-html.md` | Surface description for HTML app. |
| `.impeccable/critique/*.md` | Critique notes for HTML surface. |
| `.impeccable/build/*` | Approved comps, scaffold HTML/CSS, plates, font-match, regions/spec/state JSON. |
| `.impeccable/mocks/**` | World/decision mock images + JSON sidecars. |
| `.impeccable/review/**` | Viewport captures, diff heatmaps/reports, probe scripts (`.mjs`), component JSON. |
| `.impeccable/live/annotations/` | Live annotation store (dir). |
| `.impeccable/live/sessions/` | Live session store (dir). |

## Explicitly excluded from inventory checklist

| Path | Reason |
|------|--------|
| `node_modules/` | Dependency tree (rules). |
| `package-lock.json` | Lockfile (rules). |
| `.git/` | VCS. |
| `docs/codebase-map/**` | This mapping output (meta). |

## Coverage index (target later docs)

| Area | Primary docs |
|------|----------------|
| Architecture / stack | `01-architecture.md` |
| Features | `02-features/*.md` |
| Data | `03-data-model.md` |
| Deps | `04-dependencies.md` |
| Integrations | `05-integrations.md` |
| Quality | `06-findings.md` |
| AI edit rules | `07-ai-change-guide.md` |
| Dead/legacy | `06-findings.md` + verification section in README |
