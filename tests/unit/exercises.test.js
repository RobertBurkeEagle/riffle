import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExerciseSession,
  defaultDifficultyForSkill,
  appendPracticeEvent,
  advanceLearningDayIfNeeded,
  localDateKey,
  PRACTICE_HISTORY_CAP
} from '../../src/domain/exercises.js';

describe('exercises', () => {
  it('defaults difficulty from skill', () => {
    assert.equal(defaultDifficultyForSkill('beginner'), 'easy');
    assert.equal(defaultDifficultyForSkill('advanced'), 'challenge');
  });

  it('builds chord session with transpose', () => {
    const session = buildExerciseSession({
      mode: 'chord',
      difficulty: 'standard',
      skillLevel: 'intermediate',
      transpose: 2
    });
    assert.equal(session.mode, 'chord');
    assert.ok(session.chordProgression.length >= 2);
    assert.equal(session.transpose, 2);
  });

  it('caps practice history', () => {
    let history = [];
    for (let i = 0; i < PRACTICE_HISTORY_CAP + 5; i++) {
      history = appendPracticeEvent(history, { type: 't', summary: String(i) });
    }
    assert.equal(history.length, PRACTICE_HISTORY_CAP);
    assert.equal(history[0].summary, '5');
  });

  it('advances dayCount only on a new local calendar day', () => {
    const profile = { dayCount: 1, lastPracticeLocalDate: null };
    const day1 = new Date(2026, 0, 1, 10, 0, 0);
    assert.equal(advanceLearningDayIfNeeded(profile, day1), true);
    assert.equal(profile.dayCount, 1);
    assert.equal(profile.lastPracticeLocalDate, localDateKey(day1));

    assert.equal(advanceLearningDayIfNeeded(profile, new Date(2026, 0, 1, 22, 0, 0)), false);
    assert.equal(profile.dayCount, 1);

    const day2 = new Date(2026, 0, 2, 9, 0, 0);
    assert.equal(advanceLearningDayIfNeeded(profile, day2), true);
    assert.equal(profile.dayCount, 2);
    assert.equal(profile.lastPracticeLocalDate, localDateKey(day2));
  });
});
