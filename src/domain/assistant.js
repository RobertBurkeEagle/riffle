import { GENRE_LABELS } from './roadmap.js';

export const ASSISTANT_HISTORY_LIMIT = 12;
export const ASSISTANT_GUIDANCE =
  'Guitar coaching answers — not a substitute for a teacher.';

/**
 * @param {string} role
 * @param {string} content
 */
export function createAssistantMessage(role, content) {
  return {
    role,
    content: String(content || '').trim()
  };
}

/**
 * Keep the last N non-system messages; always preserve a leading system message if present.
 * @param {Array<{ role: string, content: string }>} messages
 * @param {number} [limit]
 */
export function capAssistantHistory(messages, limit = ASSISTANT_HISTORY_LIMIT) {
  const list = Array.isArray(messages) ? messages.filter((m) => m?.content) : [];
  if (!list.length) return [];
  const system = list[0]?.role === 'system' ? list[0] : null;
  const rest = system ? list.slice(1) : list.slice();
  const capped = rest.slice(-Math.max(limit, 1));
  return system ? [system, ...capped] : capped;
}

/**
 * @param {object} [profile]
 * @param {{ lessonTitle?: string | null }} [ctx]
 */
export function buildAssistantSystemPrompt(profile, ctx = {}) {
  const skill = profile?.skillLevel || 'unspecified';
  const genres =
    (profile?.genres || []).map((g) => GENRE_LABELS[g] || g).join(', ') || 'general';
  const lessonLine = ctx.lessonTitle
    ? `They are currently in the lesson “${ctx.lessonTitle}”.`
    : 'They may ask about techniques, chords, practice, or their roadmap.';
  const promptSlice =
    typeof profile?.learningPrompt === 'string' &&
    profile.learningPrompt &&
    !profile.learningPrompt.startsWith('Continuous AI Adaptation is off')
      ? profile.learningPrompt.slice(0, 400)
      : '';

  const lines = [
    'You are Riffle’s guitar learning assistant.',
    'Answer clearly and practically for someone practicing at home with a guitar.',
    `Learner skill level: ${skill}. Prefer ${skill === 'beginner' ? 'simple language, short steps, and encouragement' : 'precise technique tips matched to their level'}.`,
    `Genres of interest: ${genres}.`,
    lessonLine,
    'Stay on guitar learning, practice, music theory basics, and gear relevant to practicing.',
    'If asked something off-topic, briefly redirect to guitar practice.',
    'Do not claim to hear their playing. Label uncertain advice as guidance.',
    ASSISTANT_GUIDANCE
  ];

  if (promptSlice) {
    lines.push('', 'Profile coaching context (may be incomplete):', promptSlice);
  }

  return lines.join('\n');
}

/**
 * Call the local assistant proxy (server holds XAI_API_KEY).
 * @param {{ messages: Array<{ role: string, content: string }>, profile?: object, lessonTitle?: string | null }} opts
 * @returns {Promise<string>}
 */
export async function askAssistant({ messages, profile, lessonTitle } = {}) {
  // System prompt is built server-side from sanitized context (SEC-001).
  const withoutSystem = (messages || []).filter((m) => m.role !== 'system');
  const payload = capAssistantHistory(withoutSystem);
  const learningPrompt =
    typeof profile?.learningPrompt === 'string' &&
    profile.learningPrompt &&
    !profile.learningPrompt.startsWith('Continuous AI Adaptation is off')
      ? profile.learningPrompt.slice(0, 400)
      : '';

  let res;
  try {
    res = await fetch('/api/assistant/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: payload,
        context: {
          skillLevel: profile?.skillLevel || null,
          genres: Array.isArray(profile?.genres) ? profile.genres.slice(0, 8) : [],
          learningPrompt,
          lessonTitle: lessonTitle || null
        }
      })
    });
  } catch {
    const err = new Error('Could not reach the assistant. Is the Riffle server running?');
    err.code = 'NETWORK';
    throw err;
  }

  const raw = await res.text();
  let data = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const looksLikeHtml = /^\s*</.test(raw || '');
    const message = looksLikeHtml
      ? 'Assistant API not found. Restart with npm start (assistant server), not static serve.'
      : data?.error ||
        (res.status === 503
          ? 'Assistant unavailable — API key not configured.'
          : 'Assistant request failed.');
    const err = new Error(typeof message === 'string' ? message : 'Assistant request failed.');
    err.code = data?.code || `HTTP_${res.status}`;
    throw err;
  }

  if (!data?.reply) {
    const err = new Error('Assistant returned an empty reply.');
    err.code = 'EMPTY_REPLY';
    throw err;
  }

  return String(data.reply);
}
