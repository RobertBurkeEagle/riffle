// @ts-check
/** @typedef {'beginner' | 'intermediate' | 'advanced'} SkillLevel */
/** @typedef {'technique' | 'songs' | 'balanced'} LearningFocus */

export const SKILL_QUESTIONS = [
  {
    id: 'open-chords',
    prompt: 'How comfortable are you with open chords (G, C, D, Em, Am)?',
    options: [
      { label: 'Still learning them', score: 0 },
      { label: 'I can switch most of them cleanly', score: 1 },
      { label: 'They are automatic', score: 2 }
    ]
  },
  {
    id: 'barre',
    prompt: 'How are barre chords (F, Bm, movable shapes) for you?',
    options: [
      { label: 'Not yet / avoid them', score: 0 },
      { label: 'I can form a few with effort', score: 1 },
      { label: 'I use them in songs regularly', score: 2 }
    ]
  },
  {
    id: 'rhythm',
    prompt: 'Can you keep steady time while strumming a full song?',
    options: [
      { label: 'Not yet — I lose the pulse', score: 0 },
      { label: 'With a metronome or recording', score: 1 },
      { label: 'Yes, steadily on my own', score: 2 }
    ]
  },
  {
    id: 'fingerpicking',
    prompt: 'Have you worked on fingerpicking or Travis-style patterns?',
    options: [
      { label: 'Neither yet', score: 0 },
      { label: 'Simple patterns slowly', score: 1 },
      { label: 'I can play songs with them', score: 2 }
    ]
  },
  {
    id: 'switching',
    prompt: 'How clean are your chord changes at a moderate tempo?',
    options: [
      { label: 'I pause between chords often', score: 0 },
      { label: 'Mostly clean on familiar progressions', score: 1 },
      { label: 'Smooth enough to stay in time', score: 2 }
    ]
  },
  {
    id: 'repertoire',
    prompt: 'How many songs can you play start-to-finish without stopping?',
    options: [
      { label: 'None yet', score: 0 },
      { label: '1–3 songs', score: 1 },
      { label: 'A handful or more', score: 2 }
    ]
  }
];

export const FOCUS_OPTIONS = [
  {
    id: 'technique',
    label: 'Technique first',
    description: 'Drills, fretting, rhythm, and control before repertoire.'
  },
  {
    id: 'songs',
    label: 'Just play songs',
    description: 'Learn pieces you care about; technique shows up as needed.'
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Mix skill-building with song application each phase.'
  }
];

export const MAX_SKILL_SCORE = SKILL_QUESTIONS.length * 2;

/**
 * Map summed question scores (each 0–2) to a skill level.
 * With 6 questions (max 12): 0–4 beginner, 5–8 intermediate, 9+ advanced.
 * @param {number} totalScore
 * @returns {SkillLevel}
 */
export function skillLevelFromScore(totalScore) {
  const score = Number(totalScore) || 0;
  if (score >= 9) return 'advanced';
  if (score >= 5) return 'intermediate';
  return 'beginner';
}

/**
 * @param {number[]} answerScores
 * @returns {{ total: number, level: SkillLevel }}
 */
export function scoreSkillAnswers(answerScores) {
  const total = (answerScores || []).reduce((sum, n) => sum + (Number(n) || 0), 0);
  return { total, level: skillLevelFromScore(total) };
}

/**
 * Split a free-text song list into trimmed titles.
 * @param {string} text
 * @returns {string[]}
 */
export function parseKnownSongs(text) {
  if (!text || typeof text !== 'string') return [];
  return text
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
}

/**
 * @param {string} value
 * @returns {LearningFocus}
 */
export function normalizeFocus(value) {
  if (value === 'technique' || value === 'songs' || value === 'balanced') return value;
  return 'balanced';
}
