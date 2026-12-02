/**
 * Personal sheet/song library CRUD + accept-into-chord-bank.
 */

import { upsertChordBankEntry, normalizeSymbol, parseChordSymbol } from './chord-catalog.js';
import { extractChordsFromText } from './extract-text.js';

export const LIBRARY_MEDIA_CAP_BYTES = Math.floor(1.5 * 1024 * 1024);
/** Soft budget for multi-page preview images stored on a library item. */
export const LIBRARY_PAGES_CAP_BYTES = Math.floor(12 * 1024 * 1024);
export const LIBRARY_MAX_PAGES = 12;

function nowIso() {
  return new Date().toISOString();
}

function newId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizePages(pages, mediaDataUrl) {
  const list = Array.isArray(pages)
    ? pages.map((p) => String(p || '').trim()).filter(Boolean)
    : [];
  if (!list.length && mediaDataUrl && String(mediaDataUrl).startsWith('data:image')) {
    return [String(mediaDataUrl)];
  }
  return list;
}

function estimateDataUrlBytes(dataUrl) {
  if (!dataUrl) return 0;
  const comma = String(dataUrl).indexOf(',');
  const payload = comma >= 0 ? String(dataUrl).slice(comma + 1) : String(dataUrl);
  return Math.ceil((payload.length * 3) / 4);
}

/**
 * @param {object[]} library
 * @param {{
 *   title: string,
 *   type?: 'text'|'image'|'pdf'|'note',
 *   textContent?: string|null,
 *   mediaDataUrl?: string|null,
 *   mediaPages?: string[],
 *   byteSize?: number,
 *   folderId?: string|null,
 *   notes?: string,
 *   tags?: string[],
 *   favorite?: boolean,
 *   extractedChords?: string[],
 *   lastExtractAt?: string|null
 * }} input
 */
