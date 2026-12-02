import { LESSON_CONTENT, LESSON_DRILLS } from './lesson-content.js';
import { transposeChord } from './transpose.js';
import { msPerBeat as practiceMsPerBeat, parseStrumTokens } from './practice-runner.js';

/** @typedef {'travis' | 'percussive' | 'capo' | 'chords' | 'strum'} LessonType */

export { practiceMsPerBeat as msPerBeat };

const DRILL_META = {
  travis: {
    defaultBpm: 72,
    label: 'Travis picking',
    cueKind: 'travis',
    patternLabel: 'Thumb (bass) · Pinch (treble)',
    beatPattern: ['T', 'P', 'T', 'P']
  },
  percussive: {
    defaultBpm: 80,
    label: 'Percussive strumming',
    cueKind: 'beats',
    patternLabel: 'Muted hits on 2 & 4',
    beatPattern: ['↓', 'X', '↓', 'X']
  },
  capo: {
    defaultBpm: 70,
    label: 'Capo transposition',
    cueKind: 'capo',
    patternLabel: 'Shape → sounding key',
    capoFret: 2,
    shapeChord: 'G',
    beatPattern: null
  },
  chords: {
    defaultBpm: 75,
    label: 'Chord fluency',
    cueKind: 'chords',
    patternLabel: 'Shape review',
    beatPattern: ['G', 'C', 'D', 'Em']
  },
  strum: {
    defaultBpm: 85,
    label: 'Strumming groove',
    cueKind: 'strum',
    patternLabel: 'D = down · U = up',
    beatPattern: ['D', 'D', 'U', 'U', 'D', 'U']
  }
};

/**
 * Resolve a per-lesson drill spec (lesson id + type).
 * @param {string} type
 * @param {string} [lessonId]
 */
function resolveLessonSpec(type, lessonId) {
  if (!lessonId) return null;
  const typedKey = `${lessonId}_${type}`;
  if (LESSON_DRILLS[typedKey]) return LESSON_DRILLS[typedKey];
  const byId = LESSON_DRILLS[lessonId];
  if (byId) return byId;
  return null;
}

/**
 * @param {string} type
 * @param {string} [lessonId]
 * @returns {{ type: string, lessonId?: string, steps: string[], cue: object, defaultBpm: number, label: string, stepCues?: object[] }}
 */
export function getLessonDrill(type, lessonId) {
  const spec = resolveLessonSpec(type, lessonId);
  if (spec) {
    const key = DRILL_META[spec.type] ? spec.type : type;
    const meta = { ...(DRILL_META[key] || DRILL_META.chords), ...spec };
    const cue = buildCue(key, meta);
    return {
      type: key,
      lessonId: lessonId || null,
      steps: [...(spec.steps || LESSON_CONTENT[key]?.steps || LESSON_CONTENT.chords.steps)],
      defaultBpm: spec.defaultBpm || meta.defaultBpm,
      label: spec.label || meta.label,
      cue,
      stepCues: Array.isArray(spec.stepCues) ? spec.stepCues : null
    };
  }

  const key = DRILL_META[type] ? type : 'chords';
  const content = LESSON_CONTENT[key] || LESSON_CONTENT.chords;
  const meta = DRILL_META[key];
  const cue = buildCue(key, meta);
  return {
    type: key,
    lessonId: lessonId || null,
    steps: [...content.steps],
    defaultBpm: meta.defaultBpm,
    label: meta.label,
    cue,
    stepCues: null
  };
}

/**
 * @param {string} type
 * @param {object} meta
 */
function buildCue(type, meta) {
  if (type === 'capo') {
    const sounding = transposeChord(meta.shapeChord, meta.capoFret);
    return {
      kind: 'capo',
      patternLabel: meta.patternLabel,
      capoFret: meta.capoFret,
      shapeChord: meta.shapeChord,
      soundingChord: sounding,
      display: `Capo ${meta.capoFret} · ${meta.shapeChord} shape → sounds as ${sounding}`
    };
  }
  return {
    kind: meta.cueKind,
    patternLabel: meta.patternLabel,
    beats: meta.beatPattern || [],
    display: meta.patternLabel
  };
}

/**
 * @param {number} currentIndex
 * @param {number} stepCount
 * @returns {number} clamped index
 */
export function clampStepIndex(currentIndex, stepCount) {
  if (!stepCount || stepCount < 1) return 0;
  return Math.max(0, Math.min(stepCount - 1, Number(currentIndex) || 0));
}

/**
 * @param {number} currentIndex
 * @param {number} stepCount
 * @returns {number}
 */
export function nextStepIndex(currentIndex, stepCount) {
  return clampStepIndex((Number(currentIndex) || 0) + 1, stepCount);
}

/**
 * @param {number} currentIndex
 * @param {number} stepCount
 * @returns {number}
 */
export function prevStepIndex(currentIndex, stepCount) {
  return clampStepIndex((Number(currentIndex) || 0) - 1, stepCount);
}

/**
 * @param {number[]} stepsDone
 * @param {number} stepCount
 * @returns {number} 0–100
 */
export function progressPercent(stepsDone, stepCount) {
  if (!stepCount) return 0;
  const unique = new Set(stepsDone || []);
  const done = [...unique].filter((i) => i >= 0 && i < stepCount).length;
  return Math.round((done / stepCount) * 100);
}

/**
 * @param {number[]} stepsDone
 * @param {number} stepCount
 */
