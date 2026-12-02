import { clampTranspose, transposeProgression } from './transpose.js';

/** @typedef {'easy' | 'standard' | 'challenge'} Difficulty */
/** @typedef {'chord' | 'strum'} ExerciseMode */
/** @typedef {'beginner' | 'intermediate' | 'advanced'} SkillLevel */

/** Fallback content by lesson type (when no lesson-id drill exists). */
export const LESSON_CONTENT = {
  travis: {
    steps: [
      'Plant your thumb on the bass strings (E–A–D).',
      'Alternate bass notes while keeping the pulse even.',
      'Add index/middle pinches on the treble strings.',
      'Slow the pattern to 60 BPM, then raise tempo.'
    ]
  },
  percussive: {
    steps: [
      'Mute the strings with your fretting hand.',
      'Strike the body or muted strings on beats 2 and 4.',
      'Combine a downstroke with a palm slap.',
      'Apply the groove to a two-chord loop.'
    ]
  },
  capo: {
    steps: [
      'Place the capo behind a fret without buzzing.',
      'Play an open G shape with capo on 2 (sounds as A).',
      'Rewrite a song chart using the capo key.',
      'Practice moving the capo and renaming chord shapes.'
    ]
  },
  chords: {
    steps: [
      'Review each chord shape slowly.',
      'Switch between two chords for four bars each.',
      'Add a simple downstroke strum.',
      'Loop the progression for two minutes.'
    ]
  },
  strum: {
    steps: [
      'Count 1 & 2 & 3 & 4 & out loud.',
      'Play downstrokes on the beat only.',
      'Add upstrokes on the off-beats.',
      'Lock the pattern to a metronome.'
    ]
  }
};

/**
 * Per-lesson drills keyed by roadmap lesson id so lessons in a phase differ.
 * stepCues optional: one cue object per step index.
 */
