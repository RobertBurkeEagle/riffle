# 06 — Findings (audit)

Evidence-cited quality problems. Severity: High / Medium / Low. Effort: S / M / L.

---

## Redundant / duplicate code

### DUP-001
- **Location:** `backend/chords.js:1-298` vs `src/domain/extract-text.js:1+` + `src/domain/extract-scan.js:1+` (header notes port: `extract-scan.js:3`, `extract-text.js:3`)
- **Problem:** Legacy browser chord OCR/PDF module duplicated by active `src/domain` extract pipeline; only `store.js` imports other legacy backend modules, and nothing imports `chords.js`.
- **Severity:** Medium  
- **Effort:** S (delete/archive after confirming no external script tags)  
- **Recommended fix:** Move to `_legacy/` or delete; keep `src/domain` as sole extract implementation.  
- **Risk of fixing:** Low if grep stays clean; break only if an unpublished HTML still script-tags it.

### DUP-002
- **Location:** `backend/state.js:1-125` + `backend/store.js:1-71` vs `src/storage/profile-store.js` + profile fields on `currentUser`
- **Problem:** Parallel persistence model (IndexedDB workspace + seed fake songs) unused by `assistant-server.js` / `app.js`.
- **Severity:** Medium  
- **Effort:** S  
- **Recommended fix:** Delete or quarantine; document that profiles own library/chordBank.  
- **Risk of fixing:** Low for current app; any experimental page using IndexedDB would break.

### DUP-003
- **Location:** `src/app.js:545-551` (`escapeHtml`) and `src/app.js:2857-2866` (`escapeHtmlText` / `escapeAttrHtml`)
- **Problem:** Two HTML-escape helpers in the same file with overlapping purpose; inconsistent call sites.
- **Severity:** Low  
- **Effort:** S  
- **Recommended fix:** Collapse to one util module; use everywhere user strings hit `innerHTML`.  
- **Risk of fixing:** Low; watch attribute vs text escaping.

### DUP-004
- **Location:** Genre label maps `src/domain/roadmap.js:3-9` vs `backend/state.js:7-13` (`rock-alt` vs `rock-alternative`)
- **Problem:** Divergent vocabularies between legacy and active code.
- **Severity:** Low (legacy unused)  
- **Effort:** S with DUP-002  
- **Recommended fix:** Remove legacy map.  
- **Risk of fixing:** None for active path.

---

## Dead code

### DEAD-001
- **Location:** `backend/chords.js`, `backend/state.js`, `backend/store.js` (no importers from active entry — see A-001 / `04-dependencies.md`)
- **Problem:** Dead runtime modules still in tree.  
- **Severity:** Medium  
- **Effort:** S  
- **Recommended fix:** Remove after short archive note in git history.  
- **Risk of fixing:** Low.

### DEAD-002
- **Location:** `eng.traineddata` (repo root); no references in `src/` / `riffle_web_app.html` (CDN Tesseract used instead — `riffle_web_app.html:961`)
- **Problem:** Likely unused OCR blob (~large binary).  
- **Severity:** Low  
- **Effort:** S  
- **Recommended fix:** Delete or document intentional local langPath wiring.  
- **Risk of fixing:** OCR still works via CDN lang download unless offline mode intended.

### DEAD-003
- **Location:** `package.json:10-12` `playwright` with no product tests under `tests/`
- **Problem:** DevDependency unused by `npm test`; only plausible consumers are `.impeccable/review/*.mjs`.  
- **Severity:** Low  
- **Effort:** S  
- **Recommended fix:** Keep if design workflow needs it; otherwise remove from package.json.  
- **Risk of fixing:** Breaks Impeccable capture scripts if they import playwright.

### DEAD-004
- **Location:** Spec 004 mic practice (`specs/004-mic-interactive-practice/*`) — no mic pitch/chord listen implementation; `getUserMedia` only for sheet camera (`src/app.js:4038-4042`)
- **Problem:** Spec without code (expected P2); risk of agents “implementing” against wrong API.  
- **Severity:** Low (process)  
- **Effort:** S (docs)  
- **Recommended fix:** Mark clearly unimplemented in AI guide / specs README status.  
- **Risk of fixing:** None.

