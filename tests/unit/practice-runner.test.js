import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPracticeClock,
  continuePracticeClock,
  remapPracticeBeat,
  tickPracticeClock,
  parseStrumTokens,
  msPerBeat,
  currentChordIndex
} from '../../src/domain/practice-runner.js';

describe('practice-runner', () => {
  it('parses strum tokens', () => {
    assert.deepEqual(parseStrumTokens('D D U U D U'), ['D', 'D', 'U', 'U', 'D', 'U']);
  });

  it('computes ms per beat', () => {
    assert.equal(msPerBeat(60), 1000);
    assert.equal(msPerBeat(120), 500);
  });

  it('advances chords every N beats', () => {
    let clock = createPracticeClock({
      mode: 'chord',
      bpm: 80,
      beatsPerChord: 4,
      chordCount: 3
    });
    assert.equal(currentChordIndex(clock), 0);
    for (let i = 0; i < 4; i += 1) {
      const result = tickPracticeClock(clock);
      clock = result.clock;
    }
    assert.equal(currentChordIndex(clock), 1);
    assert.equal(tickPracticeClock(clock).hints.chordChanged, false);
  });

  it('loops strum patterns', () => {
    let clock = createPracticeClock({
      mode: 'strum',
      bpm: 90,
      strumTokens: ['D', 'U']
    });
    const first = tickPracticeClock(clock);
    clock = first.clock;
    assert.equal(clock.strumIndex, 1);
    const second = tickPracticeClock(clock);
    assert.equal(second.clock.strumIndex, 0);
    assert.equal(second.hints.loopCompleted, true);
  });

  it('remaps beats when subdivision changes', () => {
    assert.equal(remapPracticeBeat(5, 4, 8), 10);
    assert.equal(remapPracticeBeat(10, 8, 4), 5);
    assert.equal(remapPracticeBeat(3, 4, 4), 3);
  });

  it('continues clock progress across setting changes', () => {
    const prev = createPracticeClock({
      mode: 'chord',
      bpm: 80,
      beatsPerChord: 4,
      chordCount: 3,
      beat: 5,
      chordIndex: 1,
      loopsCompleted: 2
    });
    const next = continuePracticeClock(prev, {
      mode: 'chord',
      bpm: 100,
      beatsPerChord: 8,
      chordCount: 3
    });
    assert.equal(next.bpm, 100);
    assert.equal(next.beatsPerChord, 8);
    assert.equal(next.beat, 10);
    assert.equal(next.chordIndex, 1);
    assert.equal(next.loopsCompleted, 2);
  });
});
