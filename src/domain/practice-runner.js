/**
 * Timed practice session helpers — beat clocks, chord advance, strum tokens.
 * Audio clicks stay in the app layer (Web Audio); this module is pure timing/state.
 */

/**
 * @param {number} bpm
 * @returns {number}
 */
export function msPerBeat(bpm) {
  const n = Number(bpm) || 80;
  return Math.round(60000 / Math.max(40, Math.min(200, n)));
}

/**
 * Parse a strum pattern string into per-beat tokens (skips spaces and dashes as rests).
 * Example: "D D U U D U" → ['D','D','U','U','D','U']
 * @param {string} pattern
 * @returns {string[]}
 */
export function parseStrumTokens(pattern = '') {
  return String(pattern)
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t && t !== '-');
}

/**
 * Create a runnable practice clock state.
 * @param {{
 *   mode: 'chord' | 'strum',
 *   bpm: number,
 *   beatsPerChord?: number,
 *   chordCount?: number,
 *   strumTokens?: string[]
 * }} opts
 */
export function createPracticeClock({
  mode = 'chord',
  bpm = 85,
  beatsPerChord = 4,
  chordCount = 2,
  strumTokens = []
} = {}) {
  const tokens = mode === 'strum' ? (strumTokens.length ? strumTokens : ['D']) : [];
  return {
    mode,
    bpm,
    beatsPerChord: Math.max(1, beatsPerChord),
    chordCount: Math.max(1, chordCount),
    strumTokens: tokens,
    beat: 0,
    chordIndex: 0,
    strumIndex: 0,
    running: false,
    loopsCompleted: 0
  };
}

/**
 * Advance one beat; returns updated clock + UI hints (does not mutate input).
 * @param {ReturnType<typeof createPracticeClock>} clock
 */
export function tickPracticeClock(clock) {
  if (!clock) return null;
  const next = { ...clock, beat: clock.beat + 1 };
  const hints = { chordChanged: false, loopCompleted: false, accent: false };

  if (next.mode === 'chord') {
    const localBeat = next.beat % next.beatsPerChord;
    hints.accent = localBeat === 0;
    if (next.beat > 0 && localBeat === 0) {
      next.chordIndex = (next.chordIndex + 1) % next.chordCount;
      hints.chordChanged = true;
      if (next.chordIndex === 0) {
        next.loopsCompleted += 1;
        hints.loopCompleted = true;
      }
    }
    next.strumIndex = 0;
  } else {
    const len = Math.max(next.strumTokens.length, 1);
    next.strumIndex = next.beat % len;
    hints.accent = next.strumIndex === 0;
    if (next.beat > 0 && next.strumIndex === 0) {
      next.loopsCompleted += 1;
      hints.loopCompleted = true;
    }
  }

  return { clock: next, hints };
}

/**
 * Which chord index is current for display (0-based).
 * @param {ReturnType<typeof createPracticeClock>} clock
 */
export function currentChordIndex(clock) {
  return clock?.chordIndex ?? 0;
}

/**
 * @param {ReturnType<typeof createPracticeClock>} clock
 */
export function currentStrumToken(clock) {
  if (!clock?.strumTokens?.length) return '';
  return clock.strumTokens[clock.strumIndex % clock.strumTokens.length];
}