export function allStepsComplete(stepsDone, stepCount) {
  if (!stepCount) return false;
  const set = new Set(stepsDone || []);
  for (let i = 0; i < stepCount; i++) {
    if (!set.has(i)) return false;
  }
  return true;
}

const FULL_PROGRESSION = ['G', 'C', 'D', 'Em'];
const PAIR_PROGRESSION = ['G', 'C'];
const DOWNSTROKE_PATTERN = 'D - D - D - D -';

/**
 * Step-specific cue. Prefers per-lesson stepCues when present.
 * @param {string} type
 * @param {number} stepIndex
 * @param {object} [baseCue]
 * @param {{ stepCues?: object[] } | null} [drill]
 */
export function cueForStep(type, stepIndex, baseCue, drill = null) {
  if (drill?.stepCues?.length) {
    const idx = clampStepIndex(stepIndex, drill.stepCues.length);
    const stepCue = drill.stepCues[idx];
    if (stepCue) {
      return {
        ...stepCue,
        beats: Array.isArray(stepCue.beats) ? stepCue.beats.slice() : [],
        display: stepCue.display || stepCue.patternLabel || baseCue?.display
      };
    }
  }

  const key = DRILL_META[type] ? type : 'chords';
  if (key !== 'chords') {
    return baseCue || buildCue(key, DRILL_META[key]);
  }

  const step = clampStepIndex(stepIndex, 4);
  if (step === 0) {
    return {
      kind: 'shape-review',
      patternLabel: 'Shape review',
      beats: FULL_PROGRESSION.slice(),
      display: 'Review each chord shape'
    };
  }
  if (step === 1) {
    return {
      kind: 'chord-practice',
      patternLabel: 'Two-chord switch · 4 bars each',
      beats: PAIR_PROGRESSION.slice(),
      display: 'G ↔ C'
    };
  }
  if (step === 2) {
    const tokens = parseStrumTokens(DOWNSTROKE_PATTERN);
    return {
      kind: 'strum',
      patternLabel: 'Downstrokes on the beat',
      beats: tokens,
      pattern: DOWNSTROKE_PATTERN,
      display: DOWNSTROKE_PATTERN
    };
  }
  return {
    kind: 'chord-practice',
    patternLabel: 'Loop the progression',
    beats: FULL_PROGRESSION.slice(),
    display: FULL_PROGRESSION.join(' → ')
  };
}

/**
 * Map a lesson drill (+ optional step) to the shared practice clock / stage config.
 * @param {{ type: string, cue: object, defaultBpm: number }} drill
 * @param {number} [bpm]
 * @param {number} [stepIndex]
 */
export function lessonPracticeConfig(drill, bpm, stepIndex = 0) {
  const cue = cueForStep(drill?.type, stepIndex, drill?.cue, drill);
  const resolvedBpm = Number(bpm) || drill?.defaultBpm || 75;

  if (
    (cue.kind === 'chords' || cue.kind === 'shape-review' || cue.kind === 'chord-practice') &&
    Array.isArray(cue.beats) &&
    cue.beats.length
  ) {
    return {
      mode: 'chord',
      bpm: resolvedBpm,
      beatsPerChord: 4,
      chordProgression: cue.beats.slice(),
      pattern: null,
      label: cue.patternLabel || 'Chords',
      summary: cue.beats.join(' → '),
      cueKind: cue.kind
    };
  }

  if (cue.kind === 'capo') {
    return {
      mode: 'chord',
      bpm: resolvedBpm,
      beatsPerChord: 4,
      chordProgression: [cue.shapeChord || 'G'],
      pattern: null,
      label: cue.patternLabel || 'Capo shape',
      summary: cue.display || cue.shapeChord,
      cueKind: 'capo',
      capo: {
        fret: cue.capoFret,
        shapeChord: cue.shapeChord,
        soundingChord: cue.soundingChord
      }
    };
  }

  if (cue.kind === 'strum' || cue.kind === 'travis' || cue.kind === 'beats') {
    const tokens = (cue.beats || []).filter(Boolean);
    const pattern = cue.pattern || tokens.join(' ');
    return {
      mode: 'strum',
      bpm: resolvedBpm,
      beatsPerChord: 4,
      chordProgression: [],
      pattern,
      strumTokens: tokens.length ? tokens : parseStrumTokens(pattern || 'D D U U D U'),
      label: cue.patternLabel || 'Pattern',
      summary: tokens.join(' '),
      cueKind: cue.kind
    };
  }

  return {
    mode: 'chord',
    bpm: resolvedBpm,
    beatsPerChord: 4,
    chordProgression: FULL_PROGRESSION.slice(),
    pattern: null,
    label: 'Practice',
    summary: FULL_PROGRESSION.join(' → '),
    cueKind: 'chord-practice'
  };
}

/**
 * Which Practice Room mode a lesson/step should open into.
 * @param {string} lessonType
 * @param {number} [stepIndex]
 * @returns {'chord'|'strum'}
 */
export function practiceModeForLessonType(lessonType, stepIndex = 0, drill = null) {
  if (lessonType === 'chords') {
    const cue = cueForStep('chords', stepIndex, null, drill);
    return cue.kind === 'strum' ? 'strum' : 'chord';
  }
  if (lessonType === 'strum' || lessonType === 'percussive' || lessonType === 'travis') {
    return 'strum';
  }
  return 'chord';
}
