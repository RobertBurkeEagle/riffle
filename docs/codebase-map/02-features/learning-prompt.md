# Feature: Learning prompt (adaptive coaching template)

## Purpose

Maintain a per-profile coaching prompt string rebuilt from skill, genres, focus, songs, roadmap title, and recent practice — template mode, no LLM required. Preference `continuousAiAdaptation` gates auto-refresh.

## Sub-features

- Build / apply prompt
- Inputs hash + `shouldAutoRefreshPrompt`
- Manual regenerate / reset in preferences
- Debounced schedule after practice

## Files involved

| File | Role |
|------|------|
| `src/domain/learning-prompt.js` | `buildLearningPrompt`, hash, apply, shouldAutoRefresh |
| `src/app.js:553-602` | `rebuildLearningPrompt`, `schedulePromptRefresh`, regenerate/reset |
| `riffle_web_app.html` | Preferences AI toggles / prompt display |
| `tests/unit/learning-prompt.test.js` | Tests |
| `specs/003-adaptive-ai-coach/*` | Spec (broader LLM plans not fully implemented) |

## Data flow

```mermaid
flowchart LR
  Profile[profile fields + history] --> Hash[promptInputsHash]
  Hash --> Build[buildLearningPrompt]
  Build --> Fields[learningPrompt + learningPromptMeta]
  Fields --> Persist[persistCurrentUser]
  Practice[practice events] --> Schedule[schedulePromptRefresh]
  Schedule --> Build
```

## Inputs / outputs

- **In:** profile preferences + practiceHistory slice + active roadmap.
- **Out:** `learningPrompt` string; meta `{ generatedAt, inputsHash, source }`.

## Dependencies

- Roadmap labels (`GENRE_LABELS`)
- Practice history
- Assistant system prompt may embed a slice (`assistant.js:43-48`)

## Known issues

- Spec 003 custom LLM plans / curated tips largely unrealized; template path is the implemented subset.
- Hash uses FNV-ish 32-bit (`learning-prompt.js:32-38`) — fine for change detection, not crypto.
