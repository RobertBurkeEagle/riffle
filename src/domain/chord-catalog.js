/**
 * Guitar chord theory + voicing catalog for the Chord Finder.
 * frets/fingers are low-E → high-e (6 values). null = mute, 0 = open.
 */

export const CHORD_ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const NOTE_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const ROOT_INDEX = Object.fromEntries(CHORD_ROOTS.map((r, i) => [r, i]));
const FLAT_TO_SHARP = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
const OPEN_STRING_PC = [4, 9, 2, 7, 11, 4]; // E A D G B e
const MAX_NECK = 15;

/**
 * Interval semitones from root for each degree token.
 * 1=0, b3=3, 3=4, 4=5, b5=6, 5=7, #5=8, 6=9, b7=10, 7=11, 9=14, #11=18, 13=21…
 */
const DEGREE_SEMITONES = {
  1: 0,
  b2: 1,
  2: 2,
  b3: 3,
  3: 4,
  4: 5,
  b5: 6,
  5: 7,
  '#5': 8,
  6: 9,
  bb7: 9,
  b7: 10,
  7: 11,
  b9: 13,
  9: 14,
  '#9': 15,
  11: 17,
  '#11': 18,
  b13: 20,
  13: 21
};

/**
 * @typedef {{
 *   id: string,
 *   label: string,
 *   symbol: string,
 *   aliases: string[],
 *   steps: string,
 *   degrees: string[],
 *   family: string,
 *   popular: boolean
 * }} QualityDef
 */

/** @type {QualityDef[]} */
export const CHORD_QUALITIES = [
  // Major family
  { id: 'major', label: 'Major', symbol: '', aliases: ['M', 'maj'], steps: '1-3-5', degrees: ['1', '3', '5'], family: 'Major', popular: true },
  { id: 'maj7', label: 'maj7', symbol: 'maj7', aliases: ['M7', 'Δ'], steps: '1-3-5-7', degrees: ['1', '3', '5', '7'], family: 'Major', popular: true },
  { id: '6', label: '6', symbol: '6', aliases: ['M6', 'maj6'], steps: '1-3-5-6', degrees: ['1', '3', '5', '6'], family: 'Major', popular: true },
  { id: 'add9', label: 'add9', symbol: 'add9', aliases: ['add2'], steps: '1-3-5-9', degrees: ['1', '3', '5', '9'], family: 'Major', popular: true },
  { id: '6add9', label: '6add9', symbol: '6add9', aliases: ['6/9'], steps: '1-3-5-6-9', degrees: ['1', '3', '5', '6', '9'], family: 'Major', popular: false },
  { id: 'maj9', label: 'maj9', symbol: 'maj9', aliases: ['M9'], steps: '1-3-5-7-9', degrees: ['1', '3', '5', '7', '9'], family: 'Major', popular: false },
  { id: 'maj11', label: 'maj11', symbol: 'maj11', aliases: [], steps: '1-3-5-7-9-11', degrees: ['1', '3', '5', '7', '9', '11'], family: 'Major', popular: false },
  { id: 'maj13', label: 'maj13', symbol: 'maj13', aliases: [], steps: '1-3-5-7-9-13', degrees: ['1', '3', '5', '7', '9', '13'], family: 'Major', popular: false },
  { id: 'maj7b5', label: 'maj7b5', symbol: 'maj7b5', aliases: [], steps: '1-3-b5-7', degrees: ['1', '3', 'b5', '7'], family: 'Major', popular: false },
  { id: 'maj7#5', label: 'maj7#5', symbol: 'maj7#5', aliases: [], steps: '1-3-#5-7', degrees: ['1', '3', '#5', '7'], family: 'Major', popular: false },
  // Minor family
  { id: 'minor', label: 'Minor', symbol: 'm', aliases: ['min', '-'], steps: '1-b3-5', degrees: ['1', 'b3', '5'], family: 'Minor', popular: true },
  { id: 'm7', label: 'm7', symbol: 'm7', aliases: ['min7', '-7'], steps: '1-b3-5-b7', degrees: ['1', 'b3', '5', 'b7'], family: 'Minor', popular: true },
  { id: 'm6', label: 'm6', symbol: 'm6', aliases: ['min6'], steps: '1-b3-5-6', degrees: ['1', 'b3', '5', '6'], family: 'Minor', popular: true },
  { id: 'madd9', label: 'madd9', symbol: 'madd9', aliases: ['madd2'], steps: '1-b3-5-9', degrees: ['1', 'b3', '5', '9'], family: 'Minor', popular: false },
  { id: 'm9', label: 'm9', symbol: 'm9', aliases: ['min9'], steps: '1-b3-5-b7-9', degrees: ['1', 'b3', '5', 'b7', '9'], family: 'Minor', popular: false },
  { id: 'm11', label: 'm11', symbol: 'm11', aliases: [], steps: '1-b3-5-b7-9-11', degrees: ['1', 'b3', '5', 'b7', '9', '11'], family: 'Minor', popular: false },
  { id: 'mmaj7', label: 'mmaj7', symbol: 'mmaj7', aliases: ['mM7'], steps: '1-b3-5-7', degrees: ['1', 'b3', '5', '7'], family: 'Minor', popular: false },
  { id: 'm7#5', label: 'm7#5', symbol: 'm7#5', aliases: [], steps: '1-b3-#5-b7', degrees: ['1', 'b3', '#5', 'b7'], family: 'Minor', popular: false },
  // Dominant
  { id: '7', label: '7', symbol: '7', aliases: ['dom7'], steps: '1-3-5-b7', degrees: ['1', '3', '5', 'b7'], family: 'Dominant', popular: true },
  { id: '9', label: '9', symbol: '9', aliases: [], steps: '1-3-5-b7-9', degrees: ['1', '3', '5', 'b7', '9'], family: 'Dominant', popular: true },
  { id: '11', label: '11', symbol: '11', aliases: [], steps: '1-3-5-b7-9-11', degrees: ['1', '3', '5', 'b7', '9', '11'], family: 'Dominant', popular: false },
  { id: '13', label: '13', symbol: '13', aliases: [], steps: '1-3-5-b7-9-13', degrees: ['1', '3', '5', 'b7', '9', '13'], family: 'Dominant', popular: false },
  { id: '7b5', label: '7b5', symbol: '7b5', aliases: [], steps: '1-3-b5-b7', degrees: ['1', '3', 'b5', 'b7'], family: 'Dominant', popular: false },
  { id: '7#5', label: '7#5', symbol: '7#5', aliases: ['aug7'], steps: '1-3-#5-b7', degrees: ['1', '3', '#5', 'b7'], family: 'Dominant', popular: false },
  { id: '7b9', label: '7b9', symbol: '7b9', aliases: [], steps: '1-3-5-b7-b9', degrees: ['1', '3', '5', 'b7', 'b9'], family: 'Dominant', popular: false },
  { id: '7#9', label: '7#9', symbol: '7#9', aliases: [], steps: '1-3-5-b7-#9', degrees: ['1', '3', '5', 'b7', '#9'], family: 'Dominant', popular: false },
  { id: '7#11', label: '7#11', symbol: '7#11', aliases: [], steps: '1-3-5-b7-#11', degrees: ['1', '3', '5', 'b7', '#11'], family: 'Dominant', popular: false },
  // Sus / power
  { id: '5', label: '5', symbol: '5', aliases: ['power'], steps: '1-5', degrees: ['1', '5'], family: 'Suspended', popular: true },
  { id: 'sus2', label: 'sus2', symbol: 'sus2', aliases: [], steps: '1-2-5', degrees: ['1', '2', '5'], family: 'Suspended', popular: true },
  { id: 'sus4', label: 'sus4', symbol: 'sus4', aliases: ['sus'], steps: '1-4-5', degrees: ['1', '4', '5'], family: 'Suspended', popular: true },
  { id: '7sus4', label: '7sus4', symbol: '7sus4', aliases: [], steps: '1-4-5-b7', degrees: ['1', '4', '5', 'b7'], family: 'Suspended', popular: true },
  { id: '9sus4', label: '9sus4', symbol: '9sus4', aliases: [], steps: '1-4-5-b7-9', degrees: ['1', '4', '5', 'b7', '9'], family: 'Suspended', popular: false },
  // Dim / aug
  { id: 'dim', label: 'dim', symbol: 'dim', aliases: ['°'], steps: '1-b3-b5', degrees: ['1', 'b3', 'b5'], family: 'Diminished', popular: true },
  { id: 'dim7', label: 'dim7', symbol: 'dim7', aliases: ['°7'], steps: '1-b3-b5-bb7', degrees: ['1', 'b3', 'b5', 'bb7'], family: 'Diminished', popular: true },
  { id: 'm7b5', label: 'm7b5', symbol: 'm7b5', aliases: ['ø', 'ø7', 'halfdim'], steps: '1-b3-b5-b7', degrees: ['1', 'b3', 'b5', 'b7'], family: 'Diminished', popular: true },
  { id: 'aug', label: 'aug', symbol: 'aug', aliases: ['+'], steps: '1-3-#5', degrees: ['1', '3', '#5'], family: 'Augmented', popular: true }
];

