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
 *   strumTokens?: string[],
 *   beat?: number,
 *   chordIndex?: number,
 *   strumIndex?: number,
 *   loopsCompleted?: number,
 *   running?: boolean
 * }} opts
 */
export function createPracticeClock({
  mode = 'chord',
  bpm = 85,
  beatsPerChord = 4,
  chordCount = 2,
  strumTokens = [],
  beat = 0,
  chordIndex = 0,
  strumIndex = 0,
  loopsCompleted = 0,
  running = false
} = {}) {
  const tokens = mode === 'strum' ? (strumTokens.length ? strumTokens : ['D']) : [];
  const bpc = Math.max(1, beatsPerChord);
  const count = Math.max(1, chordCount);
  return {
    mode,
    bpm,
    beatsPerChord: bpc,
    chordCount: count,
    strumTokens: tokens,
    beat: Math.max(0, Number(beat) || 0),
    chordIndex: ((Number(chordIndex) || 0) % count + count) % count,
    strumIndex: tokens.length
      ? ((Number(strumIndex) || 0) % tokens.length + tokens.length) % tokens.length
      : 0,
    running: !!running,
    loopsCompleted: Math.max(0, Number(loopsCompleted) || 0)
  };
}

/**
 * Remap an absolute beat index when beats-per-chord changes (e.g. 4 ↔ 8 for &s).
 * Keeps the same chord-cycle count and proportional position within the chord.
 * @param {number} beat
 * @param {number} oldBeatsPerChord
 * @param {number} newBeatsPerChord
 */
export function remapPracticeBeat(beat, oldBeatsPerChord, newBeatsPerChord) {
  const n = Math.max(0, Number(beat) || 0);
  const oldBpc = Math.max(1, Number(oldBeatsPerChord) || 1);
  const newBpc = Math.max(1, Number(newBeatsPerChord) || 1);
  if (oldBpc === newBpc) return n;
  const cycles = Math.floor(n / oldBpc);
  const local = n % oldBpc;
  const newLocal = Math.floor((local * newBpc) / oldBpc);
  return cycles * newBpc + newLocal;
}

/**
 * Rebuild a clock for new session params while keeping playhead / loop progress.
 * Returns a fresh clock if modes differ or there is no prior clock.
 * @param {ReturnType<typeof createPracticeClock>|null|undefined} prev
 * @param {Parameters<typeof createPracticeClock>[0]} nextOpts
 */
export function continuePracticeClock(prev, nextOpts = {}) {
  if (!prev || prev.mode !== (nextOpts.mode || 'chord')) {
    return createPracticeClock(nextOpts);
  }
  const nextBpc = Math.max(1, nextOpts.beatsPerChord ?? prev.beatsPerChord ?? 4);
  return createPracticeClock({
    ...nextOpts,
    beat: remapPracticeBeat(prev.beat, prev.beatsPerChord, nextBpc),
    chordIndex: prev.chordIndex,
    strumIndex: prev.strumIndex,
    loopsCompleted: prev.loopsCompleted,
    running: prev.running
  });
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
    // 8+ ticks per chord = eighth-note (&) subdivision: accent downbeats, soft on &s.
    hints.accent = next.beatsPerChord > 4 ? localBeat % 2 === 0 : localBeat === 0;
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
