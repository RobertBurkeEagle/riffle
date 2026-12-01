import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getLessonDrill,
  clampStepIndex,
  nextStepIndex,
  prevStepIndex,
  progressPercent,
  allStepsComplete,
  msPerBeat,
  cueForStep,
  lessonPracticeConfig,
  practiceModeForLessonType
} from '../../src/domain/lesson-player.js';

describe('lesson-player', () => {
  it('returns drills for travis, percussive, and capo', () => {
    const travis = getLessonDrill('travis');
    assert.equal(travis.type, 'travis');
    assert.ok(travis.steps.length >= 3);
    assert.ok(travis.defaultBpm > 0);
    assert.equal(travis.cue.kind, 'travis');

    const perc = getLessonDrill('percussive');
    assert.ok(perc.cue.beats.includes('X'));

    const capo = getLessonDrill('capo');
    assert.equal(capo.cue.kind, 'capo');
    assert.equal(capo.cue.soundingChord, 'A');
    assert.match(capo.cue.display, /Capo 2/);
  });

  it('clamps and advances step indices', () => {
    assert.equal(clampStepIndex(-1, 4), 0);
    assert.equal(clampStepIndex(99, 4), 3);
    assert.equal(nextStepIndex(0, 4), 1);
    assert.equal(nextStepIndex(3, 4), 3);
    assert.equal(prevStepIndex(0, 4), 0);
  });

  it('computes progress', () => {
    assert.equal(progressPercent([0, 1], 4), 50);
    assert.equal(allStepsComplete([0, 1, 2, 3], 4), true);
    assert.equal(allStepsComplete([0, 1], 4), false);
  });

  it('msPerBeat respects BPM', () => {
    assert.equal(msPerBeat(60), 1000);
    assert.equal(msPerBeat(120), 500);
  });

  it('maps chord-fluency steps onto distinct cues and configs', () => {
    const chords = getLessonDrill('chords');

    const shape = cueForStep('chords', 0);
    assert.equal(shape.kind, 'shape-review');
    assert.deepEqual(shape.beats, ['G', 'C', 'D', 'Em']);

    const pair = lessonPracticeConfig(chords, 75, 1);
    assert.equal(pair.mode, 'chord');
    assert.deepEqual(pair.chordProgression, ['G', 'C']);

    const strum = lessonPracticeConfig(chords, 75, 2);
    assert.equal(strum.mode, 'strum');
    assert.ok(strum.strumTokens.includes('D'));
    assert.equal(practiceModeForLessonType('chords', 2), 'strum');

    const loop = lessonPracticeConfig(chords, 75, 3);
    assert.equal(loop.mode, 'chord');
    assert.deepEqual(loop.chordProgression, ['G', 'C', 'D', 'Em']);
    assert.equal(practiceModeForLessonType('chords', 3), 'chord');
  });

  it('loads unique drills per lesson id within a phase', () => {
    const a = getLessonDrill('chords', 'p1l1');
    const b = getLessonDrill('chords', 'p1l2');
    const c = getLessonDrill('chords', 'p1l3');
    assert.notEqual(a.steps[0], b.steps[0]);
    assert.notEqual(b.steps[0], c.steps[0]);
    assert.equal(a.label, 'Core shape review');
    assert.equal(b.label, 'Two-chord transitions');
    assert.deepEqual(b.stepCues[0].beats, ['G', 'C']);

    const pair = lessonPracticeConfig(b, 72, 0);
    assert.deepEqual(pair.chordProgression, ['G', 'C']);
  });

  it('resolves travis aliases when type differs from default lesson id', () => {
    const travis = getLessonDrill('travis', 'p2l1');
    assert.equal(travis.type, 'travis');
    assert.match(travis.steps[0], /thumb/i);
  });
});
