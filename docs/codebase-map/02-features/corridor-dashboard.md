# Feature: Corridor dashboard & hub map

## Purpose

Overview “practice continues” surface: next lesson CTA, recent activity/sheets, and interactive railroad/hub SVG map of roadmap lines.

## Sub-features

- Dashboard stats (skill, genres, chord bank count)
- Next-station CTA (`resumePrimaryAction` / `openNextLesson`)
- Hub map pan/zoom, station select, callouts
- Overview + roadmap map instances (`which = 'overview' | …`)

## Files involved

| File | Role |
|------|------|
| `src/domain/corridor-map.js` | `buildCorridorMap`, route palette, station geometry |
| `src/app.js:2126-2651` | Map DOM sync, pan/zoom, `paintHubSvg`, `renderDashboard` |
| `assets/corridor-map.png` | Visual plate asset |
| `css/corridor.css` | Map/overview layout |
| `riffle_web_app.html` | Overview section markup |
| `tests/unit/corridor-map.test.js` | Tests |
| `DESIGN.md` | Hearth Corridor tokens |

## Data flow

```mermaid
flowchart TB
  Profile[currentUser.roadmaps] --> Build[buildCorridorMap]
  Build --> Model[stations / routes / viewBox]
  Model --> Paint[paintHubSvg]
  Paint --> SVG[Hub SVG DOM]
  SVG -->|click station| Select[selectCorridorStation]
  Select --> Lesson[openLesson / generate]
  Profile --> Dash[renderDashboard next lesson]
```

## Inputs / outputs

- **In:** roadmaps, activeRoadmapId, genres, skillCheckDone.
- **Out:** rendered SVG + dashboard copy; navigation into lesson/roadmap/preferences.

## Dependencies

- Roadmap feature (`findNextLesson`, generate)
- Shell navigation (`switchView`)
- Library (recent sheets list)

## Known issues

- Map interaction + rendering logic is large and embedded in `app.js` (~2126–2524) rather than `src/ui/`.
- Dashboard recent scans use `item.name || item.title` (`src/app.js:2549`) while library items use `title` (`library.js:79-80`) — leftover field name.
