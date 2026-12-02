import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfileStore,
  STORAGE_ACCOUNTS,
  STORAGE_SESSION,
  hashPasswordLegacy,
  createPasswordHash,
  parsePasswordHash,
  PASSWORD_HASH_PREFIX
} from '../../src/storage/profile-store.js';

function memoryStorage() {
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    _mem: mem
  };
}

describe('profile-store', () => {
  /** @type {ReturnType<typeof createProfileStore>} */
  let store;
  /** @type {ReturnType<typeof memoryStorage>} */
  let storage;

  beforeEach(() => {
    storage = memoryStorage();
    store = createProfileStore(storage);
  });

  it('signs up, authenticates, and never returns passwordHash on public profiles', async () => {
    const created = await store.signup({
      displayName: 'Rob',
      email: 'Rob@Example.com',
      password: 'secret-pass'
    });
    assert.equal(created.email, 'rob@example.com');
    assert.equal(created.displayName, 'Rob');
    assert.equal('passwordHash' in created, false);

    const raw = JSON.parse(storage.getItem(STORAGE_ACCOUNTS));
    assert.ok(raw[created.id].passwordHash);
    assert.equal(parsePasswordHash(raw[created.id].passwordHash)?.kind, 'pbkdf2');
    assert.ok(String(raw[created.id].passwordHash).startsWith(`${PASSWORD_HASH_PREFIX}$`));

    const authed = await store.authenticate('rob@example.com', 'secret-pass');
    assert.equal(authed.id, created.id);
    assert.equal('passwordHash' in authed, false);

    const fetched = store.getProfile(created.id);
    assert.equal(fetched.id, created.id);
    assert.equal('passwordHash' in fetched, false);
  });

  it('preserves passwordHash when upserting a public (hash-stripped) profile', async () => {
    const created = await store.signup({
      displayName: 'Keep Hash',
      email: 'keep@example.com',
      password: 'abc12345'
    });
    const before = JSON.parse(storage.getItem(STORAGE_ACCOUNTS))[created.id].passwordHash;

    created.skillLevel = 'beginner';
    created.genres = ['rock-alt'];
    const saved = store.upsertProfile(created);
    assert.equal('passwordHash' in saved, false);
    assert.equal(saved.skillLevel, 'beginner');

    const after = JSON.parse(storage.getItem(STORAGE_ACCOUNTS))[created.id].passwordHash;
    assert.equal(after, before);
    await assert.doesNotReject(() => store.authenticate('keep@example.com', 'abc12345'));
  });

  it('rejects bad credentials and duplicate emails', async () => {
    await store.signup({ displayName: 'A', email: 'a@ex.com', password: 'pw' });
    await assert.rejects(
      () => store.authenticate('a@ex.com', 'wrong'),
      (err) => err.code === 'AUTH_FAILED'
    );
    await assert.rejects(
      () => store.signup({ displayName: 'B', email: 'a@ex.com', password: 'pw2' }),
      (err) => err.code === 'EMAIL_TAKEN'
    );
  });

  it('creates guests without email/password and restores session ids', () => {
    const guest = store.createGuest();
    assert.equal(guest.isGuest, true);
    assert.equal(guest.email, null);
    assert.equal('passwordHash' in guest, false);

    store.setSession(guest.id);
    assert.equal(store.getSession(), guest.id);
    assert.equal(store.getProfile(store.getSession()).id, guest.id);

    store.setSession(null);
    assert.equal(store.getSession(), null);
    assert.equal(storage.getItem(STORAGE_SESSION), null);
  });

  it('migrates legacy storage keys', () => {
    storage.setItem('riffle.accounts', JSON.stringify({
      u_legacy: {
        id: 'u_legacy',
        displayName: 'Legacy',
        email: null,
        isGuest: true,
        genres: [],
        preferences: {},
        practiceHistory: [],
        chordBank: [],
        library: [],
        dayCount: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    }));
    storage.setItem('riffle.session', 'u_legacy');

    const migrated = createProfileStore(storage);
    assert.equal(migrated.getSession(), 'u_legacy');
    assert.ok(storage.getItem(STORAGE_ACCOUNTS));
    assert.equal(migrated.getProfile('u_legacy').displayName, 'Legacy');
  });

  it('throws STORAGE_CORRUPT on bad JSON and validates skill/genres', () => {
    storage.setItem(STORAGE_ACCOUNTS, '{not-json');
    assert.throws(() => store.listProfiles(), (err) => err.code === 'STORAGE_CORRUPT');

    storage.setItem(STORAGE_ACCOUNTS, '{}');
    const guest = store.createGuest();
    guest.skillLevel = 'wizard';
    assert.throws(() => store.upsertProfile(guest), (err) => err.code === 'VALIDATION');

    guest.skillLevel = 'beginner';
    guest.genres = ['not-a-genre'];
    assert.throws(() => store.upsertProfile(guest), (err) => err.code === 'VALIDATION');
  });

  it('listProfiles returns public profiles only', async () => {
    await store.signup({ displayName: 'L', email: 'l@ex.com', password: 'pw' });
    const list = store.listProfiles();
    assert.equal(list.length, 1);
    assert.equal('passwordHash' in list[0], false);
  });

  it('migrates legacy unsalted hashes to PBKDF2 on successful login', async () => {
    const legacyHash = await hashPasswordLegacy('old-secret');
    const accounts = {
      u_old: {
        id: 'u_old',
        displayName: 'Legacy User',
        email: 'legacy@ex.com',
        passwordHash: legacyHash,
        isGuest: false,
        genres: [],
        preferences: {},
        practiceHistory: [],
        chordBank: [],
        library: [],
        dayCount: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    };
    storage.setItem(STORAGE_ACCOUNTS, JSON.stringify(accounts));

    const authed = await store.authenticate('legacy@ex.com', 'old-secret');
    assert.equal(authed.id, 'u_old');

    const stored = JSON.parse(storage.getItem(STORAGE_ACCOUNTS)).u_old.passwordHash;
    assert.equal(parsePasswordHash(stored)?.kind, 'pbkdf2');
    assert.notEqual(stored, legacyHash);

    await assert.doesNotReject(() => store.authenticate('legacy@ex.com', 'old-secret'));
    await assert.rejects(
      () => store.authenticate('legacy@ex.com', 'wrong'),
      (err) => err.code === 'AUTH_FAILED'
    );
  });

  it('createPasswordHash embeds salt and verifies', async () => {
    const record = await createPasswordHash('demo-pass');
    assert.equal(parsePasswordHash(record)?.kind, 'pbkdf2');
    const again = await createPasswordHash('demo-pass');
    assert.notEqual(record, again); // unique salts
  });
});
