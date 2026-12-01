/**
 * Personal sheet/song library CRUD + accept-into-chord-bank.
 */

import { upsertChordBankEntry, normalizeSymbol, parseChordSymbol } from './chord-catalog.js';
import { extractChordsFromText } from './extract-text.js';

export const LIBRARY_MEDIA_CAP_BYTES = Math.floor(1.5 * 1024 * 1024);

function nowIso() {
  return new Date().toISOString();
}

function newId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * @param {object[]} library
 * @param {{ title: string, type?: 'text'|'image'|'pdf'|'note', textContent?: string|null, mediaDataUrl?: string|null, byteSize?: number }} input
 */
export function addLibraryItem(library, input = {}) {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('Title is required.');
  const type = input.type || 'text';
  const byteSize = Number(input.byteSize) || 0;
  if (byteSize > LIBRARY_MEDIA_CAP_BYTES && input.mediaDataUrl) {
    throw new Error('File is too large to store on this device (max ~1.5 MB).');
  }
  const stamp = nowIso();
  const tags = Array.isArray(input.tags)
    ? input.tags.map((t) => String(t).trim()).filter(Boolean)
    : [];
  const item = {
    id: newId('lib'),
    title,
    type,
    textContent: input.textContent ?? null,
    mediaDataUrl: input.mediaDataUrl ?? null,
    byteSize,
    notes: String(input.notes || '').trim(),
    tags,
    favorite: Boolean(input.favorite),
    extractedChords: Array.isArray(input.extractedChords) ? input.extractedChords.slice() : [],
    lastExtractAt: input.lastExtractAt ?? null,
    createdAt: stamp,
    updatedAt: stamp
  };
  const list = Array.isArray(library) ? library.slice() : [];
  list.unshift(item);
  return { library: list, item };
}

/**
 * @param {object[]} library
 */
export function listLibraryItems(library) {
  return (Array.isArray(library) ? library.slice() : []).sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  );
}

/**
 * @param {object[]} library
 * @param {string} id
 */
export function getLibraryItem(library, id) {
  return (library || []).find((item) => item.id === id) || null;
}

/**
 * @param {object[]} library
 * @param {string} id
 * @param {object} patch
 */
export function updateLibraryItem(library, id, patch = {}) {
  const list = Array.isArray(library) ? library.slice() : [];
  const index = list.findIndex((item) => item.id === id);
  if (index < 0) return { library: list, item: null };
  const next = {
    ...list[index],
    ...patch,
    id: list[index].id,
    updatedAt: nowIso()
  };
  list[index] = next;
  return { library: list, item: next };
}

/**
 * @param {object[]} library
 * @param {string} id
 */
export function deleteLibraryItem(library, id) {
  return (Array.isArray(library) ? library : []).filter((item) => item.id !== id);
}

/**
 * @param {string|{ text?: string, textContent?: string }} source
 */
export function extractChords(source) {
  if (typeof source === 'string') return extractChordsFromText(source);
  const text = source?.text ?? source?.textContent ?? '';
  return extractChordsFromText(text);
}

/**
 * @param {object[]} library
 * @param {object[]} chordBank
 * @param {string} itemId
 * @param {string[]} symbols
 */
export function acceptChords(library, chordBank, itemId, symbols) {
  const cleaned = [];
  const seen = new Set();
  for (const raw of symbols || []) {
    const normalized = normalizeSymbol(raw);
    if (!parseChordSymbol(normalized)) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    cleaned.push(normalized);
  }
  const updated = updateLibraryItem(library, itemId, {
    extractedChords: cleaned,
    lastExtractAt: nowIso()
  });
  let bank = Array.isArray(chordBank) ? chordBank.slice() : [];
  const created = [];
  for (const symbol of cleaned) {
    const result = upsertChordBankEntry(bank, symbol, { sourceLibraryId: itemId });
    bank = result.bank;
    if (result.created) created.push(result.entry);
  }
  return {
    library: updated.library,
    item: updated.item,
    chordBank: bank,
    created
  };
}

/**
 * Sanitize user-edited review symbols (keep order, drop invalid blanks).
 * @param {string[]} symbols
 */
export function sanitizeReviewSymbols(symbols) {
  const out = [];
  for (const raw of symbols || []) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const normalized = normalizeSymbol(trimmed);
    if (!parseChordSymbol(normalized)) continue;
    out.push(normalized);
  }
  return out;
}

/**
 * @param {object[]} library
 * @param {string} id
 */
export function duplicateLibraryItem(library, id) {
  const source = getLibraryItem(library, id);
  if (!source) return { library: Array.isArray(library) ? library.slice() : [], item: null };
  return addLibraryItem(library, {
    title: `${source.title} (copy)`,
    type: source.type,
    textContent: source.textContent,
    mediaDataUrl: source.mediaDataUrl,
    byteSize: source.byteSize,
    notes: source.notes,
    tags: source.tags,
    favorite: false,
    extractedChords: source.extractedChords,
    lastExtractAt: source.lastExtractAt
  });
}

/**
 * @param {object[]} library
 * @param {{
 *   query?: string,
 *   filter?: 'all'|'chords'|'favorites'|'text'|'image'|'pdf'|'note',
 *   sort?: 'updated'|'title'|'created'
 * }} [opts]
 */
export function queryLibraryItems(library, opts = {}) {
  const query = String(opts.query || '')
    .trim()
    .toLowerCase();
  const filter = opts.filter || 'all';
  const sort = opts.sort || 'updated';
  let items = listLibraryItems(library);

  if (filter === 'chords') {
    items = items.filter((item) => (item.extractedChords || []).length > 0);
  } else if (filter === 'favorites') {
    items = items.filter((item) => item.favorite);
  } else if (filter === 'text' || filter === 'image' || filter === 'pdf' || filter === 'note') {
    items = items.filter((item) => item.type === filter);
  }

  if (query) {
    items = items.filter((item) => {
      const hay = [
        item.title,
        item.notes,
        item.type,
        ...(item.tags || []),
        ...(item.extractedChords || []),
        item.textContent || ''
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(query);
    });
  }

  if (sort === 'title') {
    items = items.slice().sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  } else if (sort === 'created') {
    items = items.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }
  return items;
}

/**
 * @param {object[]} library
 */
export function libraryStats(library) {
  const items = Array.isArray(library) ? library : [];
  return {
    total: items.length,
    withChords: items.filter((item) => (item.extractedChords || []).length > 0).length,
    favorites: items.filter((item) => item.favorite).length,
    chordCount: items.reduce((sum, item) => sum + (item.extractedChords || []).length, 0)
  };
}