### DEAD-005
- **Location:** `profile-store.js:98` `dayCount: 1`; displayed `src/app.js:2528`; import `app.js:2091`; **no increment** elsewhere in `src/`
- **Problem:** “Day N of your learning plan” never advances with practice — dead/misleading UX field.  
- **Severity:** Medium  
- **Effort:** S  
- **Recommended fix:** Increment on first practice of a local calendar day, or remove copy.  
- **Risk of fixing:** Low; clarify product meaning of “day”.

---

## Spaghetti / tight coupling

### SPAG-001
- **Location:** `src/app.js` (~4538 lines; functions from `:211` through `:4745`; `window` export `:4769-4897`)
- **Problem:** God module owns every feature’s UI state, rendering, and persistence glue; hard to change one feature safely.  
- **Severity:** High  
- **Effort:** L  
- **Recommended fix:** Split by feature controllers (`auth.js`, `practice-view.js`, `sheets-view.js`, …) keeping domain pure; replace `window` onclick with event delegation.  
- **Risk of fixing:** High — regression across all views; needs incremental extraction + manual QA.

### SPAG-002
- **Location:** Inline `onclick="..."` throughout `riffle_web_app.html` (e.g. `:98-99`, rail `:211+`) requiring `Object.assign(window, …)` (`src/app.js:4769`)
- **Problem:** Global mutable API surface; breaks encapsulation and tree-shaking; hard to type.  
- **Severity:** Medium  
- **Effort:** M  
- **Recommended fix:** Data-action attributes + single delegated listener; or minimal framework.  
- **Risk of fixing:** Medium — every button must be migrated.

### SPAG-003
- **Location:** `src/domain/roadmap.js:1` imports `LESSON_CONTENT` from `exercises.js`; `exercises.js` holds both curriculum text and session builders
- **Problem:** Curriculum content coupled to exercise session engine; roadmap generation pulls large drill tables.  
- **Severity:** Low–Medium  
- **Effort:** M  
- **Recommended fix:** Split `lesson-content.js` / `lesson-drills.js` from session math.  
- **Risk of fixing:** Medium for import paths/tests.

---

## Bad practices

### BAD-001
- **Location:** Widespread `innerHTML` assignment in `src/app.js` (e.g. `:412`, `:1146`, `:2542`, `:2567`)
- **Problem:** HTML-string UI is brittle; easy to miss escaping (see SEC-003).  
- **Severity:** Medium  
- **Effort:** L to eliminate; M to harden escaping  
- **Recommended fix:** Prefer `textContent`/DOM APIs or a tiny template helper that escapes by default.  
- **Risk of fixing:** Medium UX regressions.

### BAD-002
- **Location:** Password hashing `src/storage/profile-store.js:61-67` — SHA-256(`riffle:` + password), no per-user salt
- **Problem:** Weak local credential storage if XSS or disk theft occurs.  
- **Severity:** Medium (local-first context)  
- **Effort:** M  
- **Recommended fix:** Use salted hash (PBKDF2/scrypt via Web Crypto) before any cloud sync.  
- **Risk of fixing:** Breaks existing logins unless migrate-on-login.

### BAD-003
- **Location:** No bundler; CDN scripts for critical features (`riffle_web_app.html:960-961`)
- **Problem:** Version/pinning and offline/CSP issues; supply-chain depends on cdnjs/jsDelivr.  
- **Severity:** Medium  
- **Effort:** M  
- **Recommended fix:** Vendor pdf.js + tesseract into `vendor/` like Tailwind/Lucide.  
- **Risk of fixing:** Worker path config must stay correct.

---

## Performance

### PERF-001
- **Location:** Library media stored as data URLs inside profile JSON in localStorage (`library.js:8-11`, `profile-store.js:53-54`)
- **Problem:** Full profile rewrite on each persist; multi-page sheets up to ~12MB soft cap can stall main thread and hit quota.  
- **Severity:** High for power users  
- **Effort:** L  
- **Recommended fix:** Move media blobs to IndexedDB; keep metadata in profile.  
- **Risk of fixing:** Migration of existing profiles; import/export format change.

### PERF-002
- **Location:** Frequent `lucide.createIcons()` after many renders (`src/app.js` multiple calls e.g. `:341`, `:861`, `:4623`)
- **Problem:** Full-icon rescan cost on large DOM updates.  
- **Severity:** Low  
- **Effort:** S  
- **Recommended fix:** Scope `createIcons` to changed subtree or use static SVG.  
- **Risk of fixing:** Low.

