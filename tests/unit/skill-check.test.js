import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  skillLevelFromScore,
  scoreSkillAnswers,
  SKILL_QUESTIONS,
  parseKnownSongs,
  normalizeFocus,
  MAX_SKILL_SCORE
} from '../../src/domain/skill-check.js';

describe('skill-check', () => {
  it('has six technique questions', () => {
    assert.equal(SKILL_QUESTIONS.length, 6);
    assert.equal(MAX_SKILL_SCORE, 12);
  });

  it('maps thresholds for expanded quiz', () => {
    assert.equal(skillLevelFromScore(0), 'beginner');
    assert.equal(skillLevelFromScore(4), 'beginner');
    assert.equal(skillLevelFromScore(5), 'intermediate');
    assert.equal(skillLevelFromScore(8), 'intermediate');
    assert.equal(skillLevelFromScore(9), 'advanced');
    assert.equal(skillLevelFromScore(12), 'advanced');
  });

  it('scores answer arrays', () => {
    assert.deepEqual(scoreSkillAnswers([2, 2, 2, 2, 2, 2]), { total: 12, level: 'advanced' });
    assert.deepEqual(scoreSkillAnswers([1, 1, 1, 1, 1, 0]), { total: 5, level: 'intermediate' });
  });

  it('parses known songs', () => {
    assert.deepEqual(parseKnownSongs('Blackbird, Wish You Were Here\nFast Car'), [
      'Blackbird',
      'Wish You Were Here',
      'Fast Car'
    ]);
  });

  it('normalizes focus', () => {
    assert.equal(normalizeFocus('technique'), 'technique');
    assert.equal(normalizeFocus('nope'), 'balanced');
  });
});
