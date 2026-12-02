# Feature: Chord bank & chord finder

## Purpose

Browse guitar chord qualities/voicings, add symbols to the personal chord bank, reorder/select bank entries, and send selections into Practice Room.

## Sub-features

- Finder: root + quality + variation + note labels
- Popular vs all quality filter
- Bank list with multi-select + drag reorder
- Add finder chord to bank (`upsertChordBankEntry`)
- Practice bank selection

## Files involved

| File | Role |
|------|------|
| `src/domain/chord-catalog.js` | Qualities, voicings, parse/normalize, lookup, bank upsert |
| `src/ui/chord-diagram.js` | SVG diagrams for finder/practice |
| `src/app.js:2683-2970` | `renderChordFinder`, bank DnD, practiceBankSelection |
| `riffle_web_app.html` | Chords view markup |
| `tests/unit/chord-catalog.test.js` | Tests |
| `specs/002-library-chord-bank/*` | Spec |

## Data flow

```mermaid
flowchart LR
  Finder[UI root/quality/variation] --> Lookup[lookupChord / listVariations]
  Lookup --> Diagram[renderChordDiagramHtml]
  Finder --> Upsert[upsertChordBankEntry]
  Upsert --> Bank[profile.chordBank]
  Bank --> Practice[openPractice from selection]
  Library[acceptChords from sheets] --> Upsert
```

## Inputs / outputs

- **In:** root, qualityId, variation index; bank selection set.
- **Out:** `chordBank[]` entries with symbol/normalized/source metadata (`chord-catalog.js:741+`).

## Dependencies

- Library accept-to-bank
- Practice room
- Diagram UI

## Known issues

- Catalog file is large (~727 LOC) mixing theory, shape tables, and bank helpers — candidate split (see FINDINGS).
