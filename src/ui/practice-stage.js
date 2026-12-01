import { parseStrumTokens, currentChordIndex } from '../domain/practice-runner.js';
import { lookupChord } from '../domain/chord-catalog.js';
import { renderChordDiagramHtml, renderChordDiagramRow } from './chord-diagram.js';

/**
 * Shared stage HTML for Practice Room and lesson drills.
 * @param {{
 *   session: { mode: string, label?: string, pattern?: string|null, chordProgression?: string[], summary?: string },
 *   clock: object|null,
 *   running?: boolean,
 *   capo?: { fret?: number, shapeChord?: string, soundingChord?: string }|null,
 *   diagramSize?: 'sm'|'md'|'lg'
 * }} opts
 */
export function renderSharedPracticeStageHtml({
  session,
  clock,
  running = false,
  capo = null,
  diagramSize = 'sm'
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
        ? `<div class="pt-2">${renderChordDiagramRow(chords, chordIdx, lookupChord, { size: 'sm' })}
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
  const activeChord = chords[activeIdx] || chords[0] || '';
  const activeVoicing = activeChord ? lookupChord(activeChord) : null;

  const capoBlock = capo
    ? `<p class="text-sm text-app-muted">Shape <span class="text-app-text font-medium">${escapeHtml(capo.shapeChord || '')}</span> at capo ${capo.fret ?? ''} sounds as <span class="text-app-accent font-medium">${escapeHtml(capo.soundingChord || '')}</span></p>`
    : '';

  const diagrams =
    chords.length > 1
      ? renderChordDiagramRow(chords, activeIdx, lookupChord, { size: 'sm' })
      : renderChordDiagramHtml(activeVoicing, {
          size: diagramSize === 'sm' ? 'md' : diagramSize,
          active: true
        });

  return `
    <div class="w-full px-2 space-y-4">
      <div class="text-center space-y-1">
        <p class="text-xs text-app-muted uppercase tracking-wider">${escapeHtml(session.label || 'Chords')}</p>
        <p class="font-serif text-3xl sm:text-4xl font-semibold tracking-tightest ${running ? 'practice-active-chord' : ''}">${escapeHtml(activeChord)}</p>
        ${capoBlock}
      </div>
      <div class="flex items-center justify-center">${diagrams}</div>
      ${
        chords.length > 1
          ? `<p class="text-center text-xs text-app-muted">${chords.map(escapeHtml).join(' → ')} · 4 beats each</p>`
          : ''
      }
    </div>
  `;
}

/**
 * Shape-review row for lesson instructional cue (all shapes, highlight active).
 * @param {string[]} symbols
 * @param {number} activeIndex
 * @param {string} [patternLabel]
 */
export function renderShapeReviewHtml(symbols, activeIndex = 0, patternLabel = 'Shape review') {
  return `
    <div class="space-y-3">
      <p class="text-xs text-app-muted uppercase tracking-wider">${escapeHtml(patternLabel)}</p>
      ${renderChordDiagramRow(symbols || [], activeIndex, lookupChord, { size: 'sm' })}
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
