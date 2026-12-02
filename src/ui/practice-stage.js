import { parseStrumTokens, currentChordIndex } from '../domain/practice-runner.js';
import { lookupChord } from '../domain/chord-catalog.js';
import {
  DEFAULT_PRACTICE_DIAGRAM_SIZE,
  renderPracticeChordWindow
} from './chord-diagram.js';

/** Canonical size for primary chord diagrams (Practice Room + lessons). */
export const PRACTICE_DIAGRAM_SIZE = DEFAULT_PRACTICE_DIAGRAM_SIZE;

/**
 * Beat / subdivision markers for the practice stage header.
 * @param {{
 *   clock: object|null,
 *   running?: boolean,
 *   includeAnds?: boolean,
 *   beatsPerChord?: number
 * }} opts
 */
export function renderPracticeBeatDotsHtml({
  clock = null,
  running = false,
  includeAnds = false,
  beatsPerChord = 4
} = {}) {
  const count = Math.max(1, includeAnds ? 8 : beatsPerChord || 4);
  const active = clock ? clock.beat % count : 0;
  const labels = includeAnds
    ? ['1', '&', '2', '&', '3', '&', '4', '&']
    : Array.from({ length: count }, (_, i) => String(i + 1));

  return `
    <div class="practice-beat-dots" role="status" aria-live="polite"
         aria-label="${running ? `Beat ${labels[active]}` : 'Beat grid'}">
      ${labels
        .map((label, i) => {
          const isAnd = label === '&';
          const isActive = running && i === active;
          return `<span class="practice-beat-dot${isAnd ? ' is-and' : ''}${isActive ? ' is-active' : ''}"
                        data-beat="${escapeHtml(label)}"
                        aria-current="${isActive ? 'true' : 'false'}">
                    <span class="practice-beat-dot__mark" aria-hidden="true"></span>
                    <span class="practice-beat-dot__label">${escapeHtml(label)}</span>
                  </span>`;
        })
        .join('')}
    </div>
  `;
}

/**
 * Shared stage HTML for Practice Room and lesson drills.
 * @param {{
 *   session: { mode: string, label?: string, pattern?: string|null, chordProgression?: string[], summary?: string },
 *   clock: object|null,
 *   running?: boolean,
 *   capo?: { fret?: number, shapeChord?: string, soundingChord?: string }|null,
 *   diagramSize?: 'sm'|'md'|'lg',
 *   pageStart?: number|null,
 *   includeAnds?: boolean
 * }} opts
 */
export function renderSharedPracticeStageHtml({
  session,
  clock,
  running = false,
  capo = null,
  diagramSize = PRACTICE_DIAGRAM_SIZE,
  pageStart = null,
  includeAnds = false
} = {}) {
  if (!session) {
    return `<p class="text-sm text-app-muted text-center">No session ready.</p>`;
  }

  if (session.mode === 'strum') {
    const tokens = session.strumTokens?.length
      ? session.strumTokens
      : parseStrumTokens(session.pattern || '');
    const active = clock ? clock.strumIndex % Math.max(tokens.length, 1) : 0;
    const chords = session.chordProgression || [];
    const chordIdx =
      chords.length && clock
        ? Math.floor((clock.beat || 0) / Math.max(clock.beatsPerChord || 4, 1)) % chords.length
        : 0;
    const chordRow =
      chords.length > 0
        ? `<div class="pt-2 practice-chord-stage">${renderPracticeChordWindow(chords, chordIdx, lookupChord, {
            size: PRACTICE_DIAGRAM_SIZE,
            pageStart
          })}
           <p class="text-center text-xs text-app-muted mt-2">${chords.map(escapeHtml).join(' → ')}</p></div>`
        : '';
    return `
      <div class="text-center px-4 w-full space-y-3">
        <p class="text-xs text-app-muted uppercase tracking-wider">${escapeHtml(session.label || 'Strum')}</p>
        <div class="flex flex-wrap items-center justify-center gap-2">
          ${tokens
            .map(
              (t, i) =>
                `<span class="practice-beat-chip${i === active && running ? ' is-active' : ''}">${escapeHtml(t)}</span>`
            )
            .join('')}
        </div>
        ${session.pattern ? `<p class="text-xs text-app-muted">${escapeHtml(session.pattern)}</p>` : ''}
        ${chordRow}
      </div>
    `;
  }

  const chords = session.chordProgression || [];
  const activeIdx = clock ? currentChordIndex(clock) : 0;

  const capoBlock = capo
    ? `<p class="text-sm text-app-muted">Shape <span class="text-app-text font-medium">${escapeHtml(capo.shapeChord || '')}</span> at capo ${capo.fret ?? ''} sounds as <span class="text-app-accent font-medium">${escapeHtml(capo.soundingChord || '')}</span></p>`
    : '';

  const diagrams = chords.length
    ? renderPracticeChordWindow(chords, activeIdx, lookupChord, {
        size: PRACTICE_DIAGRAM_SIZE,
        pageStart
      })
    : '';

  const beatsPerChord = clock?.beatsPerChord || (includeAnds ? 8 : 4);

  return `
    <div class="w-full px-1 sm:px-2 space-y-4">
      <div class="text-center space-y-2">
        ${renderPracticeBeatDotsHtml({
          clock,
          running,
          includeAnds,
          beatsPerChord: includeAnds ? 8 : Math.min(beatsPerChord, 4)
        })}
        ${capoBlock}
      </div>
      <div class="practice-chord-stage">${diagrams}</div>
    </div>
  `;
}

/**
 * Shape-review row for lesson instructional cue (same sizing as Practice Room).
 * @param {string[]} symbols
 * @param {number} activeIndex
 * @param {string} [patternLabel]
 */
export function renderShapeReviewHtml(symbols, activeIndex = 0, patternLabel = 'Shape review') {
  const list = symbols || [];
  const diagrams = list.length
    ? renderPracticeChordWindow(list, activeIndex, lookupChord, {
        size: PRACTICE_DIAGRAM_SIZE
      })
    : '';
  return `
    <div class="space-y-3">
      <p class="text-xs text-app-muted uppercase tracking-wider">${escapeHtml(patternLabel)}</p>
      <div class="practice-chord-stage">${diagrams}</div>
    </div>
  `;
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
