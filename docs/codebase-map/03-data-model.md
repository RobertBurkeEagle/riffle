# 03 — Data model

Runtime source of truth is the **Profile** document in `localStorage` (`riffle.accounts.v1`). Spec docs under `specs/*/data-model.md` partially drift from code; prefer this file + cited lines.

## Entities

### Profile

Created in `src/storage/profile-store.js:74-101`. Extended at runtime with `libraryFolders` (`src/app.js:223`).

| Field | Type | Read | Write |
|-------|------|------|-------|
| id | string | everywhere | createProfile |
| displayName | string | UI sidebar/auth | signup, import |
| email | string\|null | auth | signup |
| passwordHash | string\|null | authenticate | signup (not guests) |
| isGuest | boolean | UI | createGuest |
| skillLevel | enum\|null | roadmap, prompt, UI | skill wizard, prefs |
| genres | string[] | roadmap, map, prompt | wizard, prefs |
| knownSongs | string[] | roadmap, prompt | wizard, import |
| learningFocus | enum | roadmap, prompt | wizard |
| skillCheckDone | boolean | gates wizard | finishSkillWizard |
| preferences | object | prefs, assistant, prompt | savePreferences |
| practiceHistory | PracticeEvent[] | dashboard, prompt | appendPracticeEvent |
| learningPrompt | string | prefs, assistant | applyLearningPrompt |
| learningPromptMeta | object | shouldAutoRefresh | applyLearningPrompt |
| roadmap | Roadmap\|null | legacy mirror of active | normalize/migrate |
| roadmaps | Roadmap[] | map, roadmap UI | generate/add/remove |
| activeRoadmapId | string\|null | getActiveRoadmap | setActiveRoadmap |
| chordBank | ChordEntry[] | finder, practice | upsert / acceptChords |
| library | LibraryItem[] | sheets, dashboard | library CRUD |
| libraryFolders | Folder[] | sheets | folder CRUD |
| dayCount | number | dashboard (`app.js:2528`) | default `1`; import only — **never incremented** (A-011 / DEAD-005) |
| createdAt / updatedAt | ISO | — | upsertProfile |

Allowed skills/genres: `profile-store.js:8-16`. Genre ids in active code: `acoustic-folk`, `rock-alt`, `jazz-blues`, `metal`, `classical` (`roadmap.js:3-9`). Legacy backend used `rock-alternative` (`backend/state.js:7-13`).

### Session

- Key `riffle.session.v1` holds current profile id (`profile-store.js:3`, `202-209`).

### Roadmap

Built by `generateRoadmap` (`roadmap.js:84-133`):

| Field | Notes |
|-------|-------|
| id | `rm_…` |
| title | from genre/focus/songs |
| skillLevel, genres, knownSongs, learningFocus | snapshots |
| generatedAt | ISO |
| phases[] | each has id, title, lessons[] |
| lessons[] | id, title, type, duration, status (`locked`/`available`/`completed`) |

### PracticeEvent

`exercises.js:381-394`: `{ id, type, summary, label, at, meta }`, capped at 100.

### ChordEntry

`chord-catalog.js:750-759`: `{ id, symbol, normalized, sourceLibraryId, addedAt, tags, notes, steps }`.

### LibraryItem

`library.js:78-97`: `{ id, title, type, textContent, mediaDataUrl, mediaPages, byteSize, folderId, notes, tags, favorite, extractedChords, extractedProgression, lastExtractAt, createdAt, updatedAt }`.

### LibraryFolder

`library.js:403+`: `{ id, name, color, … }` via `normalizeLibraryFolder`.

### ExtractionResult

Produced by `extract-text.js` / scan pipelines: status + candidates + warnings (see tests in `library-extract.test.js`).

### ExerciseSession / PracticeClock

Ephemeral (not persisted): `buildExerciseSession` (`exercises.js:313`), `createPracticeClock` (`practice-runner.js:43`).

### Assistant messages

Ephemeral array in `app.js`; not part of profile. Panel size key `riffle.assistantPanelSize` (`app.js:1173`).

## ER diagram

```mermaid
erDiagram
  PROFILE ||--o{ ROADMAP : has
  PROFILE ||--o{ PRACTICE_EVENT : logs
  PROFILE ||--o{ CHORD_ENTRY : banks
  PROFILE ||--o{ LIBRARY_ITEM : owns
  PROFILE ||--o{ LIBRARY_FOLDER : organizes
  ROADMAP ||--|{ PHASE : contains
  PHASE ||--|{ LESSON : contains
  LIBRARY_ITEM }o--o| LIBRARY_FOLDER : folderId
  LIBRARY_ITEM ||--o{ CHORD_ENTRY : "acceptChords source"
  PROFILE {
    string id
    string skillLevel
    boolean skillCheckDone
    string learningPrompt
  }
  ROADMAP {
    string id
    string title
    string activeVia_activeRoadmapId
  }
  LIBRARY_ITEM {
    string id
    string title
    string type
  }
  CHORD_ENTRY {
    string normalized
    string symbol
  }
```

## Spec drift

| Spec claim | Code reality |
|------------|--------------|
| Skill thresholds 3 questions (`specs/001-…/data-model.md:42`) | 6 questions, thresholds 0–4 / 5–8 / 9+ (`skill-check.js:79-91`) |
| Roadmap `milestones` | `phases` / `lessons` (`roadmap.js:116-133`) |
| Genre `rock-alternative` in legacy | `rock-alt` in profile allowlist |
