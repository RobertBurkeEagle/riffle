# Data Model: Core Learning Loop

**Feature**: 001-core-learning-loop | **Date**: 2026-11-06 | **Synced to code**: 2026-12-01

## Entity: Profile

| Field | Type | Notes |
|-------|------|-------|
| id | string | Stable unique id |
| displayName | string | Required for non-empty UX |
| email | string \| null | Unique among non-guest when present |
| passwordHash | string \| null | Null for guests; **never** attached to in-memory `currentUser` / public get APIs |
| isGuest | boolean | Guest continuum flag |
| skillLevel | `beginner` \| `intermediate` \| `advanced` \| null | From check or manual |
| genres | string[] | Controlled vocabulary tags (`acoustic-folk`, `rock-alt`, `jazz-blues`, `metal`, `classical`) |
| knownSongs | string[] | Free-text titles from onboarding |
| learningFocus | `technique` \| `songs` \| `balanced` | Onboarding preference |
| skillCheckDone | boolean | Gates first-run modal |
| preferences.continuousAiAdaptation | boolean | Consumed by 003; stored now |
| preferences.cloudSync | boolean | Future; stored now |
| preferences.assistantEnabled | boolean | Floating assistant toggle |
| practiceHistory | PracticeEvent[] | Newest last; capped at 100 |
| learningPrompt | string | Generated text; owned more by 003 |
| learningPromptMeta | object \| undefined | Refresh metadata when present |
| roadmap | Roadmap \| null | Convenience pointer to active roadmap |
| roadmaps | Roadmap[] | Multi-line support |
| activeRoadmapId | string \| null | Selected roadmap |
| chordBank | ChordEntry[] | Owned by 002; must remain |
| library | LibraryItem[] | Owned by 002; must remain |
| libraryFolders | object[] | Folder metadata (runtime) |
| dayCount | number | Soft day index of learning plan (starts at 1) |
| lastPracticeLocalDate | string \| null | `YYYY-MM-DD` local; used to advance `dayCount` |
| createdAt | ISO string | |
| updatedAt | ISO string | |

**Validation**:
- Email lowercase trim when present
- genres ⊆ allowed set
- skillLevel in enum when not null
- practiceHistory length ≤ 100 (drop oldest)

## Entity: SkillAssessment (ephemeral + derived)

| Field | Type | Notes |
|-------|------|-------|
| answers | number[] | Per-question scores (0–2 each) |
| derivedLevel | skill enum | Sum thresholds |
| completedAt | ISO string | Written when done |

**Questions**: 6 questions × scores 0–2 → max total **12** (`src/domain/skill-check.js`).

**Thresholds (current)**: sum **0–4** beginner; **5–8** intermediate; **9+** advanced.

## Entity: Roadmap

| Field | Type | Notes |
|-------|------|-------|
| id | string | Stable id (`rm_…`) |
| title | string | Display title |
| generatedAt | ISO string | |
| skillLevel | skill enum | Snapshot used to generate |
| genres | string[] | Snapshot |
| knownSongs | string[] | Snapshot |
| focus | learning focus | Snapshot |
| phases | Phase[] | Ordered phases with nested lessons |

### Phase

| Field | Type | Notes |
|-------|------|-------|
| id | string | e.g. `p1` |
| title | string | |
| status | `locked` \| `available` \| `completed` | Derived from lessons |
| lessons | Lesson[] | Ordered |

### Lesson

| Field | Type | Notes |
|-------|------|-------|
| id | string | e.g. `p1l1` |
| title | string | |
| duration | string | Display hint |
| type | string | Drill key (`chord`, `strum`, `travis`, …) |
| status | `locked` \| `available` \| `completed` | Sequential unlock |
| stepsDone | number[] | Completed step indices |

## Entity: ExerciseSession (runtime; may optionally log)

| Field | Type | Notes |
|-------|------|-------|
| mode | `chord` \| `strum` | |
| difficulty | `easy` \| `standard` \| `challenge` | Map from skill default |
| transpose | integer | Semitones; clamp e.g. −6..+6 |
| chordProgression | string[] | Display names after transpose |
| patternId | string \| null | Strum pattern key |

## Entity: PracticeEvent

| Field | Type | Notes |
|-------|------|-------|
| id | string | |
| type | string | e.g. `chord-transition`, `strumming`, `lesson` |
| summary | string | Human-readable |
| label | string | Alias of summary (dashboard) |
| at | ISO string | |
| meta | object | Optional refs (`phaseId`, `lessonId`, transpose, difficulty) |

## Relationships

```text
Profile 1──* Roadmap (via roadmaps[]; activeRoadmapId)
Profile 1──* PracticeEvent
Profile 1──* ChordEntry     (002)
Profile 1──* LibraryItem    (002)
Roadmap 1──* Phase
Phase 1──* Lesson
```

## State transitions

- `skillCheckDone: false → true` on assessment finish
- Lesson `locked → available → completed` as user progresses; phases reflect lesson aggregate
- Roadmap regenerate: add/replace via roadmaps list; optional archive not required in 001
- `dayCount` increments on the **first practice event of a new local calendar day** (stays 1 on the first practice day)
