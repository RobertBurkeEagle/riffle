import { clampTranspose, transposeProgression } from './transpose.js';

/** @typedef {'easy' | 'standard' | 'challenge'} Difficulty */
/** @typedef {'chord' | 'strum'} ExerciseMode */
/** @typedef {'beginner' | 'intermediate' | 'advanced'} SkillLevel */

export { LESSON_CONTENT, LESSON_DRILLS } from './lesson-content.js';
const CHORD_PRESETS = {
  easy: {
    beginner: ['G', 'Em'],
    intermediate: ['G', 'C', 'D'],
    advanced: ['Am', 'Fmaj7']
  },
  standard: {
    beginner: ['G', 'C', 'D', 'Em'],
    intermediate: ['Fmaj7', 'E7'],
    advanced: ['Dm7', 'G7', 'Cmaj7']
  },
  challenge: {
    beginner: ['G', 'C', 'D', 'Em', 'Am'],
    intermediate: ['Fmaj7', 'E7', 'Am', 'Dm'],
    advanced: ['Bm7b5', 'E7b9', 'Am9']
  }
};

const STRUM_PRESETS = {
  easy: { pattern: 'D - D - D - D -', bpm: 70, label: 'Downstrokes on the beat' },
  standard: { pattern: 'D D U U D U', bpm: 85, label: 'Basic folk/rock groove' },
  challenge: { pattern: 'D X U X D U X U', bpm: 100, label: 'Muted syncopation' }
};

/**
 * @param {SkillLevel | null | undefined} skill
 * @returns {Difficulty}
 */
export function defaultDifficultyForSkill(skill) {
  if (skill === 'advanced') return 'challenge';
  if (skill === 'intermediate') return 'standard';
  return 'easy';
}

/**
 * Fisher–Yates shuffle (copy).
 * @param {string[]} list
 * @param {() => number} [rand]
 */
export function shuffleProgression(list, rand = Math.random) {
  const out = Array.isArray(list) ? list.slice() : [];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * @param {{
 *   mode: ExerciseMode,
 *   difficulty: Difficulty,
 *   skillLevel?: SkillLevel | null,
 *   transpose?: number,
 *   chordProgression?: string[],
 *   bpm?: number,
 *   label?: string,
 *   progressionOrder?: 'sequence' | 'random'
 * }} opts
 */
export function buildExerciseSession({
  mode,
  difficulty,
  skillLevel = 'beginner',
  transpose = 0,
  chordProgression: chordOverride,
  bpm: bpmOverride,
  label: labelOverride,
  progressionOrder = 'sequence'
} = {}) {
  const skill = skillLevel || 'beginner';
  const { value: transposeOffset, clamped } = clampTranspose(transpose);
  const order = progressionOrder === 'random' ? 'random' : 'sequence';

  const pool = CHORD_PRESETS[difficulty] || CHORD_PRESETS.standard;
  const baseOverride =
    Array.isArray(chordOverride) && chordOverride.length ? chordOverride.slice() : null;
  const orderedOverride =
    baseOverride && order === 'random' ? shuffleProgression(baseOverride) : baseOverride;

  if (mode === 'strum') {
    const preset = STRUM_PRESETS[difficulty] || STRUM_PRESETS.standard;
    const chordProgression = orderedOverride
      ? transposeProgression(orderedOverride, transposeOffset)
      : [];
    const bpm = Number(bpmOverride) || preset.bpm;
    const label = labelOverride || preset.label;
    return {
      mode: 'strum',
      difficulty,
      transpose: transposeOffset,
      transposeClamped: clamped,
      pattern: preset.pattern,
      bpm,
      label,
      chordProgression,
      progressionOrder: order,
      summary: chordProgression.length
        ? `${label}: ${chordProgression.join(' → ')} · ${preset.pattern} @ ${bpm} BPM`
        : `${label}: ${preset.pattern} @ ${bpm} BPM`
    };
  }

  const base = orderedOverride || pool[skill] || pool.beginner;
  const chordProgression = transposeProgression(base, transposeOffset);
  const bpm =
    Number(bpmOverride) ||
    (difficulty === 'easy' ? 70 : difficulty === 'challenge' ? 100 : 85);
  return {
    mode: 'chord',
    difficulty,
    transpose: transposeOffset,
    transposeClamped: clamped,
    chordProgression,
    bpm,
    pattern: null,
    progressionOrder: order,
    label: labelOverride || 'Chord transition drill',
    summary: chordProgression.join(' → ')
  };
}

export const PRACTICE_HISTORY_CAP = 100;

/**
 * Local calendar day key (YYYY-MM-DD) for dayCount tracking.
 * @param {Date | string | number} [date]
 */
export function localDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return localDateKey(new Date());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Advance profile.dayCount on the first practice of a new local calendar day.
 * First-ever practice day stays at dayCount 1; subsequent days increment.
 * @param {object} profile
 * @param {Date | string | number} [at]
 * @returns {boolean} true when dayCount or lastPracticeLocalDate changed
 */
export function advanceLearningDayIfNeeded(profile, at = new Date()) {
  if (!profile) return false;
  const today = localDateKey(at);
  if (profile.lastPracticeLocalDate === today) return false;
  if (profile.lastPracticeLocalDate) {
    profile.dayCount = (Number(profile.dayCount) || 1) + 1;
  } else if (!Number(profile.dayCount)) {
    profile.dayCount = 1;
  }
  profile.lastPracticeLocalDate = today;
  return true;
}

/**
 * @param {object[]} history
 * @param {{ type: string, summary: string, meta?: object }} event
 */
export function appendPracticeEvent(history, event) {
  const list = Array.isArray(history) ? [...history] : [];
  list.push({
    id: 'pe_' + Math.random().toString(36).slice(2, 10),
    type: event.type,
    summary: event.summary,
    label: event.summary,
    at: new Date().toISOString(),
    meta: event.meta || {}
  });
  if (list.length > PRACTICE_HISTORY_CAP) {
    return list.slice(list.length - PRACTICE_HISTORY_CAP);
  }
  return list;
}
