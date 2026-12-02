# Feature: Library / sheets

## Purpose

Personal song/sheet library: import files, paste text, camera multi-page capture, folders, favorites, metadata, fullscreen preview, canvas markup editor, and handoff to chord review/practice/bank.

## Sub-features

- File import / paste / camera scan roll
- Folders (create/rename/delete/reorder/color) + drag sheets into folders
- Detail pane: preview pages, edit mode, chart text
- Duplicate / delete / favorite
- Begin chord review after extract

## Files involved

| File | Role |
|------|------|
| `src/domain/library.js` | CRUD, folders, caps, acceptChords, query |
| `src/domain/extract-scan.js` | File type helpers, media pages from PDF/image |
| `src/ui/sheet-page-editor.js` | Canvas draw/undo/save overlays |
| `src/app.js:2972-4610` | Sheets UI, camera, editor mount, DnD |
| `riffle_web_app.html` | Sheets view + camera modal |
| `tests/unit/library-extract.test.js` | Tests |
| `specs/002-library-chord-bank/*` | Spec |

## Data flow

```mermaid
sequenceDiagram
  participant UI as Sheets UI
  participant App as app.js
  participant Lib as library.js
  participant Scan as extract-scan
  participant Profile as currentUser
  UI->>App: importLibraryFile / saveSheetCameraScan / createLibraryNote
  App->>Scan: mediaPagesFromFile / readFileAsDataUrl
  App->>Lib: addLibraryItem / updateLibraryItem
  App->>Profile: library[] + libraryFolders[]
  App->>App: persistCurrentUser
  UI->>App: practiceSelectedSheet / acceptSelectedSheetToBank
  App->>Lib: practiceChordsForItem / acceptChords
```

## Inputs / outputs

- **In:** files (pdf/image/txt), pasted text, camera frames, folder ops, markup strokes.
- **Out:** `library[]`, `libraryFolders[]`; updated mediaPages data URLs; extracted chord fields after review.

## Dependencies

- Chord extraction feature
- Chord bank
- Practice room
- Profile persistence (localStorage size risk with data URLs)

## Known issues

- Storing multi-page images in localStorage via profile JSON can hit quota (caps at `library.js:8-11` mitigate but export/import still heavy).
- Camera uses `getUserMedia` for sheets — not mic practice (004).
