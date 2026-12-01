import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPracticeClock,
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
});
