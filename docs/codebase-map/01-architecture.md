# 01 — Architecture

## What the app is

Riffle is a **local-first guitar learning web app**: profiles, skill check, genre-aware roadmaps, lesson player, practice room (metronome/chords/strum), personal sheet library with chord extraction into a chord bank, a template learning prompt, and an optional floating AI assistant (xAI Grok via a small Node proxy). Cloud sync and mic play-along are deferred (specs 003/004).

Evidence: `README.md:1-44`, `PRODUCT.md:13-32`, `specs/README.md:15-22`.

## Stack

| Layer | Choice | Evidence |
|-------|--------|----------|
| UI | Single HTML shell + imperative DOM/HTML string rendering | `riffle_web_app.html:1-40`, `src/app.js:109-150` |
| Language | Vanilla ES modules (`"type": "module"`) | `package.json:5-8` |
| CSS | Vendored Tailwind browser runtime + `css/corridor.css` | `riffle_web_app.html:7-40`, `css/corridor.css` |
| Icons | Vendored Lucide | `riffle_web_app.html:39` |
| Server | Node `http` static + API (no Express) | `backend/assistant-server.js:1-8`, `341-393` |
| Persistence | `localStorage` profiles (not IndexedDB in active path) | `src/storage/profile-store.js:2-5`, `17-25` |
| OCR / PDF | CDN pdf.js + CDN Tesseract.js | `riffle_web_app.html:960-961` |
| LLM | xAI Chat Completions (`XAI_*` env) | `backend/assistant-server.js:50-52`, `156-165` |
| Tests | Node built-in test runner | `package.json:8`, `tests/unit/*.test.js` |
| Bundler / TS | **None** | `package.json:6-12` (A-007) |

## Entry points

1. **Human / browser:** `npm start` → `backend/assistant-server.js` listens on `PORT` (default 5173) → open `/riffle_web_app.html` (`README.md:23-31`, `backend/assistant-server.js:8`, `389-392`).
2. **HTML boot:** scripts load Tailwind, Lucide, pdf.js, Tesseract, then `./src/app.js` as module (`riffle_web_app.html:960-962`).
3. **App boot:** `boot()` restores session or opens auth gate; assigns many handlers onto `window` for inline `onclick` (`src/app.js:4745-4909`).
4. **Tests:** `npm test` → `node --test tests/unit/*.test.js` (`package.json:8`).

## Folder structure (runtime-relevant)

```
riffle_web_app.html     # markup shell + CDN/vendor scripts
css/corridor.css        # product styles
fonts/, assets/, vendor/
src/
  app.js                # UI orchestration (god module)
  storage/profile-store.js
  domain/               # pure(ish) domain logic
  ui/                   # HTML render helpers (diagrams, stage, sheet editor)
backend/
  assistant-server.js   # static + xAI proxy (active)
  chords.js, state.js, store.js  # legacy (unused by entry)
tests/unit/
```

## Routing / navigation

No client router library. Views are toggled by `switchView(viewId)` showing/hiding `.view-section` nodes in the HTML shell (`src/app.js:4626+`; rail buttons in `riffle_web_app.html:211-226`). View ids observed in shell: Overview (dashboard), Preferences, Roadmap, Chords, Sheets, Practice Room.

## State management

- **Profile as source of truth:** `currentUser` in `src/app.js` module scope; persisted via `createProfileStore()` → `localStorage` keys `riffle.accounts.v1` / `riffle.session.v1` (`src/app.js:109`, `211-215`; `src/storage/profile-store.js:2-5`).
- **Ephemeral UI state:** dozens of module-level `let`s (practice clock, lesson drill, finder selection, sheet editor, etc.) (`src/app.js:113-150+`).
- **No Redux/Vue/React.** Re-render pattern: mutate state → call `renderX()` / `renderAll()` that write `innerHTML`.

## Data layer

| Concern | Module | Store |
|---------|--------|-------|
| Accounts / session | `profile-store.js` | localStorage |
| Roadmaps / skill / prefs | fields on profile | same |
| Chord bank / library | arrays on profile | same (data URLs for media — size caps in `library.js:8-11`) |
| Assistant chat | in-memory in `app.js` (+ panel size in localStorage `riffle.assistantPanelSize`) | `src/app.js:1173-1205` |
| Legacy workspace | `backend/store.js` IndexedDB `riffle` | **unused** by active app |

## External services

| Service | Role |
|---------|------|
| xAI Grok API | Chat assistant + vision chord extract (`backend/assistant-server.js:156-338`) |
| Cloudflare CDN (pdf.js) | PDF parse worker/lib (`riffle_web_app.html:960`, `extract-scan.js:27-28`) |
| jsDelivr (tesseract.js) | OCR fallback (`riffle_web_app.html:961`) |
| Camera (`getUserMedia`) | Sheet camera scan (`src/app.js:4038-4042`) |
| Web Audio | Metronome clicks (`src/app.js:1383-1391`) |

## Auth model

Local email+password profiles with **SHA-256 of `riffle:` + password** (no salt/pepper beyond prefix); guest profiles without password (`src/storage/profile-store.js:61-72`, `212-258`). Server does **not** authenticate users; API is open CORS `*` for assistant routes (`backend/assistant-server.js:133-138`).

## Environment variables

| Var | Used by | Default |
|-----|---------|---------|
| `XAI_API_KEY` | `assistant-server.js:50` | empty → 503 |
| `XAI_BASE_URL` | `:51` | `https://api.x.ai/v1` |
| `XAI_MODEL` | `:52` | `grok-4.3` |
| `PORT` | `:8` | `5173` |

Loaded from `.env` via custom parser (`backend/assistant-server.js:28-48`). Documented in `.env.example:1-6`.

## Layer diagram

```mermaid
flowchart TB
  subgraph Browser
    HTML["riffle_web_app.html"]
    APP["src/app.js"]
    DOM["domain/* + ui/*"]
    LS[(localStorage profiles)]
    CDN["pdf.js + Tesseract CDN"]
    WA[Web Audio]
    CAM[getUserMedia]
    HTML --> APP
    APP --> DOM
    APP --> LS
    APP --> CDN
    APP --> WA
    APP --> CAM
    APP -->|"fetch /api/assistant/*"| API
  end

  subgraph Node["backend/assistant-server.js"]
    API["/api/assistant/chat\n/api/assistant/extract-chords"]
    STATIC[Static file server]
    ENV[.env XAI_*]
  end

  API --> XAI["xAI chat/completions"]
  ENV --> API
  STATIC --> HTML
```

## Major coupling note

Almost all features funnel through `src/app.js` (~4500+ lines). Domain modules are relatively pure and testable; the HTML shell + `window` handlers tightly couple markup to controller functions (`src/app.js:4769-4897`). See `06-findings.md` (SPAG-*).