const QUALITY_BY_ID = Object.fromEntries(CHORD_QUALITIES.map((q) => [q.id, q]));

/** Open / nut shapes: quality → list of { root, frets, fingers, barre? } */
const OPEN_SHAPES = {
  major: [
    { root: 'C', frets: [null, 3, 2, 0, 1, 0], fingers: [null, 3, 2, 0, 1, 0] },
    { root: 'C', frets: [null, 3, 2, 0, 1, 3], fingers: [null, 3, 2, 0, 1, 4] },
    { root: 'D', frets: [null, null, 0, 2, 3, 2], fingers: [null, null, 0, 1, 3, 2] },
    { root: 'E', frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
    { root: 'G', frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
    { root: 'G', frets: [3, 2, 0, 0, 3, 3], fingers: [2, 1, 0, 0, 3, 4] },
    { root: 'A', frets: [null, 0, 2, 2, 2, 0], fingers: [null, 0, 1, 2, 3, 0] },
    { root: 'F', frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], barre: 1 }
  ],
  minor: [
    { root: 'A', frets: [null, 0, 2, 2, 1, 0], fingers: [null, 0, 2, 3, 1, 0] },
    { root: 'D', frets: [null, null, 0, 2, 3, 1], fingers: [null, null, 0, 2, 3, 1] },
    { root: 'E', frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
    { root: 'B', frets: [null, 2, 4, 4, 3, 2], fingers: [null, 1, 3, 4, 2, 1], barre: 2 },
    { root: 'F', frets: [1, 3, 3, 1, 1, 1], fingers: [1, 3, 4, 1, 1, 1], barre: 1 }
  ],
  7: [
    { root: 'B', frets: [null, 2, 1, 2, 0, 2], fingers: [null, 2, 1, 3, 0, 4] },
    { root: 'E', frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
    { root: 'A', frets: [null, 0, 2, 0, 2, 0], fingers: [null, 0, 2, 0, 3, 0] },
    { root: 'D', frets: [null, null, 0, 2, 1, 2], fingers: [null, null, 0, 2, 1, 3] },
    { root: 'G', frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] },
    { root: 'C', frets: [null, 3, 2, 3, 1, 0], fingers: [null, 3, 2, 4, 1, 0] }
  ],
  m7: [
    { root: 'A', frets: [null, 0, 2, 0, 1, 0], fingers: [null, 0, 2, 0, 1, 0] },
    { root: 'D', frets: [null, null, 0, 2, 1, 1], fingers: [null, null, 0, 2, 1, 1] },
    { root: 'E', frets: [0, 2, 0, 0, 0, 0], fingers: [0, 2, 0, 0, 0, 0] },
    { root: 'B', frets: [null, 2, 4, 2, 3, 2], fingers: [null, 1, 3, 1, 2, 1], barre: 2 }
  ],
  maj7: [
    { root: 'C', frets: [null, 3, 2, 0, 0, 0], fingers: [null, 3, 2, 0, 0, 0] },
    { root: 'F', frets: [null, null, 3, 2, 1, 0], fingers: [null, null, 3, 2, 1, 0] },
    { root: 'A', frets: [null, 0, 2, 1, 2, 0], fingers: [null, 0, 2, 1, 3, 0] },
    { root: 'D', frets: [null, null, 0, 2, 2, 2], fingers: [null, null, 0, 1, 1, 1] },
    { root: 'G', frets: [3, 2, 0, 0, 0, 2], fingers: [3, 2, 0, 0, 0, 1] },
    { root: 'E', frets: [0, 2, 1, 1, 0, 0], fingers: [0, 3, 1, 2, 0, 0] }
  ],
  6: [
    { root: 'C', frets: [null, 3, 2, 2, 1, 0], fingers: [null, 3, 2, 4, 1, 0] },
    { root: 'A', frets: [null, 0, 2, 2, 2, 2], fingers: [null, 0, 1, 1, 1, 1] },
    { root: 'D', frets: [null, null, 0, 2, 0, 2], fingers: [null, null, 0, 2, 0, 3] },
    { root: 'E', frets: [0, 2, 2, 1, 2, 0], fingers: [0, 2, 3, 1, 4, 0] },
    { root: 'G', frets: [3, 2, 0, 0, 0, 0], fingers: [2, 1, 0, 0, 0, 0] }
  ],
  add9: [
    { root: 'C', frets: [null, 3, 2, 0, 3, 0], fingers: [null, 2, 1, 0, 3, 0] },
    { root: 'G', frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
    { root: 'D', frets: [null, null, 0, 2, 3, 0], fingers: [null, null, 0, 1, 3, 0] },
    { root: 'A', frets: [null, 0, 2, 4, 2, 0], fingers: [null, 0, 1, 4, 2, 0] },
    { root: 'E', frets: [0, 2, 2, 1, 0, 2], fingers: [0, 2, 3, 1, 0, 4] }
  ],
  sus2: [
    { root: 'A', frets: [null, 0, 2, 2, 0, 0], fingers: [null, 0, 1, 2, 0, 0] },
    { root: 'D', frets: [null, null, 0, 2, 3, 0], fingers: [null, null, 0, 1, 3, 0] },
    { root: 'E', frets: [0, 2, 2, 4, 0, 0], fingers: [0, 1, 2, 4, 0, 0] },
    { root: 'G', frets: [3, 0, 0, 0, 3, 3], fingers: [1, 0, 0, 0, 3, 4] }
  ],
  sus4: [
    { root: 'A', frets: [null, 0, 2, 2, 3, 0], fingers: [null, 0, 1, 2, 3, 0] },
    { root: 'D', frets: [null, null, 0, 2, 3, 3], fingers: [null, null, 0, 1, 2, 3] },
    { root: 'E', frets: [0, 2, 2, 2, 0, 0], fingers: [0, 2, 3, 4, 0, 0] },
    { root: 'G', frets: [3, 3, 0, 0, 1, 3], fingers: [2, 3, 0, 0, 1, 4] },
    { root: 'C', frets: [null, 3, 3, 0, 1, 1], fingers: [null, 3, 4, 0, 1, 1] }
  ],
  5: [
    { root: 'A', frets: [null, 0, 2, 2, null, null], fingers: [null, 0, 1, 2, null, null] },
    { root: 'D', frets: [null, null, 0, 2, 3, null], fingers: [null, null, 0, 1, 3, null] },
    { root: 'E', frets: [0, 2, 2, null, null, null], fingers: [0, 1, 2, null, null, null] },
    { root: 'G', frets: [3, 5, 5, null, null, null], fingers: [1, 3, 4, null, null, null] }
  ],
  '7sus4': [
    { root: 'A', frets: [null, 0, 2, 0, 3, 0], fingers: [null, 0, 2, 0, 3, 0] },
    { root: 'D', frets: [null, null, 0, 2, 1, 3], fingers: [null, null, 0, 2, 1, 4] },
    { root: 'E', frets: [0, 2, 0, 2, 0, 0], fingers: [0, 2, 0, 3, 0, 0] }
  ],
  dim: [
    { root: 'A', frets: [null, null, 1, 2, 1, 2], fingers: [null, null, 1, 3, 2, 4] },
    { root: 'B', frets: [null, 2, 3, 4, 3, null], fingers: [null, 1, 2, 4, 3, null] },
    { root: 'C', frets: [null, 3, 4, 5, 4, null], fingers: [null, 1, 2, 4, 3, null] },
    { root: 'D', frets: [null, null, 0, 1, 0, 1], fingers: [null, null, 0, 1, 0, 2] },
    { root: 'E', frets: [null, null, 2, 3, 2, 3], fingers: [null, null, 1, 3, 2, 4] }
  ],
  dim7: [
    { root: 'C', frets: [null, null, 1, 2, 1, 2], fingers: [null, null, 1, 3, 2, 4] },
    { root: 'D', frets: [null, null, 0, 1, 0, 1], fingers: [null, null, 0, 1, 0, 2] },
    { root: 'B', frets: [null, 1, 2, 0, 2, null], fingers: [null, 1, 3, 0, 4, null] }
  ],
  aug: [
    { root: 'C', frets: [null, 3, 2, 1, 1, 0], fingers: [null, 4, 3, 1, 2, 0] },
    { root: 'E', frets: [0, 3, 2, 1, 1, 0], fingers: [0, 4, 3, 1, 2, 0] },
    { root: 'A', frets: [null, 0, 3, 2, 2, 1], fingers: [null, 0, 4, 2, 3, 1] },
    { root: 'G', frets: [3, 2, 1, 0, 0, 3], fingers: [3, 2, 1, 0, 0, 4] }
  ],
  m7b5: [
    { root: 'B', frets: [null, 2, 3, 2, 3, null], fingers: [null, 1, 3, 2, 4, null] },
    { root: 'A', frets: [null, null, 1, 2, 1, 3], fingers: [null, null, 1, 3, 2, 4] },
    { root: 'E', frets: [0, 1, 2, 0, 3, 0], fingers: [0, 1, 2, 0, 3, 0] },
    { root: 'D', frets: [null, null, 0, 1, 1, 1], fingers: [null, null, 0, 1, 1, 1] }
  ],
  9: [
    { root: 'C', frets: [null, 3, 2, 3, 3, 3], fingers: [null, 2, 1, 3, 3, 3] },
    { root: 'E', frets: [0, 2, 0, 1, 0, 2], fingers: [0, 2, 0, 1, 0, 3] },
    { root: 'A', frets: [null, 0, 2, 0, 0, 0], fingers: [null, 0, 2, 0, 0, 0] },
    { root: 'D', frets: [null, null, 0, 2, 1, 0], fingers: [null, null, 0, 2, 1, 0] }
  ],
  m6: [
    { root: 'A', frets: [null, 0, 2, 2, 1, 2], fingers: [null, 0, 2, 3, 1, 4] },
    { root: 'D', frets: [null, null, 0, 2, 0, 1], fingers: [null, null, 0, 2, 0, 1] },
    { root: 'E', frets: [0, 2, 2, 0, 2, 0], fingers: [0, 1, 2, 0, 3, 0] }
  ]
};

/**
 * Movable shapes. `rootAt` = string index holding the chord root in the relative shape.
 * `rel` frets are offsets from the root fret on that string (0 = barre/root fret).
 * For shapes with open-relative open strings in open position, use OPEN_SHAPES instead.
 */
const MOVABLE_SHAPES = {
  major: [
    { rootAt: 0, rel: [0, 2, 2, 1, 0, 0], fingers: [1, 3, 4, 2, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 2, 2, 0], fingers: [null, 1, 2, 3, 4, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 2, 2, 0], fingers: [null, 1, 3, 3, 3, 1], barre: true },
    { rootAt: 3, rel: [null, 3, 2, 0, 1, 0], fingers: [null, 3, 2, 0, 1, 0], barre: false },
    { rootAt: 2, rel: [null, null, 0, 2, 3, 2], fingers: [null, null, 0, 1, 3, 2], barre: false },
    { rootAt: 0, rel: [0, 2, 2, 1, 0, 3], fingers: [1, 3, 4, 2, 1, 4], barre: true },
    { rootAt: 1, rel: [3, 0, 0, 0, 0, 3], fingers: [3, 1, 1, 1, 1, 4], barre: false },
    { rootAt: 2, rel: [null, 3, 0, 0, 0, 3], fingers: [null, 2, 0, 0, 0, 3], barre: false }
  ],
  minor: [
    { rootAt: 0, rel: [0, 2, 2, 0, 0, 0], fingers: [1, 3, 4, 1, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 2, 1, 0], fingers: [null, 1, 3, 4, 2, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 3, 1], fingers: [null, null, 0, 2, 3, 1], barre: false },
    { rootAt: 0, rel: [0, 2, 2, 0, 0, 3], fingers: [1, 3, 4, 1, 1, 4], barre: true },
    { rootAt: 3, rel: [null, 3, 1, 0, 1, null], fingers: [null, 3, 1, 0, 2, null], barre: false }
  ],
  7: [
    { rootAt: 0, rel: [0, 2, 0, 1, 0, 0], fingers: [1, 3, 1, 2, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 2, 0], fingers: [null, 1, 3, 1, 4, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 1, 2], fingers: [null, null, 0, 2, 1, 3], barre: false },
    { rootAt: 0, rel: [0, 2, 0, 1, 3, 0], fingers: [1, 2, 1, 1, 4, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 2, 3], fingers: [null, 1, 2, 1, 3, 4], barre: true },
    { rootAt: 3, rel: [null, 3, 2, 3, 1, 0], fingers: [null, 3, 2, 4, 1, 0], barre: false }
  ],
  m7: [
    { rootAt: 0, rel: [0, 2, 0, 0, 0, 0], fingers: [1, 3, 1, 1, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 1, 0], fingers: [null, 1, 3, 1, 2, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 1, 1], fingers: [null, null, 0, 2, 1, 1], barre: false },
    { rootAt: 0, rel: [0, 2, 0, 0, 0, 3], fingers: [1, 3, 1, 1, 1, 4], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 1, 3], fingers: [null, 1, 3, 1, 2, 4], barre: true }
  ],
  maj7: [
    { rootAt: 0, rel: [0, 2, 1, 1, 0, 0], fingers: [1, 4, 2, 3, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 1, 2, 0], fingers: [null, 1, 3, 2, 4, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 2, 2], fingers: [null, null, 0, 1, 1, 1], barre: false },
    { rootAt: 3, rel: [null, 3, 2, 0, 0, 0], fingers: [null, 3, 2, 0, 0, 0], barre: false },
    { rootAt: 0, rel: [0, 2, 1, 1, 0, 2], fingers: [1, 3, 1, 2, 1, 4], barre: true }
  ],
  6: [
    { rootAt: 0, rel: [0, 2, 2, 1, 2, 0], fingers: [1, 3, 4, 2, 4, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 2, 2, 2], fingers: [null, 1, 3, 3, 3, 3], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 0, 2], fingers: [null, null, 0, 2, 0, 3], barre: false },
    { rootAt: 0, rel: [0, 2, 2, 1, 2, 2], fingers: [1, 2, 3, 1, 3, 4], barre: true }
  ],
  add9: [
    { rootAt: 0, rel: [0, 2, 2, 1, 0, 2], fingers: [1, 3, 4, 2, 1, 4], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 4, 2, 0], fingers: [null, 1, 2, 4, 3, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 3, 0], fingers: [null, null, 0, 1, 3, 0], barre: false },
    { rootAt: 3, rel: [null, 3, 2, 0, 3, 0], fingers: [null, 2, 1, 0, 3, 0], barre: false }
  ],
  '6add9': [
    { rootAt: 0, rel: [0, 2, 2, 1, 2, 2], fingers: [1, 2, 3, 1, 3, 4], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 2, 2, 2], fingers: [null, 1, 2, 2, 2, 2], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 0, 0], fingers: [null, null, 0, 2, 0, 0], barre: false }
  ],
  maj9: [
    { rootAt: 0, rel: [0, 2, 1, 1, 0, 2], fingers: [1, 3, 1, 2, 1, 4], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 1, 0, 0], fingers: [null, 1, 3, 2, 1, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 2, 0], fingers: [null, null, 0, 1, 2, 0], barre: false }
  ],
  maj11: [
    { rootAt: 0, rel: [0, 0, 1, 1, 0, 0], fingers: [1, 1, 2, 3, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 0, 1, 0, 0], fingers: [null, 1, 1, 2, 1, 1], barre: true }
  ],
  maj13: [
    { rootAt: 0, rel: [0, 2, 1, 1, 2, 2], fingers: [1, 3, 1, 2, 4, 4], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 1, 2, 2], fingers: [null, 1, 3, 2, 4, 4], barre: true }
  ],
  maj7b5: [
    { rootAt: 0, rel: [0, 1, 1, 1, 0, 0], fingers: [1, 2, 3, 4, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 1, 1, 2, 0], fingers: [null, 1, 2, 3, 4, 1], barre: true }
  ],
  'maj7#5': [
    { rootAt: 0, rel: [0, 3, 1, 1, 1, 0], fingers: [1, 4, 2, 2, 3, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 3, 1, 2, 1], fingers: [null, 1, 4, 2, 3, 1], barre: true }
  ],
  m6: [
    { rootAt: 0, rel: [0, 2, 2, 0, 2, 0], fingers: [1, 3, 4, 1, 4, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 2, 1, 2], fingers: [null, 1, 3, 4, 2, 4], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 0, 1], fingers: [null, null, 0, 2, 0, 1], barre: false }
  ],
  madd9: [
    { rootAt: 0, rel: [0, 2, 2, 0, 0, 2], fingers: [1, 3, 4, 1, 1, 4], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 4, 1, 0], fingers: [null, 1, 3, 4, 2, 1], barre: true }
  ],
  m9: [
    { rootAt: 0, rel: [0, 2, 0, 0, 0, 2], fingers: [1, 3, 1, 1, 1, 4], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 0, 0], fingers: [null, 1, 3, 1, 1, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 1, 0], fingers: [null, null, 0, 2, 1, 0], barre: false }
  ],
  m11: [
    { rootAt: 0, rel: [0, 0, 0, 0, 0, 0], fingers: [1, 1, 1, 1, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 0, 0, 1, 0], fingers: [null, 1, 1, 1, 2, 1], barre: true }
  ],
  mmaj7: [
    { rootAt: 0, rel: [0, 2, 1, 0, 0, 0], fingers: [1, 3, 2, 1, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 1, 1, 0], fingers: [null, 1, 4, 2, 3, 1], barre: true }
  ],
  'm7#5': [
    { rootAt: 0, rel: [0, 3, 0, 0, 1, 0], fingers: [1, 4, 1, 1, 2, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 3, 0, 1, 1], fingers: [null, 1, 4, 1, 2, 3], barre: true }
  ],
  9: [
    { rootAt: 0, rel: [0, 2, 0, 1, 0, 2], fingers: [1, 3, 1, 2, 1, 4], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 0, 0], fingers: [null, 1, 3, 1, 1, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 1, 0], fingers: [null, null, 0, 2, 1, 0], barre: false },
    { rootAt: 1, rel: [null, 0, 2, 4, 2, 3], fingers: [null, 1, 2, 4, 3, 3], barre: false }
  ],
  11: [
    { rootAt: 0, rel: [0, 0, 0, 1, 0, 0], fingers: [1, 1, 1, 2, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 0, 0, 0, 0], fingers: [null, 1, 1, 1, 1, 1], barre: true }
  ],
  13: [
    { rootAt: 0, rel: [0, 2, 0, 1, 2, 2], fingers: [1, 3, 1, 2, 4, 4], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 2, 2], fingers: [null, 1, 2, 1, 3, 4], barre: true }
  ],
  '7b5': [
    { rootAt: 0, rel: [0, 1, 0, 1, 0, 0], fingers: [1, 2, 1, 3, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 1, 0, 2, 0], fingers: [null, 1, 2, 1, 4, 1], barre: true }
  ],
  '7#5': [
    { rootAt: 0, rel: [0, 3, 0, 1, 1, 0], fingers: [1, 4, 1, 2, 3, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 3, 0, 2, 1], fingers: [null, 1, 4, 1, 3, 2], barre: true }
  ],
  '7b9': [
    { rootAt: 0, rel: [0, 2, 0, 1, 0, 1], fingers: [1, 3, 1, 2, 1, 2], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 2, 1], fingers: [null, 1, 3, 1, 4, 2], barre: true }
  ],
  '7#9': [
    { rootAt: 0, rel: [0, 2, 0, 1, 3, 0], fingers: [1, 2, 1, 1, 4, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 2, 3], fingers: [null, 1, 2, 1, 3, 4], barre: true }
  ],
  '7#11': [
    { rootAt: 0, rel: [0, 2, 0, 1, 0, 0], fingers: [1, 3, 1, 2, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 2, 0], fingers: [null, 1, 3, 1, 4, 1], barre: true },
    { rootAt: 0, rel: [0, 2, 0, 3, 0, 0], fingers: [1, 2, 1, 4, 1, 1], barre: true }
  ],
  5: [
    { rootAt: 0, rel: [0, 2, 2, null, null, null], fingers: [1, 3, 4, null, null, null], barre: false },
    { rootAt: 1, rel: [null, 0, 2, 2, null, null], fingers: [null, 1, 3, 4, null, null], barre: false },
    { rootAt: 0, rel: [0, 2, 2, 0, null, null], fingers: [1, 3, 4, 1, null, null], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 3, null], fingers: [null, null, 0, 1, 3, null], barre: false }
  ],
  sus2: [
    { rootAt: 0, rel: [0, 2, 2, 4, 0, 0], fingers: [1, 2, 3, 4, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 2, 0, 0], fingers: [null, 1, 3, 4, 1, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 3, 0], fingers: [null, null, 0, 1, 3, 0], barre: false }
  ],
  sus4: [
    { rootAt: 0, rel: [0, 2, 2, 2, 0, 0], fingers: [1, 2, 3, 4, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 2, 3, 0], fingers: [null, 1, 2, 3, 4, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 3, 3], fingers: [null, null, 0, 1, 2, 3], barre: false }
  ],
  '7sus4': [
    { rootAt: 0, rel: [0, 2, 0, 2, 0, 0], fingers: [1, 3, 1, 4, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 3, 0], fingers: [null, 1, 2, 1, 4, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 2, 1, 3], fingers: [null, null, 0, 2, 1, 4], barre: false }
  ],
  '9sus4': [
    { rootAt: 0, rel: [0, 0, 0, 0, 0, 0], fingers: [1, 1, 1, 1, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 0, 0, 0, 0], fingers: [null, 1, 1, 1, 1, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 2, 0, 0, 0], fingers: [null, 1, 3, 1, 1, 1], barre: true }
  ],
  dim: [
    { rootAt: 1, rel: [null, 0, 1, 2, 1, null], fingers: [null, 1, 2, 4, 3, null], barre: false },
    { rootAt: 2, rel: [null, null, 0, 1, 0, 1], fingers: [null, null, 0, 1, 0, 2], barre: false },
    { rootAt: 0, rel: [0, 1, 2, 0, null, null], fingers: [1, 2, 4, 1, null, null], barre: false },
    { rootAt: 1, rel: [null, 0, 1, 2, 1, 2], fingers: [null, 1, 2, 4, 3, 4], barre: false }
  ],
  dim7: [
    { rootAt: 1, rel: [null, 0, 1, 2, 1, 2], fingers: [null, 1, 2, 4, 3, 4], barre: false },
    { rootAt: 2, rel: [null, null, 0, 1, 0, 1], fingers: [null, null, 0, 2, 1, 3], barre: false },
    { rootAt: 0, rel: [0, 1, 2, 0, 2, null], fingers: [1, 2, 4, 1, 3, null], barre: false },
    { rootAt: 1, rel: [null, 0, 1, 2, 1, null], fingers: [null, 1, 2, 4, 3, null], barre: false }
  ],
  m7b5: [
    { rootAt: 0, rel: [0, 1, 2, 0, 3, 0], fingers: [1, 2, 3, 1, 4, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 1, 0, 1, null], fingers: [null, 1, 3, 1, 4, null], barre: true },
    { rootAt: 2, rel: [null, null, 0, 1, 1, 1], fingers: [null, null, 0, 1, 1, 1], barre: false },
    { rootAt: 1, rel: [null, 0, 1, 2, 1, 3], fingers: [null, 1, 2, 3, 2, 4], barre: false }
  ],
  aug: [
    { rootAt: 0, rel: [0, 3, 2, 1, 1, 0], fingers: [1, 4, 3, 2, 2, 1], barre: true },
    { rootAt: 1, rel: [null, 0, 3, 2, 2, 1], fingers: [null, 1, 4, 2, 3, 1], barre: true },
    { rootAt: 2, rel: [null, null, 0, 3, 3, 2], fingers: [null, null, 0, 2, 3, 1], barre: false },
    { rootAt: 0, rel: [0, 3, 2, 1, 1, 4], fingers: [1, 3, 2, 1, 1, 4], barre: true }
  ]
};

