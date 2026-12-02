# Feature: Auth & profiles

## Purpose

Local-device accounts (sign-in / create profile / guest) with session restore so practice continuity survives reloads on the same browser.

## Sub-features

- Sign-in / signup tabs
- Guest continue
- Sign out
- Profile shape defaults + roadmap migration on load
- Password hashing (SHA-256 with `riffle:` prefix)

## Files involved

| File | Role |
|------|------|
| `riffle_web_app.html:88-160` | Auth gate UI |
| `src/storage/profile-store.js:1-260` | Storage keys, CRUD, auth, guest, migrate legacy keys |
| `src/app.js:211-364` | `persistCurrentUser`, `handleAuthSubmit`, `continueAsGuest`, `enterApp`, `signOut` |
| `src/app.js:4745-4767` | Session restore in `boot` |
| `specs/001-core-learning-loop/contracts/profile-store.md` | Contract |
| `specs/001-core-learning-loop/data-model.md` | Spec data model |

## Data flow

```mermaid
sequenceDiagram
  participant UI as Auth gate
  participant App as app.js
  participant Store as profile-store
  participant LS as localStorage
  UI->>App: handleAuthSubmit / continueAsGuest
  App->>Store: authenticate | signup | createGuest
  Store->>Store: hashPassword
  Store->>LS: riffle.accounts.v1 / riffle.session.v1
  Store-->>App: profile
  App->>App: enterApp → ensureProfileShape → renderAll
```

## Inputs / outputs

- **In:** email, password, display name; or guest.
- **Out:** `currentUser` profile object (public fields; passwordHash stripped via `toPublic` on list, but `getProfile` returns full record including hash — `profile-store.js:151-172`).

## Dependencies

- Skill check (first-run may open after enter)
- Preferences / learning prompt refresh on enter
- All features that call `persistCurrentUser`

## Known issues

- SEC: unsalted SHA-256 local passwords (`profile-store.js:61-67`) — device-local but weak if storage stolen.
- `getProfile` does not strip `passwordHash` unlike `listProfiles`/`toPublic` (`:168-172` vs `:151-155`).
- Guest and named profiles share same store; no server auth.
