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
  const item = {
    id: newId('lib'),
    title,
    type,
    textContent: input.textContent ?? null,
    mediaDataUrl: input.mediaDataUrl ?? null,
    byteSize,
    extractedChords: [],
    lastExtractAt: null,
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
