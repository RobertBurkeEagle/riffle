# Feature: Practice room

## Purpose

Timed chord/strum practice with transpose, BPM, metronome (incl. & subdivisions), sequence tray (drag/drop), chord diagram paging, fullscreen, and practice logging.

## Sub-features

- Chord vs strum modes
- Sequence vs random order
- Palette from chord bank + overrides (lesson/sheet/bank)
- Metronome via Web Audio
- Practice clock tick loop
- Complete / manual log → practiceHistory

## Files involved

| File | Role |
|------|------|
| `src/domain/practice-runner.js` | Clock create/tick/continue/remap |
| `src/domain/exercises.js:313+` | `buildExerciseSession`, history append |
| `src/domain/transpose.js` | Semitone clamp/transpose |
| `src/ui/chord-diagram.js` | Diagrams + page window |
| `src/ui/practice-stage.js` | Stage / beat dots HTML |
| `src/app.js:1383-2037` | Controllers, audio, tray DnD, fullscreen |
| `tests/unit/practice-runner.test.js`, `practice-chord-page.test.js`, `transpose.test.js` | Tests |
| `specs/001-core-learning-loop/*`, `004-*` (mic not implemented) | Spec |

## Data flow

```mermaid
sequenceDiagram
  participant UI as Practice UI
  participant App as app.js
  participant Ex as exercises.js
  participant Clock as practice-runner
  participant Audio as Web Audio
  UI->>App: openPractice / refreshPracticeSession
  App->>Ex: buildExerciseSession(...)
  App->>Clock: createPracticeClock / continuePracticeClock
  UI->>App: togglePracticeRun
  loop each beat
    App->>Clock: tickPracticeClock
    App->>Audio: playMetronomeClick
    App->>UI: renderPracticeStage
  end
  UI->>App: completePracticeSession / logCurrentPractice
  App->>App: appendPracticeEvent + persist
```

## Inputs / outputs

- **In:** mode, chords[], bpm, transpose, order, include-&s; bank symbols.
- **Out:** ephemeral session/clock; `practiceHistory` events; optional learning-prompt refresh.

## Dependencies

- Chord bank / library (sources)
- Lessons (`openPracticeFromLesson`)
- Chord diagrams UI
- Spec 004 mic features: **not implemented** in runtime (camera is for sheets only)

## Known issues

- Duplicate `msPerBeat` concepts: `practice-runner.js:10` and re-export via `lesson-player.js:7` + local usage in app — manageable but easy to drift.
- Mic interactive practice (004) absent — only sheet camera uses `getUserMedia` (`src/app.js:4038`).
