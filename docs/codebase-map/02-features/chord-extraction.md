# Feature: Chord extraction

## Purpose

Turn chart text, images, or PDF pages into ordered chord symbol candidates for human review, then accept into library item + chord bank.

## Sub-features

- Text heuristics (`extract-text.js`)
- Vision path via `/api/assistant/extract-chords` (xAI)
- OCR fallback via Tesseract
- PDF text + rasterize via pdf.js
- Review UI (edit/add/remove candidates) then accept

## Files involved

| File | Role |
|------|------|
| `src/domain/extract-text.js` | Token regex, lyric filters, ExtractionResult |
| `src/domain/extract-scan.js` | Vision/OCR/PDF pipelines, `detectChordsFromFile` |
| `src/domain/library.js:212-277` | `extractChords` wrapper, `acceptChords`, sanitize |
| `backend/assistant-server.js:117-338` | Vision proxy + prompt |
| `backend/chords.js` | **Legacy** duplicate of older heuristics/OCR |
| `riffle_web_app.html:960-961` | CDN pdf.js + Tesseract |
| `eng.traineddata` | Root OCR asset ([UNVERIFIED] whether loaded vs CDN langPath) |
| `tests/unit/library-extract.test.js` | Tests |
| `specs/002-library-chord-bank/contracts/library-api.md` | Contract |

## Data flow

```mermaid
flowchart TB
  File[File / image / text] --> Type{type}
  Type -->|text| Text[extractChordsFromText]
  Type -->|image| Vision[extractChordsViaVision]
  Vision -->|fail/no key| OCR[Tesseract recognize]
  Type -->|pdf| PDF[pdf.js text and/or raster]
  PDF --> Text
  OCR --> Text
  Vision --> Syms[chord symbols]
  Text --> Syms
  Syms --> Review[Library review UI]
  Review --> Accept[acceptChords → bank + item]
  Vision -.-> API["POST /api/assistant/extract-chords"]
  API -.-> XAI[xAI vision]
```

## Inputs / outputs

- **In:** text or image data URLs / File.
- **Out:** `{ status, candidates, warnings }` then accepted `extractedChords` + bank entries.

## Dependencies

- Assistant server (vision)
- Chord catalog normalize
- Library review UI in `app.js`

## Known issues

- DUP: `backend/chords.js` vs `src/domain/extract-*` (A-001).
- CORS `*` on extract API (`assistant-server.js:133-138`) — any origin can burn API key if server exposed.
- CDN dependency for OCR/PDF offline fragility.
