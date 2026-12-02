/**
 * Upright guitar chord diagram SVG (nut at top, low E left → high e right).
 */

import { CHORD_ROOTS, pitchClassAt } from '../domain/chord-catalog.js';

const STRING_LABELS = ['E', 'A', 'D', 'G', 'B', 'e'];
const FRET_WINDOW = 4;
const ROOT_PC = Object.fromEntries(CHORD_ROOTS.map((r, i) => [r, i]));
const FLAT_TO_SHARP = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };

/** Visible full diagrams per practice-room page (5th slot is a faded preview). */
export const PRACTICE_CHORD_PAGE_SIZE = 4;

/**
 * @param {string[]} chords
 * @param {number} [pageSize]
 */
export function practiceChordPageCount(chords, pageSize = PRACTICE_CHORD_PAGE_SIZE) {
  const n = Array.isArray(chords) ? chords.length : 0;
  if (!n) return 0;
  return Math.ceil(n / Math.max(1, pageSize | 0));
}

/**
 * Slice a progression into a page of up to 4 chords plus an optional next-chord preview.
 * @param {string[]} chords
 * @param {number} activeIndex
 * @param {number} [pageSize]
 * @param {number|null} [pageStartOverride] force a page start (snapped to pageSize)
 * @returns {{ pageStart: number, page: string[], activeInPage: number, preview: string|null, pageCount: number }}
 */
export function practiceChordPage(
  chords,
  activeIndex,
  pageSize = PRACTICE_CHORD_PAGE_SIZE,
  pageStartOverride = null
) {
  const list = Array.isArray(chords) ? chords : [];
  const n = list.length;
  if (!n) return { pageStart: 0, page: [], activeInPage: -1, preview: null, pageCount: 0 };

  const size = Math.max(1, pageSize | 0);
  const idx = ((Number(activeIndex) || 0) % n + n) % n;
  const maxStart = Math.floor((n - 1) / size) * size;
  const autoStart = Math.floor(idx / size) * size;
  let pageStart = pageStartOverride == null ? autoStart : Number(pageStartOverride);
  if (!Number.isFinite(pageStart)) pageStart = autoStart;
  pageStart = Math.max(0, Math.min(maxStart, Math.floor(pageStart / size) * size));
  const page = list.slice(pageStart, pageStart + size);
  const previewIndex = pageStart + size;
  const onPage = idx >= pageStart && idx < pageStart + size;
  return {
    pageStart,
    page,
    activeInPage: onPage ? idx - pageStart : -1,
    preview: previewIndex < n ? list[previewIndex] : null,
    pageCount: practiceChordPageCount(list, size)
  };
}

/**
 * @param {object|null|undefined} voicing
 * @param {{ size?: 'sm'|'md'|'lg', active?: boolean, className?: string, showNotes?: boolean, compact?: boolean, label?: string|false }} [opts]
 * @returns {string} HTML
 */
export function renderChordDiagramHtml(voicing, opts = {}) {
  const size = opts.size || 'md';
  const active = Boolean(opts.active);
  const className = opts.className || '';
  const showNotes = Boolean(opts.showNotes);
  const compact = Boolean(opts.compact);
  if (!voicing || !Array.isArray(voicing.frets)) {
    return `<div class="chord-diagram chord-diagram--empty ${className}" aria-hidden="true"></div>`;
  }

  const dims = sizeDims(size, compact);
  const { frets, fingers, baseFret = 1, barre = null, symbol = '', notes = [], root } = voicing;
  const startFret = diagramStartFret(frets, baseFret);
  const showNut = startFret <= 1;
  const svg = buildSvg({
    frets,
    fingers,
    notes: showNotes ? notes : null,
    root,
    startFret,
    showNut,
    barre,
    dims,
    symbol,
    showStringLabels: !compact
  });
  const caption =
    opts.label === false ? '' : `<figcaption class="chord-diagram__label">${escapeHtml(opts.label || symbol)}</figcaption>`;
  const noteLine =
    !compact && voicing.notesText
      ? `<p class="chord-diagram__notes">${escapeHtml(voicing.notesText)}</p>`
      : '';

  return `
    <figure class="chord-diagram chord-diagram--${size}${active ? ' is-active' : ''}${compact ? ' chord-diagram--compact' : ''} ${className}" data-chord="${escapeAttr(symbol)}">
      ${caption}
      ${svg}
      ${noteLine}
    </figure>
  `;
}

/**
 * @param {number[]} frets
 * @param {number} baseFret
 */
function diagramStartFret(frets, baseFret) {
  const pressed = frets.filter((f) => typeof f === 'number' && f > 0);
  if (!pressed.length) return 1;
  const min = Math.min(...pressed);
  if (min <= 4 && (baseFret || 1) <= 2) return 1;
  return Math.max(1, baseFret || min);
}

