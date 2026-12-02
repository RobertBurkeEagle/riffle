# Feature: Roadmaps & lesson player

## Purpose

Generate skill/genre/focus-aware learning lines (up to 5), navigate phases/lessons, and run guided lesson drills with timer cues before handing off to the Practice Room.

## Sub-features

- Generate / multi-roadmap intake modal
- Select / delete roadmap lines
- Phase checklist + lesson open
- Lesson step complete / prev / toggle
- Lesson metronome timer + BPM
- Open practice from lesson
- Complete lesson → practice history + unlock next

## Files involved

| File | Role |
|------|------|
| `src/domain/roadmap.js` | `generateRoadmap`, migrate/select/add/remove, `findNextLesson`, GENRE_LABELS, MAX_ROADMAPS=5 |
| `src/domain/exercises.js` | `LESSON_CONTENT`, `LESSON_DRILLS`, `appendPracticeEvent` |
| `src/domain/lesson-player.js` | Drill resolve, cues, step index, practice config bridge |
| `src/domain/practice-runner.js` | Shared BPM/ms helpers used by lesson timer |
| `src/ui/practice-stage.js` | Shape-review / stage HTML reused in lesson cues |
| `src/app.js:627-1110` | Roadmap UI + lesson player controllers |
| `tests/unit/roadmap.test.js`, `lesson-player.test.js`, `exercises.test.js` | Tests |
| `specs/001-core-learning-loop/*` | Spec |

## Data flow

```mermaid
sequenceDiagram
  participant UI as Roadmap view
  participant RM as roadmap.js
  participant LP as lesson-player.js
  participant App as app.js
  participant Store as profile-store
  UI->>RM: generateRoadmap({skill, genres, songs, focus})
  RM-->>App: roadmap with phases/lessons
  App->>Store: persist roadmaps[]
  UI->>App: openLesson(phaseId, lessonId)
  App->>LP: getLessonDrill(type, lessonId)
  LP-->>App: steps + stepCues
  App->>App: renderLessonPlayer / timer ticks
  App->>App: completeCurrentLesson → appendPracticeEvent
```

## Inputs / outputs

- **In:** skillLevel, genres[], knownSongs, focus; lesson navigation events.
- **Out:** `profile.roadmaps[]`, `activeRoadmapId`, lesson completion status on lesson records, practiceHistory events.

## Dependencies

- Skill check / preferences for inputs
- Corridor map (stations from roadmaps)
- Practice room (`openPracticeFromLesson`)
- Learning prompt (roadmap title in hash)

## Known issues

- Spec entity still says `milestones` (`specs/001-core-learning-loop/data-model.md:50`) while implementation uses `phases`/`lessons` (`roadmap.js` generate path) — model drift.
- Large lesson drill table embedded in `exercises.js` (`LESSON_DRILLS` from `:55`).
