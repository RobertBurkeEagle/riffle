# Feature: Shell & navigation

## Purpose

Provide the app chrome: rail nav, view switching, brand shell, dialogs, and global boot/session restore.

## Sub-features

- Collapsible left rail (`toggleShellRail`)
- View sections: overview, preferences, roadmap, chords, sheets, practice
- Auth gate + skill-check modal containers
- Skip link / a11y basics in HTML
- Local clock in sidebar

## Files involved

| File | Role |
|------|------|
| `riffle_web_app.html:85-240` | Shell markup, rail buttons `onclick="switchView(...)"` |
| `css/corridor.css` | Shell/rail/corridor layout |
| `src/app.js:1645-1654` | `toggleShellRail` |
| `src/app.js:2105-2124` | `renderSidebar`, `updateLocalClock` |
| `src/app.js:4611-4743` | `renderAll`, `switchView`, keyboard trap helpers |
| `src/app.js:4745-4909` | `boot`, `window` handler export |
| `fonts/*`, `vendor/*`, `DESIGN.md` | Visual system |

## Data flow

```mermaid
sequenceDiagram
  participant Boot as boot()
  participant Store as profile-store
  participant App as app.js
  participant DOM as view-section nodes
  Boot->>Store: getSession / getProfile
  alt has profile
    Boot->>App: enterApp(profile)
    App->>DOM: renderAll / switchView
  else no session
    Boot->>DOM: openDialog(auth-gate)
  end
  Note over DOM: Rail click → switchView(viewId)
```

## Inputs / outputs

- **In:** session id in localStorage; user clicks on rail.
- **Out:** visible view; persisted nothing for view id in active path ([UNVERIFIED] whether view id is persisted — legacy `backend/state.js:114-120` used sessionStorage `riffle-view`, not wired to current app).

## Dependencies

- Auth/profiles (`enterApp`)
- Every feature view’s `render*` function

## Known issues

- God-module: all navigation state lives in `app.js` (see SPAG-001).
- Inline `onclick` requires global `window` pollution (`src/app.js:4769`).