export const LESSON_DRILLS = {
  p1l1: {
    type: 'chords',
    label: 'Core shape review',
    defaultBpm: 70,
    steps: [
      'Review each chord shape slowly.',
      'Name the fretting fingers out loud for each shape.',
      'Strum each shape once and listen for muted notes.',
      'Cycle G → C → D → Em at a calm tempo.'
    ],
    stepCues: [
      { kind: 'shape-review', patternLabel: 'Shape review', beats: ['G', 'C', 'D', 'Em'] },
      { kind: 'shape-review', patternLabel: 'Finger check', beats: ['G', 'C', 'D', 'Em'] },
      { kind: 'chord-practice', patternLabel: 'One clean strum each', beats: ['G', 'C', 'D', 'Em'] },
      { kind: 'chord-practice', patternLabel: 'Full cycle · 4 beats', beats: ['G', 'C', 'D', 'Em'] }
    ]
  },
  p1l2: {
    type: 'chords',
    label: 'Two-chord transitions',
    defaultBpm: 72,
    steps: [
      'Plant G, then lift cleanly into C.',
      'Switch every four bars without rushing the change.',
      'Mute between shapes so releases stay quiet.',
      'Loop G ↔ C until the change lands on beat 1.'
    ],
    stepCues: [
      { kind: 'chord-practice', patternLabel: 'G then C', beats: ['G', 'C'] },
      { kind: 'chord-practice', patternLabel: 'Four bars each', beats: ['G', 'C'] },
      { kind: 'chord-practice', patternLabel: 'Clean releases', beats: ['G', 'C'] },
      { kind: 'chord-practice', patternLabel: 'G ↔ C loop', beats: ['G', 'C'] }
    ]
  },
  p1l3: {
    type: 'chords',
    label: 'Metronome switches',
    defaultBpm: 68,
    steps: [
      'Lock both shapes to a slow click.',
      'Change chords only on beat 1 of each bar group.',
      'Keep fretting hand quiet between switches.',
      'Nudge tempo up once three clean loops stick.'
    ],
    stepCues: [
      { kind: 'chord-practice', patternLabel: 'Slow click · G–C–D–Em', beats: ['G', 'C', 'D', 'Em'] },
      { kind: 'chord-practice', patternLabel: 'Change on beat 1', beats: ['G', 'C'] },
      { kind: 'chord-practice', patternLabel: 'Quiet fretting hand', beats: ['G', 'C', 'D', 'Em'] },
      { kind: 'chord-practice', patternLabel: 'Tempo climb', beats: ['G', 'C', 'D', 'Em'] }
    ]
  },
  p2l1: {
    type: 'strum',
    label: 'Downbeat drive',
    defaultBpm: 80,
    steps: [
      'Count 1 & 2 & 3 & 4 & out loud.',
      'Play downstrokes on the beat only.',
      'Keep the wrist loose; arm stays quiet.',
      'Hold the pattern for eight bars straight.'
    ],
    stepCues: [
      { kind: 'strum', patternLabel: 'Count the grid', beats: ['1', '&', '2', '&', '3', '&', '4', '&'] },
      { kind: 'strum', patternLabel: 'Downstrokes on the beat', beats: ['D', '-', 'D', '-', 'D', '-', 'D', '-'], pattern: 'D - D - D - D -' },
      { kind: 'strum', patternLabel: 'Loose wrist downs', beats: ['D', '-', 'D', '-', 'D', '-', 'D', '-'], pattern: 'D - D - D - D -' },
      { kind: 'strum', patternLabel: 'Eight-bar hold', beats: ['D', '-', 'D', '-', 'D', '-', 'D', '-'], pattern: 'D - D - D - D -' }
    ]
  },
  p2l2: {
    type: 'strum',
    label: 'Syncopated upstrokes',
    defaultBpm: 88,
    steps: [
      'Keep downs on the beat as your anchor.',
      'Add upstrokes on the &s only.',
      'Whisper the &s while you play.',
      'Lock D D U U D U to the metronome.'
    ],
    stepCues: [
      { kind: 'strum', patternLabel: 'Downs only', beats: ['D', 'D', 'D', 'D'], pattern: 'D D D D' },
      { kind: 'strum', patternLabel: 'Add upstrokes', beats: ['D', 'D', 'U', 'U', 'D', 'U'], pattern: 'D D U U D U' },
      { kind: 'strum', patternLabel: 'Say the &s', beats: ['D', 'D', 'U', 'U', 'D', 'U'], pattern: 'D D U U D U' },
      { kind: 'strum', patternLabel: 'Full folk groove', beats: ['D', 'D', 'U', 'U', 'D', 'U'], pattern: 'D D U U D U' }
    ]
  },
  p3l1: {
    type: 'percussive',
    label: 'Muted hits',
    defaultBpm: 80,
    steps: [
      'Mute the strings with your fretting hand.',
      'Strike muted strings on beats 2 and 4.',
      'Combine a downstroke with a palm slap.',
      'Keep the pulse steady for eight bars.'
    ]
  },
  p3l2: {
    type: 'percussive',
    label: 'Groove over chords',
    defaultBpm: 84,
    steps: [
      'Choose a two-chord loop under the groove.',
      'Play a clean down on 1 and 3.',
      'Add muted hits on 2 and 4.',
      'Alternate chord bars without losing the slap.'
    ],
    stepCues: [
      { kind: 'chord-practice', patternLabel: 'Two-chord bed', beats: ['G', 'Em'] },
      { kind: 'beats', patternLabel: 'Downs on 1 & 3', beats: ['↓', '-', '↓', '-'] },
      { kind: 'beats', patternLabel: 'Mute on 2 & 4', beats: ['↓', 'X', '↓', 'X'] },
      { kind: 'beats', patternLabel: 'Groove + changes', beats: ['↓', 'X', '↓', 'X'] }
    ]
  },
  p4l1: {
    type: 'capo',
    label: 'Capo placement',
    defaultBpm: 70,
    steps: [
      'Place the capo behind a fret without buzzing.',
      'Check each open string rings clean.',
      'Play a G shape and listen for dead notes.',
      'Move the capo and re-check intonation.'
    ]
  },
  p4l2: {
    type: 'capo',
    label: 'Shape-to-key map',
    defaultBpm: 72,
    steps: [
      'Play an open G shape with capo on 2 (sounds as A).',
      'Say the sounding key out loud before each take.',
      'Rewrite one chart line using the capo key.',
      'Move the capo and rename the same shapes.'
    ]
  },
  p5l1: {
    type: 'chords',
    label: 'Song application',
    defaultBpm: 78,
    steps: [
      'Map the song’s main progression slowly.',
      'Play two sections back-to-back.',
      'Mark the tricky change and isolate it.',
      'Run a full pass without stopping.'
    ],
    stepCues: [
      { kind: 'shape-review', patternLabel: 'Song shapes', beats: ['G', 'C', 'D', 'Em'] },
      { kind: 'chord-practice', patternLabel: 'Two sections', beats: ['G', 'C', 'D', 'Em'] },
      { kind: 'chord-practice', patternLabel: 'Isolate the change', beats: ['C', 'D'] },
      { kind: 'chord-practice', patternLabel: 'Full pass', beats: ['G', 'C', 'D', 'Em'] }
    ]
  },
  p5l2: {
    type: 'strum',
    label: 'Song polish',
    defaultBpm: 90,
    steps: [
      'Pick the strum that fits the song feel.',
      'Play one verse without stopping.',
      'Connect verse into chorus cleanly.',
      'Full run-through: start to finish.'
    ],
    stepCues: [
      { kind: 'strum', patternLabel: 'Song groove', beats: ['D', 'D', 'U', 'U', 'D', 'U'], pattern: 'D D U U D U' },
      { kind: 'strum', patternLabel: 'Verse hold', beats: ['D', 'D', 'U', 'U', 'D', 'U'], pattern: 'D D U U D U' },
      { kind: 'strum', patternLabel: 'Verse → chorus', beats: ['D', 'D', 'U', 'U', 'D', 'U'], pattern: 'D D U U D U' },
      { kind: 'strum', patternLabel: 'Full run', beats: ['D', 'D', 'U', 'U', 'D', 'U'], pattern: 'D D U U D U' }
    ]
  }
};

/** Travis variants share type but differ by lesson id. */
LESSON_DRILLS.p2l1_travis = {
  type: 'travis',
  label: 'Travis pattern A',
  defaultBpm: 72,
  steps: [
    'Plant your thumb on the bass strings (E–A–D).',
    'Alternate bass notes while keeping the pulse even.',
    'Add index pinches on the treble strings.',
    'Loop the A pattern for one minute.'
  ]
};
LESSON_DRILLS.p2l2_travis = {
  type: 'travis',
  label: 'Travis pattern B',
  defaultBpm: 76,
  steps: [
    'Keep the thumb pattern from A steady.',
    'Add middle-finger pinches on the &s.',
    'Whisper T P T P while you play.',
    'Raise tempo only after four clean loops.'
  ]
};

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