function sizeDims(size, compact = false) {
  let dims;
  if (size === 'sm') {
    dims = { w: 72, h: 96, padX: 14, padTop: 16, padBottom: 16, fontsize: 5 };
  } else if (size === 'lg') {
    dims = { w: 160, h: 210, padX: 28, padTop: 28, padBottom: 28, fontsize: 13 };
  } else {
    dims = { w: 110, h: 148, padX: 20, padTop: 22, padBottom: 22, fontsize: 11 };
  }
  if (compact) {
    return {
      ...dims,
      w: Math.round(dims.w * 0.78),
      h: Math.round(dims.h * 0.72),
      padX: Math.max(8, Math.round(dims.padX * 0.75)),
      padTop: Math.max(10, Math.round(dims.padTop * 0.75)),
      padBottom: Math.max(8, Math.round(dims.padBottom * 0.45)),
      fontsize: Math.max(4, dims.fontsize - 1)
    };
  }
  return dims;
}

function rootPitchClass(root) {
  if (!root) return null;
  const sharp = FLAT_TO_SHARP[root] || root;
  return ROOT_PC[sharp] ?? null;
}

function isRootNote(root, stringIndex, fret) {
  const rootPc = rootPitchClass(root);
  if (rootPc == null) return false;
  const pc = pitchClassAt(stringIndex, fret);
  return pc != null && pc === rootPc;
}

function buildSvg({ frets, fingers, notes, root, startFret, showNut, barre, dims, symbol, showStringLabels = true }) {
  const { w, h, padX, padTop, padBottom, fontsize } = dims;
  const gridTop = padTop;
  const gridBottom = h - padBottom;
  const gridLeft = padX;
  const gridRight = w - padX;
  const gridH = gridBottom - gridTop;
  const gridW = gridRight - gridLeft;
  const stringCount = 6;
  const fretCount = FRET_WINDOW;
  const stringX = (i) => gridLeft + (gridW * i) / (stringCount - 1);
  const fretY = (f) => gridTop + (gridH * f) / fretCount;
  const dotR = Math.max(5, Math.min(10, gridW / 10));

  const parts = [];
  parts.push(
    `<svg class="chord-diagram__svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${escapeAttr(symbol || 'chord')}">`
  );

  // Board fill
  parts.push(
    `<rect x="${gridLeft}" y="${gridTop}" width="${gridW}" height="${gridH}" class="chord-diagram__board" rx="2" />`
  );

  // Nut or fret-position label
  if (showNut) {
    parts.push(
      `<line x1="${gridLeft}" y1="${gridTop}" x2="${gridRight}" y2="${gridTop}" class="chord-diagram__nut" />`
    );
  } else {
    parts.push(
      `<text x="${gridLeft - 4}" y="${gridTop + gridH / fretCount / 2}" text-anchor="end" dominant-baseline="middle" class="chord-diagram__fretnum" font-size="${fontsize}">${startFret}</text>`
    );
  }

  // Horizontal frets
  for (let f = 1; f <= fretCount; f++) {
    const y = fretY(f);
    parts.push(
      `<line x1="${gridLeft}" y1="${y}" x2="${gridRight}" y2="${y}" class="chord-diagram__fret" />`
    );
  }

  // Vertical strings
  for (let i = 0; i < stringCount; i++) {
    const x = stringX(i);
    parts.push(
      `<line x1="${x}" y1="${gridTop}" x2="${x}" y2="${gridBottom}" class="chord-diagram__string" />`
    );
  }

  // Fret numbers (open position only)
  if (showNut) {
    for (let f = 1; f <= fretCount; f++) {
      const y = (fretY(f - 1) + fretY(f)) / 2;
      parts.push(
        `<text x="${gridLeft - 5}" y="${y}" text-anchor="end" dominant-baseline="middle" class="chord-diagram__fretnum" font-size="${fontsize - 1}">${f}</text>`
      );
    }
  }

  // Barre visual
  if (barre != null && barre >= startFret && barre < startFret + fretCount) {
    const local = barre - startFret + 1;
    const y = (fretY(local - 1) + fretY(local)) / 2;
    const frettedIdx = frets
      .map((f, i) => (f === barre ? i : -1))
      .filter((i) => i >= 0);
    if (frettedIdx.length >= 2) {
      const x1 = stringX(Math.min(...frettedIdx));
      const x2 = stringX(Math.max(...frettedIdx));
      parts.push(
        `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="chord-diagram__barre" stroke-width="${dotR * 1.6}" />`
      );
    }
  }

  // Markers above nut / fretted dots (roots are squares)
  for (let i = 0; i < stringCount; i++) {
    const fret = frets[i];
    const finger = fingers?.[i];
    const x = stringX(i);
    const rootMark = isRootNote(root, i, fret);

    if (fret == null) {
      parts.push(
        `<text x="${x}" y="${gridTop - 6}" text-anchor="middle" class="chord-diagram__mute" font-size="${fontsize + 2}" font-weight="700">×</text>`
      );
      continue;
    }

    if (fret === 0) {
      const openR = dotR * 0.55;
      if (rootMark) {
        const side = openR * 2;
        parts.push(
          `<rect x="${x - side / 2}" y="${gridTop - 7 - side / 2}" width="${side}" height="${side}" class="chord-diagram__open chord-diagram__open--root" fill="none" />`
        );
      } else {
        parts.push(
          `<circle cx="${x}" cy="${gridTop - 7}" r="${openR}" class="chord-diagram__open" fill="none" />`
        );
      }
      continue;
    }

    if (fret < startFret || fret >= startFret + fretCount) continue;
    const local = fret - startFret + 1;
    const y = (fretY(local - 1) + fretY(local)) / 2;
    const noteLabel = notes?.[i];
    const label =
      noteLabel != null && noteLabel !== ''
        ? String(noteLabel)
        : finger && finger > 0
          ? String(finger)
          : '';
    if (rootMark) {
      const side = dotR * 2;
      parts.push(
        `<rect x="${x - side / 2}" y="${y - side / 2}" width="${side}" height="${side}" class="chord-diagram__dot chord-diagram__dot--root" rx="1" />`
      );
    } else {
      parts.push(`<circle cx="${x}" cy="${y}" r="${dotR}" class="chord-diagram__dot" />`);
    }
    if (label) {
      parts.push(
        `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" class="chord-diagram__finger" font-size="${Math.max(8, fontsize - (String(label).length > 1 ? 2 : 0))}" font-weight="700">${escapeHtml(label)}</text>`
      );
    }
  }

  // String labels
  if (showStringLabels) {
    for (let i = 0; i < stringCount; i++) {
      parts.push(
        `<text x="${stringX(i)}" y="${h - 4}" text-anchor="middle" class="chord-diagram__string-label" font-size="${fontsize - 1}">${STRING_LABELS[i]}</text>`
      );
    }
  }

  parts.push('</svg>');
  return parts.join('');
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/'/g, '&#39;');
}