### PERF-003
- **Location:** `renderAll()` cascades full view refreshes (`src/app.js:4611+`)
- **Problem:** Small state changes re-render unrelated panels.  
- **Severity:** Medium  
- **Effort:** M  
- **Recommended fix:** Per-view dirty flags after SPAG-001 split.  
- **Risk of fixing:** Missed updates / stale UI.

---

## Error handling gaps

### ERR-001
- **Location:** `importProfile` catch uses bare `alert` (`src/app.js:2097-2098`); many library flows set status strings inconsistently
- **Problem:** Weak structured error UX; corrupt partial imports possible before catch if logic throws mid-merge (merge is in try — OK) but validation is shallow.  
- **Severity:** Low  
- **Effort:** S  
- **Recommended fix:** Schema validate import payload; non-blocking toast.  
- **Risk of fixing:** Low.

### ERR-002
- **Location:** Server returns `detail: err?.message` on 500 (`assistant-server.js:358-362`)
- **Problem:** May leak internal error strings to clients.  
- **Severity:** Low  
- **Effort:** S  
- **Recommended fix:** Log server-side; return generic message.  
- **Risk of fixing:** Harder client debugging.

---

## Security concerns

### SEC-001
- **Location:** `backend/assistant-server.js:133-138` CORS `*`; chat handler forwards client `messages` (`:193-209`) without server-side system prompt enforcement
- **Problem:** If the server is exposed beyond localhost, anyone can burn the xAI key and inject prompts.  
- **Severity:** High (when bound/public)  
- **Effort:** M  
- **Recommended fix:** Bind localhost only by default; strip/replace system messages server-side; optional shared secret header; tighten CORS.  
- **Risk of fixing:** Breaks cross-origin demos.

### SEC-002
- **Location:** `profile-store.js:61-67` + `getProfile` returns `passwordHash` (`:168-172`) while `toPublic` strips it (`:151-155`)
- **Problem:** In-memory `currentUser` may retain hash; any future XSS dump of profile leaks password hashes.  
- **Severity:** Medium  
- **Effort:** S  
- **Recommended fix:** Never attach hash to `currentUser`; keep only in accounts map for auth.  
- **Risk of fixing:** Low if upsert still merges from store correctly.

### SEC-003
- **Location:** Dashboard injects library titles / activity without escape (`src/app.js:2549`, `:2574`)
- **Problem:** Stored XSS if a sheet title or practice summary contains HTML (titles are user-controlled via library).  
- **Severity:** Medium  
- **Effort:** S  
- **Recommended fix:** Use `escapeHtmlText` like sheets list (`:3398`).  
- **Risk of fixing:** Negligible.

### SEC-004
- **Location:** Vision API accepts large data URLs (`assistant-server.js:276-279` length check) with no auth
- **Problem:** Cost / DoS amplification against paid API key.  
- **Severity:** Medium (with SEC-001)  
- **Effort:** M  
- **Recommended fix:** Rate limit; localhost bind; payload quotas already partial.  
- **Risk of fixing:** Legitimate multi-page extracts throttled.

---

## Inconsistent patterns

### PAT-001
- **Location:** `specs/001-core-learning-loop/data-model.md:42` vs `src/domain/skill-check.js:79-91`
- **Problem:** Spec thresholds/question count outdated vs implementation.  
- **Severity:** Medium (for agents following specs)  
- **Effort:** S  
- **Recommended fix:** Update spec data-model to match code.  
- **Risk of fixing:** None to runtime.

### PAT-002
- **Location:** Spec roadmap `milestones` (`specs/001-…/data-model.md:50`) vs code `phases`/`lessons` (`roadmap.js:116-133`)
- **Problem:** Naming drift.  
- **Severity:** Medium  
- **Effort:** S  
- **Recommended fix:** Align spec terminology.  
- **Risk of fixing:** None to runtime.

### PAT-003
- **Location:** Mixed escape helpers and occasional raw interpolation (DUP-003 + SEC-003)
- **Problem:** No single escaping convention.  
- **Severity:** Medium  
- **Effort:** S–M  
- **Recommended fix:** Lint rule or shared `html.js` util.  
- **Risk of fixing:** Low.