/**
 * @param {string} root
 * @param {boolean} [preferFlats]
 */
export function noteName(root, preferFlats = false) {
  const idx = ROOT_INDEX[FLAT_TO_SHARP[root] || root];
  if (idx == null) return root;
  return preferFlats ? NOTE_FLAT[idx] : CHORD_ROOTS[idx];
}

/**
 * @param {string} root
 * @param {string[]} degrees
 * @param {boolean} [preferFlats]
 */
export function chordNotes(root, degrees, preferFlats = false) {
  const r = FLAT_TO_SHARP[root] || root;
  const idx = ROOT_INDEX[r];
  if (idx == null) return [];
  return degrees.map((deg) => {
    const semi = DEGREE_SEMITONES[deg];
    if (semi == null) return '?';
    const n = (idx + (semi % 12) + 12) % 12;
    return preferFlats ? NOTE_FLAT[n] : CHORD_ROOTS[n];
  });
}

/**
 * @param {string} root
 * @param {string} qualityId
 */
export function getChordInfo(root, qualityId) {
  const r = FLAT_TO_SHARP[root] || root;
  const q = QUALITY_BY_ID[qualityId] || QUALITY_BY_ID.major;
  const preferFlats = /b/.test(String(root));
  const notes = chordNotes(r, q.degrees, preferFlats);
  const titleRoot = preferFlats ? noteName(r, true) : r;
  return {
    root: r,
    quality: q.id,
    symbol: titleRoot + q.symbol,
    title: `${titleRoot} ${q.label}`,
    name: q.label,
    aliases: q.aliases.slice(),
    steps: q.steps,
    degrees: q.degrees.slice(),
    notes,
    notesText: notes.join(' '),
    family: q.family,
    popular: q.popular
  };
}

