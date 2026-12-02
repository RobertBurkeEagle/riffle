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

## Batch C (pulled forward)

| ID | Status | Notes |
|----|--------|-------|
| TEST-001 | Done | `tests/unit/profile-store.test.js` |

## Not started

Remaining Batch C/D: unify HTML escape util, scoped icons / selective render, event delegation, `app.js` split, E2E, typing.

## Verification

- `npm test`: **80 pass / 0 fail** (2026-12-01, after Batch B).
- Smoke: vendored pdf.js / tesseract / eng.traineddata.gz all serve `200` from `127.0.0.1:5173`.
