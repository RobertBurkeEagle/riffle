# Feature: Floating AI assistant

## Purpose

Optional chat coach (Grok via local proxy) contextualized with skill, genres, learning prompt slice, and current lesson title. Labeled as guidance, not hearing the player.

## Sub-features

- Launcher + resizable panel (size in localStorage)
- Preference `assistantEnabled`
- History capped client-side
- Clear chat

## Files involved

| File | Role |
|------|------|
| `src/domain/assistant.js` | System prompt, history cap, `askAssistant` fetch |
| `backend/assistant-server.js:176-242` | `/api/assistant/chat` → xAI |
| `src/app.js:1114-1322` | UI, resize, send/clear |
| `riffle_web_app.html:940-957` | Panel + launcher markup |
| `tests/unit/assistant.test.js` | Unit tests (prompt/history; not live API) |
| `.env.example` | API key docs |

## Data flow

```mermaid
sequenceDiagram
  participant UI as Assistant panel
  participant Dom as assistant.js
  participant Srv as assistant-server
  participant XAI as api.x.ai
  UI->>Dom: askAssistant({messages, profile, lessonTitle})
  Dom->>Dom: buildAssistantSystemPrompt + cap history
  Dom->>Srv: POST /api/assistant/chat
  Srv->>XAI: chat/completions Bearer XAI_API_KEY
  XAI-->>Srv: choices[0].message.content
  Srv-->>Dom: { reply }
  Dom-->>UI: string reply
```

## Inputs / outputs

- **In:** user message; profile; optional lesson title; `XAI_API_KEY`.
- **Out:** assistant reply string; errors as chat “error” role messages (`app.js:1312-1316`).

## Dependencies

- Learning prompt (context slice)
- Lesson player (title)
- Preferences toggle
- Server must be `npm start` (not plain static host)

## Known issues

- No auth on API; CORS `*` (`assistant-server.js:133-138`).
- Client can pass arbitrary `messages` array — server does not re-bind system prompt server-side (client builds system in `assistant.js:74-80`; server forwards body messages as-is `:193-209`) — **prompt injection / key abuse if exposed** (SEC).
