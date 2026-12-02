# Feature: Preferences & local backup

## Purpose

Edit skill/genres/AI/assistant/cloud toggles; regenerate learning prompt; export/import JSON profile backup as interim multi-device transfer.

## Sub-features

- Preference form save
- Continuous AI Adaptation / assistant enabled / cloud sync (UI only for cloud)
- Reveal backup tools
- Export profile JSON (strips passwordHash in payload)
- Import merges into current account

## Files involved

| File | Role |
|------|------|
| `src/app.js:604-625` | `savePreferences` |
| `src/app.js:2039-2103` | `exportProfile` / `importProfile` |
| `src/app.js:2653+` | `renderPreferences` |
| `riffle_web_app.html` | Preferences view + backup section (~414+) |
| `src/storage/profile-store.js` | Persistence |
| `README.md:37-44` | Continuity docs |

## Data flow

```mermaid
flowchart TB
  Prefs[Preferences form] --> Save[savePreferences]
  Save --> Profile[currentUser.preferences + skill/genres]
  Profile --> Persist[upsertProfile]
  Export[exportProfile] --> JSON[version 2 JSON file]
  Import[importProfile] --> Merge[merge fields into currentUser]
  Merge --> Persist
```

## Inputs / outputs

- **In:** form fields; JSON file.
- **Out:** updated profile; downloaded backup.

## Dependencies

- Learning prompt rebuild
- Skill check rerun
- All profile-owned features

## Known issues

- `cloudSync` preference is stored/toggled but no sync implementation (`profile-store.js:86-90`, README deferred).
- Import overwrites library/chordBank wholesale when present (`app.js:2088-2090`) — easy to clobber; no merge UI.
- Export sets `passwordHash: undefined` but still spreads profile (`:2045`) — OK for JSON omit if serialized carefully; `JSON.stringify` drops `undefined` — OK.
