# Cleanup progress (post-map)

Started from Batch A in `06-findings.md` (2026-12-01). Map docs remain historical; this file tracks remediation.

## Batch A

| ID | Status | Notes |
|----|--------|-------|
| SEC-003 | Done | Dashboard library titles + activity use `escapeHtmlText` |
| SEC-002 | Done | `getProfile` / `authenticate` / `upsertProfile` return `toPublic`; upsert preserves stored hash |
| SEC-001 / SEC-004 | Done | Bind `127.0.0.1` by default; CORS localhost-only; strip client system msgs; server builds prompt from sanitized `context`; rate limits; no client model override; 500s no longer leak `detail` |
| DUP-001 / DEAD-001 / DUP-002 | Done | Deleted `backend/chords.js`, `state.js`, `store.js` |
| DEAD-002 | Done | Deleted unused root `eng.traineddata` (CDN Tesseract path unchanged) |
| DEAD-005 | Done | `advanceLearningDayIfNeeded` increments `dayCount` on first practice of a new local day |
| PAT-001 / PAT-002 | Done | `specs/001-core-learning-loop/data-model.md` synced (6 Q / phases+lessons) |

## Batch C (pulled forward)

| ID | Status | Notes |
|----|--------|-------|
| TEST-001 | Done | `tests/unit/profile-store.test.js` |

## Not started this pass

Batch B (PERF-001, BAD-002, BAD-003) and remaining Batch C/D (escape util unify, `app.js` split, E2E).

## Verification

- `npm test`: **75 pass / 0 fail** (2026-12-01).
- Smoke: `npm start` binds `127.0.0.1:5173`; static HTML 200; chat strips client `system` and answers with server prompt.
