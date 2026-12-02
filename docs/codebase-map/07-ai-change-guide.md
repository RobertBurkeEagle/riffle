# 07 — AI change guide

Rules for future human/AI edits based on **what this repo actually does**, not an idealized architecture.

## Read order before changing code

1. `docs/codebase-map/README.md` — map index + product one-liner  
2. `01-architecture.md` — stack, entry points, layer diagram  
3. Relevant `02-features/<feature>.md` — data flow + file list  
4. `03-data-model.md` — if touching profile shape  
5. `05-integrations.md` — if touching server/API/env/CDN  
6. `06-findings.md` — avoid known landmines; prefer Batch A fixes  
7. Spec only after code map: `specs/README.md` then feature spec — **beware PAT-001/002 drift**

## Where to put new code

| Change type | Put it here | Do not |
|-------------|-------------|--------|
| Pure music/learning logic | `src/domain/*.js` + `tests/unit/*.test.js` | `app.js` business rules |
| Profile persistence / auth | `src/storage/profile-store.js` | Do not store unsalted password hashes; do not put media blobs back into localStorage |
| Library media blobs | `src/storage/media-store.js` (IndexedDB) | Embedding large data URLs in profile JSON |
| Fretboard / practice HTML snippets | `src/ui/*` | Inline huge SVG in `app.js` when avoidable |
| View wiring / DOM events | `src/app.js` **for now** (god module); prefer extracting a new `src/ui/` or `src/views/` module and importing it | New globals without need |
| HTTP / xAI / static serve | `backend/assistant-server.js` | Client-side API keys |
| Chord extract heuristics | `extract-text.js` / `extract-scan.js` | `backend/chords.js` (dead) |
| Product requirements | `specs/00x-*/` via Spec Kit commands | Only `ideas.txt` without a spec |
| Visual tokens | `DESIGN.md` + `css/corridor.css` + Tailwind theme in HTML | Random one-off hex without token |

## Conventions actually used

- **ES modules**, `"type": "module"`, no bundler (`package.json:5`).
- **Domain modules** export plain functions; JSDoc typedefs common; no TypeScript.
- **Tests:** Node `node:test` + `assert`; run `npm test` (`package.json:8`).
- **Profile localStorage** keys `riffle.accounts.v1` / `riffle.session.v1` (`profile-store.js`); library **media** in IndexedDB `riffle.media.v1`.
- **Passwords:** PBKDF2 record `pbkdf2-sha256$…` with migrate-on-login from legacy SHA-256.
- **OCR/PDF:** vendored under `vendor/pdfjs` + `vendor/tesseract` (not CDN).
- **UI pattern:** mutate `currentUser` / module `let`s → `persistCurrentUser()` → `render*()` / `renderAll()`.
- **HTML shell** + Tailwind utility classes + `css/corridor.css`; icons via `data-lucide` + `lucide.createIcons()`.
- **Inline handlers** call `window.*` functions assigned at boot (`app.js:4769-4897`).
- **Genre ids:** `rock-alt` not `rock-alternative`.
- **Roadmaps:** `phases[].lessons[]` with statuses `locked` | `available` | `completed`.
- **Guidance labeling** required for AI (`assistant.js:4-5`, learning-prompt footer).

## Fragile / high-risk files

| File | Why fragile |
|------|-------------|
| `src/app.js` | Everything couples here; large merge conflicts; easy missed `window` export |
| `riffle_web_app.html` | IDs must match `getElementById` / render targets |
| `src/storage/profile-store.js` | Corrupt JSON bricks login; migration paths |
| `src/domain/library.js` + extract-scan | Quota / data URL size; vision+OCR fallbacks |
| `backend/assistant-server.js` | API key exposure; static path security |
| `src/domain/chord-catalog.js` | Large tables; symbol parse edge cases |
| `src/domain/exercises.js` | Lesson drill ids must match roadmap lesson ids |

## Safe change checklist

1. Prefer extending a **domain** function + unit test before touching `app.js`.
2. If you must edit `app.js`, add any new inline handler to the `Object.assign(window, …)` block.
3. Escape user-controlled strings in `innerHTML` (`escapeHtmlText` / `escapeAttrHtml`).
4. Never commit `.env`; use `.env.example` for new vars and document in `05-integrations.md`.
5. Do not resurrect `backend/state.js` / `store.js` / `chords.js` — delete path is preferred (DUP/DEAD).
6. Do not implement mic scoring unless explicitly doing spec **004** (camera ≠ mic). Spec 004 is **unimplemented** — see `specs/README.md`.
7. After domain changes: `npm test`. After UI: manual `npm start` smoke (auth → skill → practice → sheets). Optional: `npm run test:e2e`.
8. Prefer `data-action` / `dataAction()` over new inline `onclick`; escape via `src/ui/html.js`; refresh icons with `refreshIcons(root)`.
9. Library media belongs in IndexedDB (`media-store.js`); curriculum copy lives in `lesson-content.js`, not `exercises.js` session builders.

## Feature → primary touch points (cheat sheet)

| Feature | Domain | UI/App | Server |
|---------|--------|--------|--------|
| Auth | profile-store | app.js auth* | — |
| Skill check | skill-check.js | app.js wizard* | — |
| Roadmap/lessons | roadmap, exercises, lesson-player | app.js renderRoadmap/openLesson | — |
| Corridor/dashboard | corridor-map | app.js map + renderDashboard | — |
| Practice | practice-runner, exercises, transpose | practice-stage, chord-diagram, app.js practice* | — |
| Chord bank | chord-catalog | chord-diagram, app.js finder* | — |
| Sheets | library | sheet-page-editor, app.js sheets* | — |
| Extract | extract-text, extract-scan | app.js review* | extract-chords API |
| Learning prompt | learning-prompt | app.js prefs | — |
| Assistant | assistant.js | app.js assistant* | chat API |

## Assumptions to re-validate

See `ASSUMPTIONS.md` (especially A-001 legacy backend, A-007 no TS/bundler).