export function addLibraryItem(library, input = {}) {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('Title is required.');
  const type = input.type || 'text';
  const mediaPages = normalizePages(input.mediaPages, input.mediaDataUrl);
  const mediaDataUrl = mediaPages[0] || input.mediaDataUrl || null;
  const pageBytes = mediaPages.reduce((sum, page) => sum + estimateDataUrlBytes(page), 0);
  const byteSize = mediaPages.length
    ? pageBytes || Number(input.byteSize) || 0
    : Number(input.byteSize) || estimateDataUrlBytes(mediaDataUrl) || 0;
  if (mediaPages.length && pageBytes > LIBRARY_PAGES_CAP_BYTES) {
    throw new Error('Sheet pages are too large to store on this device (max ~12 MB).');
  }
  if (!mediaPages.length && byteSize > LIBRARY_MEDIA_CAP_BYTES && mediaDataUrl) {
    throw new Error('File is too large to store on this device (max ~1.5 MB).');
  }
  if (mediaPages.length > LIBRARY_MAX_PAGES) {
    throw new Error(`Sheets can have at most ${LIBRARY_MAX_PAGES} pages.`);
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
    mediaDataUrl,
    mediaPages,
    byteSize,
    folderId: input.folderId ?? null,
    notes: String(input.notes || '').trim(),
    tags,
    favorite: Boolean(input.favorite),
    extractedChords: Array.isArray(input.extractedChords) ? input.extractedChords.slice() : [],
    extractedProgression: Array.isArray(input.extractedProgression)
      ? input.extractedProgression.slice()
      : [],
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
 * Normalize legacy items so callers can always read mediaPages / folderId.
 * @param {object} item
 */
export function normalizeLibraryItem(item) {
  if (!item) return null;
  const mediaPages = normalizePages(item.mediaPages, item.mediaDataUrl);
  const extractedChords = Array.isArray(item.extractedChords) ? item.extractedChords.slice() : [];
  const extractedProgression = Array.isArray(item.extractedProgression)
    ? item.extractedProgression.slice()
    : extractedChords.slice();
  return {
    ...item,
    folderId: item.folderId ?? null,
    mediaPages,
    mediaDataUrl: mediaPages[0] || item.mediaDataUrl || null,
    extractedChords,
    extractedProgression
  };
}

/**
 * Unique symbols in first-seen order.
 * @param {string[]} symbols
 */
export function uniqueChordOrder(symbols) {
  const out = [];
  const seen = new Set();
  for (const raw of symbols || []) {
    const normalized = normalizeSymbol(raw);
    if (!parseChordSymbol(normalized) || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

/**
 * Practice order for a library item (full progression when available).
 * @param {object|null|undefined} item
 */
export function practiceChordsForItem(item) {
  const normalized = normalizeLibraryItem(item);
  if (!normalized) return [];
  if (normalized.extractedProgression?.length) return normalized.extractedProgression.slice();
  return (normalized.extractedChords || []).slice();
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
  const current = normalizeLibraryItem(list[index]);
  const nextPages =
    patch.mediaPages !== undefined
      ? normalizePages(patch.mediaPages, patch.mediaDataUrl ?? current.mediaDataUrl)
      : normalizePages(current.mediaPages, patch.mediaDataUrl ?? current.mediaDataUrl);
  if (nextPages.length > LIBRARY_MAX_PAGES) {
    throw new Error(`Sheets can have at most ${LIBRARY_MAX_PAGES} pages.`);
  }
  const next = {
    ...current,
    ...patch,
    id: current.id,
    mediaPages: nextPages,
    mediaDataUrl:
      patch.mediaDataUrl !== undefined
        ? patch.mediaDataUrl || nextPages[0] || null
        : nextPages[0] || current.mediaDataUrl || null,
    folderId: patch.folderId !== undefined ? patch.folderId || null : current.folderId,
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
 * @param {{ progression?: string[] }} [opts]
 */
export function acceptChords(library, chordBank, itemId, symbols, opts = {}) {
  const progression = [];
  for (const raw of opts.progression || symbols || []) {
    const normalized = normalizeSymbol(raw);
    if (!parseChordSymbol(normalized)) continue;
    progression.push(normalized);
  }
  // Unique list from the review UI wins for membership/order of first appearance.
  const fromReview = uniqueChordOrder(symbols);
  const cleaned = fromReview.length ? fromReview : uniqueChordOrder(progression);
  const allowed = new Set(cleaned);
  const savedProgression = (progression.length ? progression : cleaned).filter((symbol) =>
    allowed.has(symbol)
  );
  const updated = updateLibraryItem(library, itemId, {
    extractedChords: cleaned,
    extractedProgression: savedProgression.length ? savedProgression : cleaned.slice(),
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
  const source = normalizeLibraryItem(getLibraryItem(library, id));
  if (!source) return { library: Array.isArray(library) ? library.slice() : [], item: null };
  return addLibraryItem(library, {
    title: `${source.title} (copy)`,
    type: source.type,
    textContent: source.textContent,
    mediaDataUrl: source.mediaDataUrl,
    mediaPages: source.mediaPages,
    byteSize: source.byteSize,
    folderId: source.folderId,
    notes: source.notes,
    tags: source.tags,
    favorite: false,
    extractedChords: source.extractedChords,
    extractedProgression: source.extractedProgression,
    lastExtractAt: source.lastExtractAt
  });
}

/**
 * @param {object[]} library
 * @param {{
 *   query?: string,
 *   filter?: 'all'|'chords'|'favorites'|'text'|'image'|'pdf'|'note',
 *   sort?: 'updated'|'title'|'created',
 *   folderId?: string|null|'__all__'|'__unfiled__'
 * }} [opts]
 */
export function queryLibraryItems(library, opts = {}) {
  const query = String(opts.query || '')
    .trim()
    .toLowerCase();
  const filter = opts.filter || 'all';
  const sort = opts.sort || 'updated';
  let items = listLibraryItems(library).map(normalizeLibraryItem);

  if (opts.folderId === '__unfiled__') {
    items = items.filter((item) => !item.folderId);
  } else if (opts.folderId && opts.folderId !== '__all__') {
    items = items.filter((item) => item.folderId === opts.folderId);
  }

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
  const items = (Array.isArray(library) ? library : []).map(normalizeLibraryItem);
  return {
    total: items.length,
    withChords: items.filter((item) => (item.extractedChords || []).length > 0).length,
    favorites: items.filter((item) => item.favorite).length,
    chordCount: items.reduce((sum, item) => sum + (item.extractedChords || []).length, 0)
  };
}

/** Preset outline colors for library folders. */
export const FOLDER_COLORS = [
  { id: 'route', label: 'Teal', hex: '#355e57' },
  { id: 'clay', label: 'Clay', hex: '#a65d4e' },
  { id: 'amber', label: 'Amber', hex: '#c9954a' },
  { id: 'moss', label: 'Moss', hex: '#4a6840' },
  { id: 'signal', label: 'Copper', hex: '#d4894a' },
  { id: 'slate', label: 'Slate', hex: '#5c6570' },
  { id: 'rose', label: 'Rose', hex: '#a85b6a' },
  { id: 'indigo', label: 'Indigo', hex: '#4f5d8a' }
];

const FOLDER_COLOR_IDS = new Set(FOLDER_COLORS.map((color) => color.id));

/**
 * @param {string|null|undefined} color
 * @returns {string|null}
 */
export function normalizeFolderColor(color) {
  if (!color) return null;
  const id = String(color).trim().toLowerCase();
  return FOLDER_COLOR_IDS.has(id) ? id : null;
}

/**
 * @param {string|null|undefined} color
 */
export function folderColorHex(color) {
  const id = normalizeFolderColor(color);
  if (!id) return null;
  return FOLDER_COLORS.find((entry) => entry.id === id)?.hex || null;
}

/**
 * @param {object} folder
 */
export function normalizeLibraryFolder(folder) {
  if (!folder) return null;
  return {
    ...folder,
    color: normalizeFolderColor(folder.color)
  };
}

/**
 * Preserve manual folder order (drag-and-drop).
 * @param {object[]} folders
 */
export function listLibraryFolders(folders) {
  return (Array.isArray(folders) ? folders.slice() : []).map(normalizeLibraryFolder);
}

/**
 * Move a folder so it sits before `targetId`, or at the end when target is null.
 * @param {object[]} folders
 * @param {string} sourceId
 * @param {string|null} targetId
 */
export function reorderLibraryFolders(folders, sourceId, targetId) {
  const list = Array.isArray(folders) ? folders.slice() : [];
  const from = list.findIndex((folder) => folder.id === sourceId);
  if (from < 0) return list;
  if (sourceId === targetId) return list;
  const [moved] = list.splice(from, 1);
  if (!targetId) {
    list.push(moved);
    return list;
  }
  let to = list.findIndex((folder) => folder.id === targetId);
  if (to < 0) {
    list.push(moved);
    return list;
  }
  list.splice(to, 0, moved);
  return list;
}

/**
 * @param {object[]} folders
 * @param {{ name: string, color?: string|null }} input
 */
export function addLibraryFolder(folders, input = {}) {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Folder name is required.');
  const stamp = nowIso();
  const folder = {
    id: newId('fld'),
    name,
    color: normalizeFolderColor(input.color),
    createdAt: stamp,
    updatedAt: stamp
  };
  const list = Array.isArray(folders) ? folders.slice() : [];
  list.push(folder);
  return { folders: list, folder };
}

/**
 * @param {object[]} folders
 * @param {string} id
 * @param {{ name?: string, color?: string|null }} patch
 */
export function updateLibraryFolder(folders, id, patch = {}) {
  const list = Array.isArray(folders) ? folders.slice() : [];
  const index = list.findIndex((folder) => folder.id === id);
  if (index < 0) return { folders: list, folder: null };
  const current = normalizeLibraryFolder(list[index]);
  const name =
    patch.name !== undefined ? String(patch.name || '').trim() : current.name;
  if (!name) throw new Error('Folder name is required.');
  const next = {
    ...current,
    ...patch,
    id: current.id,
    name,
    color:
      patch.color !== undefined ? normalizeFolderColor(patch.color) : current.color,
    updatedAt: nowIso()
  };
  list[index] = next;
  return { folders: list, folder: next };
}

/**
 * Delete a folder and optionally clear folderId on library items.
 * @param {object[]} folders
 * @param {object[]} library
 * @param {string} id
 */
export function deleteLibraryFolder(folders, library, id) {
  const nextFolders = (Array.isArray(folders) ? folders : []).filter((folder) => folder.id !== id);
  const nextLibrary = (Array.isArray(library) ? library : []).map((item) =>
    item.folderId === id ? { ...item, folderId: null, updatedAt: nowIso() } : item
  );
  return { folders: nextFolders, library: nextLibrary };
}

/**
 * @param {object[]} folders
 * @param {string} id
 */
export function getLibraryFolder(folders, id) {
  return (folders || []).find((folder) => folder.id === id) || null;
}

/**
 * Image preview pages for a sheet (legacy mediaDataUrl counts as page 1).
 * @param {object} item
 */
export function getSheetPages(item) {
  const normalized = normalizeLibraryItem(item);
  if (!normalized) return [];
  return normalized.mediaPages || [];
}
