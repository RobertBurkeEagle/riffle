/**
 * Library media blobs in IndexedDB (PERF-001).
 * Profile localStorage keeps metadata only; runtime hydrates pages/data URLs.
 */

export const MEDIA_DB_NAME = 'riffle.media.v1';
export const MEDIA_STORE_NAME = 'libraryMedia';

/**
 * @param {unknown} item
 */
export function libraryItemHasEmbeddedMedia(item) {
  if (!item || typeof item !== 'object') return false;
  const dataUrl = item.mediaDataUrl;
  if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) return true;
  const pages = Array.isArray(item.mediaPages) ? item.mediaPages : [];
  return pages.some((p) => typeof p === 'string' && p.startsWith('data:'));
}

/**
 * Strip bulky media fields for localStorage persistence.
 * @param {object[]} library
 */
export function stripLibraryMedia(library) {
  return (Array.isArray(library) ? library : []).map((item) => {
    const pages = Array.isArray(item.mediaPages)
      ? item.mediaPages.map((p) => String(p || '').trim()).filter(Boolean)
      : [];
    const embedded = libraryItemHasEmbeddedMedia(item);
    const pageCount =
      pages.length ||
      (typeof item.mediaDataUrl === 'string' && item.mediaDataUrl ? 1 : 0) ||
      Number(item.mediaPageCount) ||
      0;
    return {
      ...item,
      mediaDataUrl: null,
      mediaPages: [],
      mediaPageCount: pageCount,
      hasMedia: Boolean(embedded || item.hasMedia || pageCount > 0)
    };
  });
}

function mediaKey(profileId, itemId) {
  return `${profileId}::${itemId}`;
}

function memoryBackend() {
  /** @type {Map<string, { mediaDataUrl: string|null, mediaPages: string[], updatedAt: string }>} */
  const map = new Map();
  return {
    async put(profileId, itemId, payload) {
      map.set(mediaKey(profileId, itemId), {
        mediaDataUrl: payload.mediaDataUrl || null,
        mediaPages: Array.isArray(payload.mediaPages) ? payload.mediaPages.slice() : [],
        updatedAt: new Date().toISOString()
      });
    },
    async get(profileId, itemId) {
      return map.get(mediaKey(profileId, itemId)) || null;
    },
    async delete(profileId, itemId) {
      map.delete(mediaKey(profileId, itemId));
    },
    async listItemIds(profileId) {
      const prefix = `${profileId}::`;
      return [...map.keys()]
        .filter((k) => k.startsWith(prefix))
        .map((k) => k.slice(prefix.length));
    },
    async deleteProfile(profileId) {
      const prefix = `${profileId}::`;
      for (const key of [...map.keys()]) {
        if (key.startsWith(prefix)) map.delete(key);
      }
    }
  };
}

/**
 * @param {IDBFactory | null | undefined} [indexedDB]
 */
function idbBackend(indexedDB) {
  if (!indexedDB) return null;

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(MEDIA_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          db.createObjectStore(MEDIA_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }

  /**
   * @template T
   * @param {IDBTransactionMode} mode
   * @param {(store: IDBObjectStore) => IDBRequest | void} fn
   */
  async function withStore(mode, fn) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(MEDIA_STORE_NAME, mode);
        const store = tx.objectStore(MEDIA_STORE_NAME);
        let req;
        try {
          req = fn(store);
        } catch (err) {
          reject(err);
          return;
        }
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      });
    } finally {
      db.close();
    }
  }

  return {
    async put(profileId, itemId, payload) {
      const value = {
        mediaDataUrl: payload.mediaDataUrl || null,
        mediaPages: Array.isArray(payload.mediaPages) ? payload.mediaPages.slice() : [],
        updatedAt: new Date().toISOString()
      };
      await withStore('readwrite', (store) => store.put(value, mediaKey(profileId, itemId)));
    },
    async get(profileId, itemId) {
      const value = await withStore('readonly', (store) => store.get(mediaKey(profileId, itemId)));
      return value || null;
    },
    async delete(profileId, itemId) {
      await withStore('readwrite', (store) => store.delete(mediaKey(profileId, itemId)));
    },
    async listItemIds(profileId) {
      const prefix = `${profileId}::`;
      const keys = await withStore('readonly', (store) => store.getAllKeys());
      return (keys || [])
        .map((k) => String(k))
        .filter((k) => k.startsWith(prefix))
        .map((k) => k.slice(prefix.length));
    },
    async deleteProfile(profileId) {
      const ids = await this.listItemIds(profileId);
      await Promise.all(ids.map((itemId) => this.delete(profileId, itemId)));
    }
  };
}

/**
 * @param {{ indexedDB?: IDBFactory | null, backend?: ReturnType<typeof memoryBackend> }} [opts]
 */
export function createMediaStore(opts = {}) {
  const backend =
    opts.backend ||
    idbBackend(opts.indexedDB !== undefined ? opts.indexedDB : globalThis.indexedDB) ||
    memoryBackend();

  return {
    /**
     * Write media for all library items; remove orphaned keys for this profile.
     * @param {string} profileId
     * @param {object[]} library
     */
    async syncProfileLibrary(profileId, library) {
      if (!profileId) return;
      const list = Array.isArray(library) ? library : [];
      const keep = new Set();
      for (const item of list) {
        if (!item?.id) continue;
        const pages = Array.isArray(item.mediaPages)
          ? item.mediaPages.map((p) => String(p || '').trim()).filter(Boolean)
          : [];
        const mediaDataUrl =
          (typeof item.mediaDataUrl === 'string' && item.mediaDataUrl) || pages[0] || null;
        if (!mediaDataUrl && !pages.length) {
          await backend.delete(profileId, item.id);
          continue;
        }
        keep.add(item.id);
        await backend.put(profileId, item.id, {
          mediaDataUrl,
          mediaPages: pages.length ? pages : mediaDataUrl ? [mediaDataUrl] : []
        });
      }
      const existing = await backend.listItemIds(profileId);
      for (const itemId of existing) {
        if (!keep.has(itemId)) await backend.delete(profileId, itemId);
      }
    },

    /**
     * Attach stored media onto library items (leave already-embedded items alone).
     * @param {string} profileId
     * @param {object[]} library
     */
    async hydrateLibrary(profileId, library) {
      const list = Array.isArray(library) ? library : [];
      if (!profileId) return list;
      const out = [];
      for (const item of list) {
        if (!item?.id || libraryItemHasEmbeddedMedia(item)) {
          out.push(item);
          continue;
        }
        const stored = await backend.get(profileId, item.id);
        if (!stored) {
          out.push(item);
          continue;
        }
        const pages = Array.isArray(stored.mediaPages)
          ? stored.mediaPages.filter(Boolean)
          : [];
        out.push({
          ...item,
          mediaPages: pages,
          mediaDataUrl: stored.mediaDataUrl || pages[0] || null,
          mediaPageCount: pages.length || item.mediaPageCount || 0,
          hasMedia: true
        });
      }
      return out;
    },

    async deleteItem(profileId, itemId) {
      if (!profileId || !itemId) return;
      await backend.delete(profileId, itemId);
    },

    async deleteProfile(profileId) {
      if (!profileId) return;
      await backend.deleteProfile(profileId);
    }
  };
}

/** Shared browser singleton (lazy). */
let defaultStore = null;

export function getMediaStore() {
  if (!defaultStore) defaultStore = createMediaStore();
  return defaultStore;
}
