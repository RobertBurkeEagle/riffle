import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAssistantSystemPrompt,
  capAssistantHistory,
  createAssistantMessage,
  ASSISTANT_HISTORY_LIMIT,
  ASSISTANT_GUIDANCE
} from '../../src/domain/assistant.js';

describe('assistant', () => {
  it('builds a skill-aware system prompt', () => {
    const prompt = buildAssistantSystemPrompt(
      {
        skillLevel: 'beginner',
        genres: ['acoustic-folk'],
        learningPrompt: 'You are coaching a beginner-level guitarist.'
      },
      { lessonTitle: 'Travis pattern A' }
    );
    assert.match(prompt, /beginner/i);
    assert.match(prompt, /Travis pattern A/);
    assert.match(prompt, /Acoustic|Folk|acoustic/i);
    assert.ok(prompt.includes(ASSISTANT_GUIDANCE));
    assert.match(prompt, /simple language/i);
  });

  it('caps history while keeping a leading system message', () => {
    const system = createAssistantMessage('system', 'sys');
    const turns = [];
    for (let i = 0; i < ASSISTANT_HISTORY_LIMIT + 6; i++) {
      turns.push(createAssistantMessage(i % 2 === 0 ? 'user' : 'assistant', `m${i}`));
    }
    const capped = capAssistantHistory([system, ...turns], ASSISTANT_HISTORY_LIMIT);
    assert.equal(capped[0].role, 'system');
    assert.equal(capped.length, ASSISTANT_HISTORY_LIMIT + 1);
    assert.equal(capped[1].content, `m${turns.length - ASSISTANT_HISTORY_LIMIT}`);
  });

  it('createAssistantMessage trims content', () => {
    const msg = createAssistantMessage('user', '  hello  ');
    assert.deepEqual(msg, { role: 'user', content: 'hello' });
  });
});
