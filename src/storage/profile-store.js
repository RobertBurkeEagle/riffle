/** Profile store contract — localStorage adapter (browser) or injected Map-like storage (tests). */

export const STORAGE_ACCOUNTS = 'riffle.accounts.v1';
export const STORAGE_SESSION = 'riffle.session.v1';
const LEGACY_ACCOUNTS = 'riffle.accounts';
const LEGACY_SESSION = 'riffle.session';

const ALLOWED_SKILLS = new Set(['beginner', 'intermediate', 'advanced']);
const ALLOWED_GENRES = new Set([
  'acoustic-folk',
  'rock-alt',
  'jazz-blues',
  'metal',
  'classical'
]);

/** PBKDF2 params for local password hashes (BAD-002). */
export const PBKDF2_ITERATIONS = 100_000;
export const PASSWORD_HASH_PREFIX = 'pbkdf2-sha256';

function defaultStorage() {
  if (typeof localStorage !== 'undefined') return localStorage;
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex) {
  const clean = String(hex || '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Legacy unsalted SHA-256(`riffle:` + password) used before BAD-002.
 * @param {string} password
 */
export async function hashPasswordLegacy(password) {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode('riffle:' + password);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return bytesToHex(new Uint8Array(digest));
  }
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update('riffle:' + password).digest('hex');
}

async function pbkdf2Hex(password, saltBytes, iterations) {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(String(password)),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );
    return bytesToHex(new Uint8Array(bits));
  }
  const { pbkdf2 } = await import('node:crypto');
  const derived = await new Promise((resolve, reject) => {
    pbkdf2(String(password), Buffer.from(saltBytes), iterations, 32, 'sha256', (err, buf) => {
      if (err) reject(err);
      else resolve(buf);
    });
  });
  return Buffer.from(derived).toString('hex');
}

async function randomSalt(size = 16) {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const salt = new Uint8Array(size);
    crypto.getRandomValues(salt);
    return salt;
  }
  const { randomBytes } = await import('node:crypto');
  return new Uint8Array(randomBytes(size));
}

/**
 * Create a stored password record: pbkdf2-sha256$iterations$saltHex$hashHex
 * @param {string} password
 * @param {{ iterations?: number, saltBytes?: Uint8Array }} [opts]
 */
export async function createPasswordHash(password, opts = {}) {
  const iterations = opts.iterations || PBKDF2_ITERATIONS;
  const saltBytes = opts.saltBytes || (await randomSalt(16));
  const hashHex = await pbkdf2Hex(password, saltBytes, iterations);
  return `${PASSWORD_HASH_PREFIX}$${iterations}$${bytesToHex(saltBytes)}$${hashHex}`;
}

/**
 * @param {string|null|undefined} stored
 * @returns {{ kind: 'legacy', hash: string } | { kind: 'pbkdf2', iterations: number, saltHex: string, hashHex: string } | null }
 */
export function parsePasswordHash(stored) {
  if (!stored || typeof stored !== 'string') return null;
  if (/^[a-f0-9]{64}$/i.test(stored)) {
    return { kind: 'legacy', hash: stored.toLowerCase() };
  }
  const parts = stored.split('$');
  if (parts[0] === PASSWORD_HASH_PREFIX && parts.length === 4) {
    const iterations = Number(parts[1]);
    if (!Number.isFinite(iterations) || iterations < 1) return null;
    return {
      kind: 'pbkdf2',
      iterations,
      saltHex: parts[2],
      hashHex: parts[3].toLowerCase()
    };
  }
  return null;
}

/**
 * @param {string} password
 * @param {string} stored
 */
export async function verifyPasswordHash(password, stored) {
  const parsed = parsePasswordHash(stored);
  if (!parsed) return false;
  if (parsed.kind === 'legacy') {
    const legacy = await hashPasswordLegacy(password);
    return timingSafeEqualHex(legacy, parsed.hash);
  }
  const hashHex = await pbkdf2Hex(password, hexToBytes(parsed.saltHex), parsed.iterations);
  return timingSafeEqualHex(hashHex, parsed.hashHex);
}