### PAT-004
- **Location:** JSDoc typedefs in domain vs untyped `app.js` monster
- **Problem:** Types exist only as comments; no TypeScript/check.  
- **Severity:** Low  
- **Effort:** L for TS migration  
- **Recommended fix:** Optional JSDoc + `// @ts-check` on domain first.  
- **Risk of fixing:** Noise until cleaned.

---

## Missing types / tests

### TEST-001
- **Location:** No `tests/unit/profile-store.test.js` for `src/storage/profile-store.js`
- **Problem:** Auth, migration, validation untested despite being continuity-critical.  
- **Severity:** High  
- **Effort:** M  
- **Recommended fix:** Add memory-storage unit tests for signup/auth/migrate/corrupt JSON.  
- **Risk of fixing:** None.

### TEST-002
- **Location:** No tests for `backend/assistant-server.js`, `extract-scan.js`, `sheet-page-editor.js`, `app.js`
- **Problem:** Integration-heavy paths untested; regressions caught only manually.  
- **Severity:** Medium  
- **Effort:** L  
- **Recommended fix:** Pure helpers tested first; Playwright smoke for boot/auth/practice.  
- **Risk of fixing:** Flaky E2E if added carelessly.

### TEST-003
- **Location:** Unit suite currently green: 67 pass (`npm test` 2026-12-01)
- **Problem:** Good domain coverage, but false confidence for UI/server.  
- **Severity:** Info  
- **Effort:** —  
- **Recommended fix:** Keep domain tests; expand as modules split.  
- **Risk of fixing:** —

---

## Prioritized refactor plan

Value-to-risk ordered; batches are independent unless noted.

### Batch A — Quick security & hygiene (do first)
1. **SEC-003** — escape dashboard strings — **DONE** (2026-12-01; see `CLEANUP-PROGRESS.md`)
2. **SEC-002** — strip passwordHash from `currentUser` — **DONE**
3. **SEC-001** / **SEC-004** — localhost bind + server-side system prompt + CORS tighten — **DONE**
4. **DUP-001 / DEAD-001 / DUP-002** — remove legacy backend modules — **DONE** (files deleted)
5. **DEAD-002** — remove or wire `eng.traineddata` — **DONE** (deleted)
6. **DEAD-005** — fix or remove non-advancing `dayCount` copy — **DONE** (`advanceLearningDayIfNeeded`)
7. **PAT-001 / PAT-002** — sync specs to code — **DONE** 

### Batch B — Persistence & cost
7. **PERF-001** — IndexedDB for media (larger design) — **DONE** (`src/storage/media-store.js`; profile LS strips data URLs)
8. **BAD-002** — salted password hashes (before any sync) — **DONE** (PBKDF2 + migrate-on-login)
9. **BAD-003** — vendor CDN deps — **DONE** (`vendor/pdfjs`, `vendor/tesseract`)

### Batch C — Structural (after A)
10. **TEST-001** — profile-store tests — **DONE** (`tests/unit/profile-store.test.js`)
11. **DUP-003 / PAT-003** — unify HTML escape util — **DONE** (`src/ui/html.js`)
12. **PERF-002 / PERF-003** — scoped icons + selective render — **DONE** (`refreshIcons(root)`; `renderAll(sections?)`)
13. **SPAG-002** — event delegation — **DONE** (`data-action` + `dom-actions.js`; drag still on `window`)
14. **SPAG-001** — split `app.js` by feature — **PARTIAL** (extracted `ui/html`, `ui/icons`, `ui/dom-actions`; full view controllers still deferred)
15. **SPAG-003** — split exercises content — **DONE** (`src/domain/lesson-content.js`)

### Batch D — Longer horizon
16. **TEST-002** — smoke E2E with existing Playwright dep — **DONE** (`npm run test:e2e`)
17. **PAT-004** — gradual typing — **PARTIAL** (`// @ts-check` on `skill-check.js`, `transpose.js`)
18. **DEAD-003 / DEAD-004** — dependency/spec cleanup — **DONE** (keep Playwright for e2e/Impeccable; mark 004 unimplemented)

Batches A and B can proceed without waiting on C. Batch C should land behind tests (TEST-001) where possible.
