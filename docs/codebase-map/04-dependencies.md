# 04 — Dependencies

## Internal module graph (active runtime)

```mermaid
flowchart TB
  HTML[riffle_web_app.html] --> APP[src/app.js]
  HTML --> TW[vendor/tailwindcss.js]
  HTML --> LUC[vendor/lucide.min.js]
  HTML --> PDF[cdn pdf.js]
  HTML --> TES[cdn tesseract.js]
  APP --> PS[storage/profile-store.js]
  APP --> SK[domain/skill-check.js]
  APP --> RM[domain/roadmap.js]
  APP --> CM[domain/corridor-map.js]
  APP --> EX[domain/exercises.js]
  APP --> PR[domain/practice-runner.js]
  APP --> TR[domain/transpose.js]
  APP --> LP[domain/lesson-player.js]
  APP --> LEARN[domain/learning-prompt.js]
  APP --> ASST[domain/assistant.js]
  APP --> CC[domain/chord-catalog.js]
  APP --> LIB[domain/library.js]
  APP --> SCAN[domain/extract-scan.js]
  APP --> UI_CD[ui/chord-diagram.js]
  APP --> UI_PS[ui/practice-stage.js]
  APP --> UI_SE[ui/sheet-page-editor.js]
  RM --> EX
  RM --> SK
  CM --> RM
  EX --> TR
  LP --> EX
  LP --> TR
  LP --> PR
  LEARN --> RM
  ASST --> RM
  LIB --> CC
  LIB --> XT[domain/extract-text.js]
  SCAN --> XT
  XT --> CC
  UI_CD --> CC
  UI_PS --> UI_CD
  SRV[backend/assistant-server.js] --> XAI[xAI API]
  ASST -->|fetch| SRV
  SCAN -->|fetch| SRV
```

Evidence: import block `src/app.js:1-107`; domain imports as listed in each file header.

## Circular dependencies

**None observed** among ES modules in `src/`. Direction is roughly:

`app.js` → domain/ui → (chord-catalog / extract-text / roadmap leaves).

`roadmap.js` imports `exercises.js` and `skill-check.js`; `lesson-player` imports `exercises` + `practice-runner` + `transpose`; `corridor-map` imports `roadmap`; `learning-prompt` / `assistant` import `GENRE_LABELS` from `roadmap` only.

Legacy: `backend/store.js:1` → `backend/state.js` (acyclic pair, unused by app).

## External packages

### Declared in `package.json`

| Package | Declared | Used by | Still needed? |
|---------|----------|---------|---------------|
| `playwright` (devDependency) | `package.json:10-12` | Impeccable review scripts under `.impeccable/review/*.mjs` [UNVERIFIED exact require]; **no** `tests/` usage | Optional for design tooling; unused by product runtime / unit tests |
| *(none runtime npm deps)* | — | Server is Node stdlib only (`assistant-server.js:1-4`) | — |

### Loaded in browser (not npm product deps)

| Asset | Load site | Consumers | Needed? |
|-------|-----------|-----------|---------|
| `vendor/tailwindcss.js` | `riffle_web_app.html:7` | Utility classes in HTML/app strings | Yes (current styling approach) |
| `vendor/lucide.min.js` | `:39` | Icons via `lucide.createIcons()` in `app.js` | Yes |
| pdf.js 3.11.174 CDN | `:960` + worker in `extract-scan.js:27-28` | PDF text/raster | Yes for PDF library |
| tesseract.js@5 CDN | `:961` | OCR fallback `extract-scan.js:20-22` | Yes for OCR fallback |
| xAI HTTP API | server | assistant + vision | Yes when those features enabled |

### Orphan / confusing

| Item | Notes |
|------|-------|
| `node_modules/tesseract.js` | Present under node_modules via lock fragments but **not** listed in `package.json` dependencies; app uses CDN. Likely leftover install — not required for `npm start`/`npm test`. |
| `eng.traineddata` at repo root | Not referenced by app source grep; Tesseract CDN uses its own langPath. Possibly dead asset (DEAD-002). |
| `backend/chords.js`, `state.js`, `store.js` | Not imported by active entry (A-001). |

## Test → module mapping

| Test file | Primary module under test |
|-----------|---------------------------|
| `assistant.test.js` | `domain/assistant.js` |
| `chord-catalog.test.js` | `domain/chord-catalog.js` |
| `corridor-map.test.js` | `domain/corridor-map.js` |
| `exercises.test.js` | `domain/exercises.js` |
| `learning-prompt.test.js` | `domain/learning-prompt.js` |
| `lesson-player.test.js` | `domain/lesson-player.js` |
| `library-extract.test.js` | `library.js` + `extract-text.js` |
| `practice-chord-page.test.js` | `ui/chord-diagram.js` |
| `practice-runner.test.js` | `domain/practice-runner.js` |
| `roadmap.test.js` | `domain/roadmap.js` |
| `skill-check.test.js` | `domain/skill-check.js` |
| `transpose.test.js` | `domain/transpose.js` |

**Missing unit tests:** `profile-store.js`, `extract-scan.js` (browser APIs), `sheet-page-editor.js`, `app.js`, `assistant-server.js`.