/** Default diagram size for primary practice / lesson rows. */
export const DEFAULT_PRACTICE_DIAGRAM_SIZE = 'lg';

/**
 * Row of diagrams for a progression (Practice Room sizing by default).
 * @param {string[]} symbols
 * @param {number} activeIndex
 * @param {(symbol: string) => object|null} lookup
 * @param {{ size?: 'sm'|'md'|'lg', paged?: boolean }} [opts]
 */
export function renderChordDiagramRow(symbols, activeIndex, lookup, opts = {}) {
  const size = opts.size || DEFAULT_PRACTICE_DIAGRAM_SIZE;
  if (opts.paged) {
    return renderPracticeChordWindow(symbols, activeIndex, lookup, { size });
  }
  const items = (symbols || [])
    .map((symbol, i) => {
      const voicing = lookup(symbol);
      return renderChordDiagramHtml(voicing, {
        size,
        active: i === activeIndex,
        className: 'chord-diagram--inline'
      });
    })
    .join('');
  return `<div class="chord-diagram-row chord-diagram-row--practice" role="list">${items}</div>`;
}

/**
 * Practice-room window: up to 4 full diagrams + optional small faded next-chord preview.
 * Full diagrams use a fixed 5-chord slot width and stay centered when fewer are shown.
 * @param {string[]} symbols
 * @param {number} activeIndex
 * @param {(symbol: string) => object|null} lookup
 * @param {{ size?: 'sm'|'md'|'lg', pageStart?: number|null }} [opts]
 */
export function renderPracticeChordWindow(symbols, activeIndex, lookup, opts = {}) {
  const size = opts.size || DEFAULT_PRACTICE_DIAGRAM_SIZE;
  const pageStart = opts.pageStart == null ? null : opts.pageStart;
  const { page, activeInPage, preview } = practiceChordPage(
    symbols,
    activeIndex,
    PRACTICE_CHORD_PAGE_SIZE,
    pageStart
  );
  const items = page
    .map((symbol, i) =>
      renderChordDiagramHtml(lookup(symbol), {
        size,
        active: i === activeInPage,
        className: 'chord-diagram--inline'
      })
    )
    .join('');
  const previewHtml = preview
    ? renderChordDiagramHtml(lookup(preview), {
        size: 'sm',
        active: false,
        compact: true,
        className: 'chord-diagram--inline chord-diagram--preview'
      })
    : '';
  return `<div class="chord-diagram-row chord-diagram-row--practice" role="list">${items}${previewHtml}</div>`;
}
