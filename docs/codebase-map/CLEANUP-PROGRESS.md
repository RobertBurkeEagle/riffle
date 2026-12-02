# Cleanup progress (post-map)

Started from Batch A in `06-findings.md` (2026-12-01). Map docs remain historical; this file tracks remediation.

## Batch A

| ID | Status | Notes |
|----|--------|-------|
| SEC-003 | Done | Dashboard library titles + activity use `escapeHtmlText` |
| SEC-002 | Done | `getProfile` / `authenticate` / `upsertProfile` return `toPublic`; upsert preserves stored hash |
| SEC-001 / SEC-004 | Done | Bind `127.0.0.1` by default; CORS localhost-only; strip client system msgs; server builds prompt from sanitized `context`; rate limits; no client model override; 500s no longer leak `detail` |
| DUP-001 / DEAD-001 / DUP-002 | Done | Deleted `backend/chords.js`, `state.js`, `store.js` |
| DEAD-002 | Done | Deleted unused root `eng.traineddata` (CDN Tesseract path unchanged at the time; Batch B vendors Tesseract+lang) |
| DEAD-005 | Done | `advanceLearningDayIfNeeded` increments `dayCount` on first practice of a new local day |
| PAT-001 / PAT-002 | Done | `specs/001-core-learning-loop/data-model.md` synced (6 Q / phases+lessons) |

## Batch B

| ID | Status | Notes |
|----|--------|-------|
| BAD-002 | Done | PBKDF2-SHA256 (`pbkdf2-sha256$iters$salt$hash`); legacy SHA-256 migrate-on-login |
| BAD-003 | Done | Vendored pdf.js 3.11.174 + tesseract.js 5.1.1 (+ LSTM core + eng lang gz) under `vendor/` |
| PERF-001 | Done | `src/storage/media-store.js` IndexedDB (memory fallback in tests); persist strips library media from localStorage; hydrate on enter/boot; export still includes in-memory media |

## Batch C

| ID | Status | Notes |
|----|--------|-------|
| TEST-001 | Done | `tests/unit/profile-store.test.js` |
| DUP-003 / PAT-003 | Done | `src/ui/html.js` (`escapeHtmlText` / `escapeAttrHtml` / `dataAction`) |
| PERF-002 / PERF-003 | Done | `src/ui/icons.js` scoped `refreshIcons`; `renderAll(sections?)` selective panels |
| SPAG-002 | Done | HTML + dynamic templates use `data-action`; `src/ui/dom-actions.js`; drag handlers still on `window` |
| SPAG-003 | Done | `src/domain/lesson-content.js` holds `LESSON_CONTENT` / `LESSON_DRILLS` |
| SPAG-001 | Partial | Shared UI/domain extracts landed; full per-feature `app.js` controllers still deferred (high regression risk) |

## Batch D

| ID | Status | Notes |
|----|--------|-------|
| TEST-002 | Done | `npm run test:e2e` → `tests/e2e/smoke.mjs` (auth gate, vendors, guest → practice via data-action) |
| PAT-004 | Partial | `// @ts-check` on `skill-check.js` + `transpose.js` |
| DEAD-003 | Done (keep) | Playwright kept for e2e + `.impeccable/review/*.mjs` |
| DEAD-004 | Done | Spec 004 marked unimplemented in `specs/README.md` + AI change guide |

## Remaining follow-ups

- Finish SPAG-001: extract feature controllers from `src/app.js` incrementally.
- Optional: migrate drag/drop off `window.*` the same way as clicks.
- Broaden `// @ts-check` across domain modules.

## Verification

- `npm test`: **82 pass / 0 fail**
- `npm run test:e2e`: **ok** (Chromium via Playwright)