/**
 * Pitch class (0–11) sounding on a string at a fret (null = muted).
 * @param {number} stringIndex
 * @param {number|null} fret
 */
export function pitchClassAt(stringIndex, fret) {
  if (fret == null || fret < 0) return null;
  return (OPEN_STRING_PC[stringIndex] + fret) % 12;
}

/**
 * Note names for each string of a voicing (null = muted).
 * @param {{ frets: (number|null)[] }} voicing
 * @param {boolean} [preferFlats]
 */
export function voicingNotes(voicing, preferFlats = false) {
  if (!voicing?.frets) return [];
  return voicing.frets.map((fret, i) => {
    const pc = pitchClassAt(i, fret);
    if (pc == null) return null;
    return preferFlats ? NOTE_FLAT[pc] : CHORD_ROOTS[pc];
  });
}

/**
 * @param {string} symbol
 */
export function parseChordSymbol(symbol) {
  const raw = String(symbol || '').trim();
  if (!raw) return null;
  const match = raw.match(/^([A-G])([#b]?)(.*)$/i);
  if (!match) return null;
  let root = match[1].toUpperCase() + (match[2] || '');
  if (FLAT_TO_SHARP[root]) root = FLAT_TO_SHARP[root];
  let rest = match[3] || '';
  let bass = null;
  const slash = rest.indexOf('/');
  if (slash !== -1) {
    const bassRaw = rest.slice(slash + 1).trim();
    rest = rest.slice(0, slash);
    const bassMatch = bassRaw.match(/^([A-G])([#b]?)$/i);
    if (bassMatch) {
      bass = bassMatch[1].toUpperCase() + (bassMatch[2] || '');
      if (FLAT_TO_SHARP[bass]) bass = FLAT_TO_SHARP[bass];
    }
  }
  const quality = qualityFromSuffix(rest);
  return { root, quality, suffix: rest, bass };
}

function qualityFromSuffix(suffix) {
  const s = String(suffix || '');
  const lower = s.toLowerCase();
  if (!lower || lower === 'maj') return 'major';
  // Longest match first
  const ids = CHORD_QUALITIES.map((q) => q.symbol).filter(Boolean).sort((a, b) => b.length - a.length);
  for (const sym of ids) {
    if (lower === sym.toLowerCase()) {
      return CHORD_QUALITIES.find((q) => q.symbol === sym).id;
    }
  }
  for (const q of CHORD_QUALITIES) {
    if (q.aliases.some((a) => a.toLowerCase() === lower)) return q.id;
  }
  if (lower === 'm' || lower === 'min' || lower === 'minor' || lower === '-') return 'minor';
  if (lower === 'dom7') return '7';
  if (lower === 'sus') return 'sus4';
  if (lower === 'power') return '5';
  if (lower === '°' || lower === 'o') return 'dim';
  if (lower === '+' ) return 'aug';
  if (lower.startsWith('maj')) return QUALITY_BY_ID[lower] ? lower : 'maj7';
  if (lower.startsWith('m7b5') || lower === 'ø' || lower === 'ø7') return 'm7b5';
  if (lower.startsWith('m')) {
    const rest = 'm' + lower.slice(1);
    if (QUALITY_BY_ID[rest]) return rest;
    return 'minor';
  }
  if (QUALITY_BY_ID[lower]) return lower;
  return 'major';
}

export function chordSymbolFor(root, qualityId) {
  const q = QUALITY_BY_ID[qualityId] || QUALITY_BY_ID.major;
  return root + q.symbol;
}

export function normalizeSymbol(symbol) {
  const parsed = parseChordSymbol(symbol);
  if (!parsed) return String(symbol || '').trim();
  const base = chordSymbolFor(parsed.root, parsed.quality);
  return parsed.bass ? `${base}/${parsed.bass}` : base;
}

/**
 * @param {{ popularOnly?: boolean }} [opts]
 */
export function listQualities(opts = {}) {
  const all = CHORD_QUALITIES.slice();
  if (opts.popularOnly) return all.filter((q) => q.popular);
  return all;
}

/**
 * Grouped for finder UI rows.
 * @param {{ popularOnly?: boolean }} [opts]
 */
export function listQualityGroups(opts = {}) {
  const list = listQualities(opts);
  const order = ['Major', 'Minor', 'Dominant', 'Suspended', 'Diminished', 'Augmented'];
  return order
    .map((family) => ({ family, qualities: list.filter((q) => q.family === family) }))
    .filter((g) => g.qualities.length);
}

function v({ root, quality, frets, fingers, baseFret = 1, barre = null, variation = 0, form = '' }) {
  const symbol = chordSymbolFor(root, quality);
  const notes = voicingNotes({ frets });
  return {
    id: `${symbol}-${variation}`,
    symbol,
    root,
    quality,
    baseFret,
    frets: frets.slice(),
    fingers: fingers.slice(),
    barre,
    variation,
    form,
    notes,
    notesText: notes.filter(Boolean).join(' ')
  };
}

function rootFretOnString(root, stringIndex) {
  const idx = ROOT_INDEX[root];
  if (idx == null) return null;
  return (idx - OPEN_STRING_PC[stringIndex] + 12) % 12;
}

function placeMovable(root, quality, shape, octave = 0) {
  const base = rootFretOnString(root, shape.rootAt);
  if (base == null) return null;
  const offset = base + octave * 12;
  if (offset < 0 || offset > MAX_NECK) return null;

  // Skip unplayable: any relative fret that would go below 0 when offset is 0 and rel negative — N/A
  const frets = shape.rel.map((n) => {
    if (n == null) return null;
    return n + offset;
  });
  if (frets.some((f) => typeof f === 'number' && (f < 0 || f > MAX_NECK + 4))) return null;

  const pressed = frets.filter((f) => typeof f === 'number' && f > 0);
  const baseFret = pressed.length ? Math.min(...pressed) : Math.max(1, offset || 1);
  const barre = shape.barre && offset > 0 ? offset : shape.barre && offset === 0 ? null : null;
  // Full barre marker when template says barre and multiple strings at offset
  let barreFret = null;
  if (shape.barre && offset >= 1) {
    const atBarre = frets.filter((f) => f === offset).length;
    if (atBarre >= 2) barreFret = offset;
  }

  return v({
    root,
    quality,
    frets,
    fingers: shape.fingers,
    baseFret: offset >= 1 ? offset : baseFret,
    barre: barreFret,
    form: `s${shape.rootAt}-o${octave}`
  });
}

/**
 * @param {string} root
 * @param {string} quality
 */
export function listVariations(root, quality = 'major') {
  const r = FLAT_TO_SHARP[root] || root;
  if (ROOT_INDEX[r] == null) return [];
  const q = QUALITY_BY_ID[quality] ? quality : 'major';

  const seen = new Set();
  /** @type {ReturnType<typeof v>[]} */
  const list = [];

  const push = (voicing) => {
    if (!voicing) return;
    const key = voicing.frets.map((f) => (f == null ? 'x' : f)).join('-');
    if (seen.has(key)) return;
    // Require at least 2 sounding chord tones when possible
    const sounding = voicing.frets.filter((f) => f != null).length;
    if (sounding < 2) return;
    seen.add(key);
    list.push({
      ...voicing,
      variation: list.length,
      id: `${voicing.symbol}-${list.length}`
    });
  };

  for (const shape of OPEN_SHAPES[q] || []) {
    if (shape.root !== r) continue;
    push(
      v({
        root: r,
        quality: q,
        frets: shape.frets,
        fingers: shape.fingers,
        baseFret: shape.barre || 1,
        barre: shape.barre || null,
        form: 'open'
      })
    );
  }

  const shapes = MOVABLE_SHAPES[q] || MOVABLE_SHAPES.major;
  for (const shape of shapes) {
    for (let octave = 0; octave <= 1; octave++) {
      push(placeMovable(r, q, shape, octave));
    }
  }

  // If a rare quality has no dedicated shapes, fall back to triad/7th relatives
  if (!list.length) {
    const fallbackId = q.startsWith('m') ? 'minor' : q.includes('sus') ? 'sus4' : 'major';
    for (const shape of MOVABLE_SHAPES[fallbackId] || MOVABLE_SHAPES.major) {
      push(placeMovable(r, q, shape, 0));
      push(placeMovable(r, q, shape, 1));
    }
  }

  list.sort((a, b) => {
    // Open-position shapes first, then ascending by lowest fretted fret.
    const aOpen = a.form === 'open' ? 0 : 1;
    const bOpen = b.form === 'open' ? 0 : 1;
    if (aOpen !== bOpen) return aOpen - bOpen;
    const aPressed = a.frets.filter((f) => typeof f === 'number' && f > 0);
    const bPressed = b.frets.filter((f) => typeof f === 'number' && f > 0);
    const aMin = aPressed.length ? Math.min(...aPressed) : a.baseFret || 1;
    const bMin = bPressed.length ? Math.min(...bPressed) : b.baseFret || 1;
    if (aMin !== bMin) return aMin - bMin;
    const aBase = a.baseFret || 1;
    const bBase = b.baseFret || 1;
    if (aBase !== bBase) return aBase - bBase;
    const aKey = a.frets.map((f) => (f == null ? 'x' : f)).join('-');
    const bKey = b.frets.map((f) => (f == null ? 'x' : f)).join('-');
    return aKey.localeCompare(bKey);
  });

  return list.map((voicing, index) => ({
    ...voicing,
    variation: index,
    id: `${voicing.symbol}-${index}`
  }));
}

/**
 * @param {string} symbol
 * @param {number} [variation]
 */
export function lookupChord(symbol, variation = 0) {
  const parsed = parseChordSymbol(symbol);
  if (!parsed) return null;
  const vars = listVariations(parsed.root, parsed.quality);
  if (!vars.length) return null;
  const idx = Math.max(0, Math.min(vars.length - 1, Number(variation) || 0));
  return vars[idx];
}

/**
 * @param {object[]} bank
 * @param {string} symbol
 * @param {{ sourceLibraryId?: string|null }} [opts]
 */
export function upsertChordBankEntry(bank, symbol, opts = {}) {
  const normalized = normalizeSymbol(symbol);
  const list = Array.isArray(bank) ? bank.slice() : [];
  const existing = list.find((e) => e.normalized === normalized || e.symbol === normalized);
  if (existing) {
    return { bank: list, entry: existing, created: false };
  }
  const info = parseChordSymbol(normalized);
  const theory = info ? getChordInfo(info.root, info.quality) : null;
  const entry = {
    id: `chord-${normalized}-${Date.now()}`,
    symbol: normalized,
    normalized,
    sourceLibraryId: opts.sourceLibraryId ?? null,
    addedAt: new Date().toISOString(),
    tags: [],
    notes: theory?.notes || [],
    steps: theory?.steps || ''
  };
  list.push(entry);
  return { bank: list, entry, created: true };
}
