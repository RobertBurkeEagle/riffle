# 05 — Integrations

## HTTP APIs (local server)

Implemented in `backend/assistant-server.js:341-387`.

| Method | Path | Handler | Upstream |
|--------|------|---------|----------|
| POST | `/api/assistant/chat` | `handleAssistantChat` `:176` | `POST {XAI_BASE_URL}/chat/completions` `:156-165` |
| POST | `/api/assistant/extract-chords` | `handleExtractChords` `:244` | same completions endpoint with image_url content `:291-304` |
| OPTIONS | those paths | CORS 204 `:345-351` | — |
| GET/HEAD | `/*` | `serveStatic` `:93`, `:380` | local filesystem |

Client callers:

- Chat: `src/domain/assistant.js:84-88`
- Extract: `src/domain/extract-scan.js:192-198`

## Third-party services

| Service | Env / URL | Purpose | Call sites |
|---------|-----------|---------|------------|
| xAI Grok | `XAI_API_KEY`, `XAI_BASE_URL` (default `https://api.x.ai/v1`), `XAI_MODEL` (default `grok-4.3`) | Chat + vision chord labels | `assistant-server.js:50-52`, `156-165` |
| cdnjs pdf.js | `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js` (+ worker) | PDF parsing | `riffle_web_app.html:960`, `extract-scan.js:27-28` |
| jsDelivr tesseract.js | `https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js` | OCR | `riffle_web_app.html:961` |

## Browser platform APIs

| API | Purpose | Call sites |
|-----|---------|------------|
| `localStorage` | Profiles, session, assistant panel size | `profile-store.js:17-24`; `app.js:1197-1205` |
| `crypto.subtle` / `node:crypto` | Password hash | `profile-store.js:61-71` |
| `AudioContext` | Metronome | `app.js:1383-1391` |
| `navigator.mediaDevices.getUserMedia` | Sheet camera (video) | `app.js:4038-4042` |
| `FileReader` / Object URLs | Import profile / files | `app.js:2056+`, extract-scan |
| `fetch` | Assistant + vision | assistant.js, extract-scan.js |
| `indexedDB` | **Legacy only** `backend/store.js:6-14` | unused by active app |

## Environment variables

| Variable | Required | Default | Reader |
|----------|----------|---------|--------|
| `XAI_API_KEY` | For assistant/vision | `''` → HTTP 503 | `assistant-server.js:50`, `.env.example:2` |
| `XAI_BASE_URL` | No | `https://api.x.ai/v1` | `:51`, `.env.example:5` |
| `XAI_MODEL` | No | `grok-4.3` | `:52`, `.env.example:6` |
| `PORT` | No | `5173` | `:8` |

`.env` loaded by `loadEnvFile()` (`assistant-server.js:28-48`); does not override already-set process env (`:44`).

## Auth to integrations

- xAI: Bearer token from env (`:161`).
- Local APIs: **no user auth**; CORS `Access-Control-Allow-Origin: *` (`:133-138`).
- Static files: path traversal mitigated by `safeStaticPath` (`:71-90`).

## Offline / failure modes

| Integration | Failure behavior |
|-------------|------------------|
| Missing API key | 503 JSON `NO_API_KEY` (`:177-181`, `:245-249`) |
| Network to xAI | 502 `UPSTREAM_NETWORK` (`:211-217`) |
| Vision retries | client retries in `extractChordsViaVision` (`extract-scan.js:186-203`) then OCR fallback elsewhere in pipeline |
| CDN blocked | PDF/OCR features fail with “failed to load” errors (`extract-scan.js:294`) |