/**
 * @param {Storage | ReturnType<typeof defaultStorage>} [storage]
 */
export function createProfileStore(storage = defaultStorage()) {
  function migrateLegacy() {
    const legacy = storage.getItem(LEGACY_ACCOUNTS);
    if (legacy && !storage.getItem(STORAGE_ACCOUNTS)) {
      storage.setItem(STORAGE_ACCOUNTS, legacy);
    }
    const legacySession = storage.getItem(LEGACY_SESSION);
    if (legacySession && !storage.getItem(STORAGE_SESSION)) {
      storage.setItem(STORAGE_SESSION, legacySession);
    }
  }

  function loadAccounts() {
    migrateLegacy();
    try {
      return JSON.parse(storage.getItem(STORAGE_ACCOUNTS) || '{}');
    } catch {
      const err = new Error('Profile storage is corrupt');
      err.code = 'STORAGE_CORRUPT';
      throw err;
    }
  }

  function saveAccounts(accounts) {
    storage.setItem(STORAGE_ACCOUNTS, JSON.stringify(accounts));
  }

  function uid() {
    return 'u_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  /** @deprecated Prefer createPasswordHash — kept for callers/tests that expect a hasher. */
  async function hashPassword(password) {
    return createPasswordHash(password);
  }

  function createProfile({ displayName, email, passwordHash, isGuest }) {
    return {
      id: uid(),
      displayName,
      email: email || null,
      passwordHash: passwordHash || null,
      isGuest: !!isGuest,
      skillLevel: null,
      genres: [],
      knownSongs: [],
      learningFocus: 'balanced',
      skillCheckDone: false,
      preferences: {
        continuousAiAdaptation: true,
        cloudSync: false,
        assistantEnabled: true
      },
      practiceHistory: [],
      learningPrompt: '',
      roadmap: null,
      roadmaps: [],
      activeRoadmapId: null,
      chordBank: [],
      library: [],
      dayCount: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function validateProfile(profile) {
    if (!profile?.id || !profile.displayName) {
      const err = new Error('Invalid profile');
      err.code = 'VALIDATION';
      throw err;
    }
    if (profile.skillLevel != null && !ALLOWED_SKILLS.has(profile.skillLevel)) {
      const err = new Error('Invalid skill level');
      err.code = 'VALIDATION';
      throw err;
    }
    if (profile.genres?.some((g) => !ALLOWED_GENRES.has(g))) {
      const err = new Error('Invalid genre');
      err.code = 'VALIDATION';
      throw err;
    }
  }

  function normalizeProfile(profile) {
    if (!profile) return profile;
    if (!Array.isArray(profile.roadmaps)) profile.roadmaps = [];
    if (!Array.isArray(profile.knownSongs)) profile.knownSongs = profile.knownSongs ? [profile.knownSongs].flat() : [];
    if (!profile.learningFocus) profile.learningFocus = 'balanced';
    if (profile.roadmap && profile.roadmaps.length === 0) {
      const legacy = { ...profile.roadmap };
      if (!legacy.id) {
        legacy.id = 'rm_' + Math.random().toString(36).slice(2, 10);
      }
      profile.roadmaps.push(legacy);
      profile.activeRoadmapId = legacy.id;
    }
    if (
      profile.activeRoadmapId &&
      !profile.roadmaps.some((r) => r.id === profile.activeRoadmapId)
    ) {
      profile.activeRoadmapId = profile.roadmaps[0]?.id || null;
    }
    if (!profile.activeRoadmapId && profile.roadmaps[0]) {
      profile.activeRoadmapId = profile.roadmaps[0].id;
    }
    profile.roadmap =
      profile.roadmaps.find((r) => r.id === profile.activeRoadmapId) ||
      profile.roadmaps[0] ||
      null;
    return profile;
  }

  function toPublic(profile) {
    if (!profile) return null;
    const { passwordHash, passwordSalt, ...rest } = profile;
    return rest;
  }

  return {
    STORAGE_ACCOUNTS,
    STORAGE_SESSION,
    hashPassword,
    createPasswordHash,
    createProfile,

    listProfiles() {
      const accounts = loadAccounts();
      return Object.values(accounts).map((p) => toPublic(normalizeProfile(p)));
    },

    getProfile(id) {
      const accounts = loadAccounts();
      const profile = accounts[id] || null;
      // Never hand passwordHash to session/UI callers (SEC-002).
      return profile ? toPublic(normalizeProfile(profile)) : null;
    },

    upsertProfile(profile) {
      validateProfile(profile);
      normalizeProfile(profile);
      const accounts = loadAccounts();
      const existing = accounts[profile.id] || {};
      const merged = {
        ...existing,
        ...profile,
        // Keep stored hash when callers persist a public (hash-stripped) profile.
        passwordHash: profile.passwordHash ?? existing.passwordHash ?? null,
        preferences: { ...existing.preferences, ...profile.preferences },
        chordBank: profile.chordBank ?? existing.chordBank ?? [],
        library: profile.library ?? existing.library ?? [],
        knownSongs: profile.knownSongs ?? existing.knownSongs ?? [],
        roadmaps: profile.roadmaps ?? existing.roadmaps ?? [],
        updatedAt: new Date().toISOString()
      };
      // Drop any accidental salt field; salt lives inside passwordHash record.
      delete merged.passwordSalt;
      normalizeProfile(merged);
      accounts[merged.id] = merged;
      saveAccounts(accounts);
      return toPublic(merged);
    },

    deleteProfile(id) {
      const accounts = loadAccounts();
      delete accounts[id];
      saveAccounts(accounts);
      if (this.getSession() === id) this.setSession(null);
    },

    getSession() {
      migrateLegacy();
      return storage.getItem(STORAGE_SESSION);
    },

    setSession(id) {
      if (id) storage.setItem(STORAGE_SESSION, id);
      else storage.removeItem(STORAGE_SESSION);
    },

    async authenticate(email, password) {
      const normalized = String(email || '').trim().toLowerCase();
      const accounts = loadAccounts();
      const match = Object.values(accounts).find((a) => a.email === normalized);
      if (!match?.passwordHash) {
        const err = new Error('Email or password is incorrect.');
        err.code = 'AUTH_FAILED';
        throw err;
      }
      const ok = await verifyPasswordHash(password, match.passwordHash);
      if (!ok) {
        const err = new Error('Email or password is incorrect.');
        err.code = 'AUTH_FAILED';
        throw err;
      }
      // Migrate legacy unsalted hashes to PBKDF2 on successful login.
      const parsed = parsePasswordHash(match.passwordHash);
      if (parsed?.kind === 'legacy') {
        match.passwordHash = await createPasswordHash(password);
        match.updatedAt = new Date().toISOString();
        accounts[match.id] = match;
        saveAccounts(accounts);
      }
      return toPublic(normalizeProfile(match));
    },

    async signup({ displayName, email, password }) {
      const normalized = String(email || '').trim().toLowerCase();
      if (!normalized || !password) {
        const err = new Error('Email and password are required.');
        err.code = 'VALIDATION';
        throw err;
      }
      const accounts = loadAccounts();
      if (Object.values(accounts).some((a) => a.email === normalized)) {
        const err = new Error('A profile with that email already exists.');
        err.code = 'EMAIL_TAKEN';
        throw err;
      }
      const passwordHash = await createPasswordHash(password);
      const profile = createProfile({
        displayName: (displayName || '').trim() || normalized.split('@')[0],
        email: normalized,
        passwordHash,
        isGuest: false
      });
      return this.upsertProfile(profile);
    },

    createGuest() {
      const profile = createProfile({
        displayName: 'Guest Player',
        email: null,
        passwordHash: null,
        isGuest: true
      });
      return this.upsertProfile(profile);
    }
  };
}
