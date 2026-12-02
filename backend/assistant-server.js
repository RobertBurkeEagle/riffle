import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildAssistantSystemPrompt } from '../src/domain/assistant.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function resolveAppRoot() {
  const fromFile = resolve(__dirname, '..');
  if (existsSync(resolve(fromFile, 'riffle_web_app.html'))) return fromFile;
  // Bundled hosts (Vercel) keep static files at the project cwd, not next to this module.
  if (existsSync(resolve(process.cwd(), 'riffle_web_app.html'))) return process.cwd();
  return fromFile;
}

const ROOT = resolveAppRoot();
const RATE_WINDOW_MS = 60_000;
const MAX_MESSAGE_CHARS = 8_000;
const MAX_MESSAGES = 24;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip'
};

function loadEnvFile() {
  const envPath = resolve(ROOT, '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadEnvFile();

const PORT = Number(process.env.PORT) || 5173;
// Prefer loopback so the xAI key is not reachable from the LAN by default (SEC-001).
const BIND_HOST = process.env.HOST || '127.0.0.1';
const RIFFLE_API_SECRET = process.env.RIFFLE_API_SECRET || '';
const CHAT_RATE_LIMIT = Number(process.env.RIFFLE_CHAT_RATE_LIMIT) || 30;
const EXTRACT_RATE_LIMIT = Number(process.env.RIFFLE_EXTRACT_RATE_LIMIT) || 10;
const XAI_API_KEY = process.env.XAI_API_KEY || '';
const XAI_BASE_URL = (process.env.XAI_BASE_URL || 'https://api.x.ai/v1').replace(/\/$/, '');
const XAI_MODEL = process.env.XAI_MODEL || 'grok-4.3';

const ALLOWED_SKILLS = new Set(['beginner', 'intermediate', 'advanced']);
const ALLOWED_GENRES = new Set([
  'acoustic-folk',
  'rock-alt',
  'jazz-blues',
  'metal',
  'classical'
]);

/** @type {Map<string, { count: number, reset: number }>} */
const rateBuckets = new Map();

function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...extraHeaders
  });
  res.end(payload);
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw);
}

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof raw === 'string' && raw.trim()) return raw.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function rateLimit(key, limit) {
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.reset) {
    bucket = { count: 0, reset: now + RATE_WINDOW_MS };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

function requestHostname(req) {
  const header = req?.headers?.['x-forwarded-host'] || req?.headers?.host || '';
  const raw = Array.isArray(header) ? header[0] : header;
  return String(raw).split(',')[0].trim().replace(/:\d+$/, '').toLowerCase();
}

function isAllowedOrigin(origin, req) {
  if (!origin) return true; // same-origin / non-browser
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
    // Deployed preview: the page and the API share a host (e.g. *.vercel.app).
    const expected = requestHostname(req);
    return Boolean(expected) && host === expected;
  } catch {
    return false;
  }
}

function corsHeaders(req) {
  const origin = req.headers.origin;
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Riffle-Secret',
    Vary: 'Origin'
  };
  if (origin && isAllowedOrigin(origin, req)) {
    headers['Access-Control-Allow-Origin'] = origin;
  } else if (!origin) {
    headers['Access-Control-Allow-Origin'] = `http://127.0.0.1:${PORT}`;
  }
  return headers;
}

function checkApiAccess(req, res) {
  if (!RIFFLE_API_SECRET) return true;
  const provided = req.headers['x-riffle-secret'];
  if (provided === RIFFLE_API_SECRET) return true;
  sendJson(res, 401, { error: 'Unauthorized.', code: 'UNAUTHORIZED' }, corsHeaders(req));
  return false;
}

function isSensitiveRelative(rel) {
  const parts = String(rel || '').split(/[/\\]/).filter(Boolean);
  if (parts.some((part) => part.startsWith('.'))) return true;
  const top = (parts[0] || '').toLowerCase();
  return ['node_modules', 'backend', 'tests', 'docs', 'scripts', 'specs'].includes(top);
}

function safeStaticPath(urlPath) {
  const decoded = decodeURIComponent((urlPath || '/').split('?')[0]);
  let raw = decoded === '/' ? 'riffle_web_app.html' : decoded;
  // Common entry aliases → app shell
  if (raw === '/index.html' || raw === 'index.html' || raw === '/index' || raw === 'index') {
    raw = 'riffle_web_app.html';
  }
  if (raw.includes('\0')) return null;
  const normalized = normalize(raw).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
  if (isSensitiveRelative(normalized)) return null;
  const full = resolve(ROOT, normalized);
  const rootPrefix = ROOT.endsWith('\\') || ROOT.endsWith('/') ? ROOT : ROOT + '\\';
  // Windows-safe containment check (case-insensitive)
  if (!full.toLowerCase().startsWith(ROOT.toLowerCase())) return null;
  if (full.length > ROOT.length && !full.slice(ROOT.length).match(/^[/\\]/)) {
    // e.g. ROOT=C:\proj and full=C:\proj-evil\...
    if (!full.toLowerCase().startsWith(rootPrefix.toLowerCase()) && full.toLowerCase() !== ROOT.toLowerCase()) {
      return null;
    }
  }
  return full;
}

function serveStatic(req, res) {
  const filePath = safeStaticPath(req.url || '/');
  if (!filePath || !existsSync(filePath) || !statSync(filePath).isFile()) {
    // Bare paths with no extension → send people to the app instead of a blank 404
    const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
    const hasExt = /\.[a-z0-9]+$/i.test(pathname);
    if (!hasExt || pathname === '/' || pathname === '/index.html') {
      res.writeHead(302, { Location: '/riffle_web_app.html' });
      res.end();
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      '<!doctype html><meta charset="utf-8"><title>Not found</title>' +
        '<p>Not found.</p><p><a href="/riffle_web_app.html">Open Riffle</a></p>'
    );
    return;
  }
  const data = readFileSync(filePath);
  const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length });
  res.end(data);
}

const CHORD_EXTRACT_PROMPT = `Extract printed guitar CHORD SYMBOL LABELS from this sheet/lead sheet image.

INCLUDE only:
- Text labels on chord diagrams (boxes at top of page)
- Chord symbols written above the staff / above lyrics
- Chord names printed under TAB systems (like C, G, Am)

EXCLUDE:
- Do NOT invent chords by reading tablature fret numbers or standard notation pitches
- Ignore lyrics, titles, tempo, capo instructions, fingerings, and N.C./NC
- Ignore parenthetical capo shapes like (D) under A — keep the main non-parenthetical symbol only
- Trailing markers like G5* mean G5
- Scan the entire page, including later systems

Return unique chord symbols in first-seen order as a pure JSON array of strings. No markdown, no commentary.`;

function parseChordJsonArray(reply) {
  const match = String(reply || '').match(/\[[\s\S]*\]/);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[0]);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .slice(0, 64);
  } catch {
    return [];
  }
}

/**
 * Strip client system roles; only user/assistant turns are forwarded.
 * @param {unknown} messages
 */
function sanitizeChatMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim()
    )
    .slice(-MAX_MESSAGES)
    .map((m) => ({
      role: m.role,
      content: String(m.content).trim().slice(0, MAX_MESSAGE_CHARS)
    }));
}

/**
 * Build a server-owned system prompt from a bounded context object (never trust client system text).
 * @param {unknown} context
 */
function sanitizeAssistantContext(context) {
  const ctx = context && typeof context === 'object' ? context : {};
  const skillLevel =
    typeof ctx.skillLevel === 'string' && ALLOWED_SKILLS.has(ctx.skillLevel)
      ? ctx.skillLevel
      : null;
  const genres = Array.isArray(ctx.genres)
    ? ctx.genres
        .map((g) => String(g || ''))
        .filter((g) => ALLOWED_GENRES.has(g))
        .slice(0, 8)
    : [];
  const learningPrompt =
    typeof ctx.learningPrompt === 'string' ? ctx.learningPrompt.slice(0, 400) : '';
  const lessonTitle =
    typeof ctx.lessonTitle === 'string' ? ctx.lessonTitle.trim().slice(0, 120) : null;
  return {
    profile: { skillLevel, genres, learningPrompt },
    lessonTitle
  };
}

async function xaiChatCompletion(payload) {
  const upstream = `${XAI_BASE_URL}/chat/completions`;
  const upstreamRes = await fetch(upstream, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${XAI_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  const text = await upstreamRes.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  return { upstreamRes, data, text };
}

async function handleAssistantChat(req, res) {
  const headers = corsHeaders(req);
  if (!checkApiAccess(req, res)) return;

  if (!rateLimit(`chat:${clientIp(req)}`, CHAT_RATE_LIMIT)) {
    sendJson(res, 429, { error: 'Too many assistant requests. Try again shortly.', code: 'RATE_LIMIT' }, headers);
    return;
  }

  if (!XAI_API_KEY) {
    sendJson(res, 503, {
      error: 'Assistant unavailable — API key not configured.',
      code: 'NO_API_KEY'
    }, headers);
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON body.', code: 'BAD_JSON' }, headers);
    return;
  }

  const turns = sanitizeChatMessages(body.messages);
  if (!turns.length) {
    sendJson(res, 400, { error: 'messages array is required.', code: 'BAD_MESSAGES' }, headers);
    return;
  }

  const { profile, lessonTitle } = sanitizeAssistantContext(body.context);
  const system = {
    role: 'system',
    content: buildAssistantSystemPrompt(profile, { lessonTitle })
  };

  // Model is server-controlled — do not accept client model overrides (cost/abuse).
  const model = XAI_MODEL;

  let upstreamRes;
  let data;
  try {
    ({ upstreamRes, data } = await xaiChatCompletion({
      model,
      messages: [system, ...turns],
      temperature: 0.7,
      // grok-4.3: keep Q&A snappy; ignored/redirected safely on older aliases
      reasoning_effort: 'none'
    }));
  } catch (err) {
    console.error('[assistant/chat] upstream network', err?.message || err);
    sendJson(res, 502, {
      error: 'Could not reach the assistant service.',
      code: 'UPSTREAM_NETWORK'
    }, headers);
    return;
  }

  if (!upstreamRes.ok) {
    const msg =
      data?.error?.message ||
      data?.error ||
      `Assistant request failed (${upstreamRes.status}).`;
    console.error('[assistant/chat] upstream error', upstreamRes.status, msg);
    sendJson(res, upstreamRes.status === 401 ? 401 : 502, {
      error:
        upstreamRes.status === 401
          ? 'Assistant API key rejected.'
          : 'Assistant request failed.',
      code: upstreamRes.status === 401 ? 'UNAUTHORIZED' : 'UPSTREAM_ERROR'
    }, headers);
    return;
  }

  const reply = data?.choices?.[0]?.message?.content;
  if (!reply || typeof reply !== 'string') {
    sendJson(res, 502, {
      error: 'Assistant returned an empty reply.',
      code: 'EMPTY_REPLY'
    }, headers);
    return;
  }

  sendJson(res, 200, { reply }, headers);
}

async function handleExtractChords(req, res) {
  const headers = corsHeaders(req);
  if (!checkApiAccess(req, res)) return;

  if (!rateLimit(`extract:${clientIp(req)}`, EXTRACT_RATE_LIMIT)) {
    sendJson(res, 429, { error: 'Too many vision requests. Try again shortly.', code: 'RATE_LIMIT' }, headers);
    return;
  }

  if (!XAI_API_KEY) {
    sendJson(res, 503, {
      error: 'Chord vision unavailable — API key not configured.',
      code: 'NO_API_KEY'
    }, headers);
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON body.', code: 'BAD_JSON' }, headers);
    return;
  }

  const single = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
  const many = Array.isArray(body.imageDataUrls)
    ? body.imageDataUrls.map((u) => String(u || '').trim()).filter(Boolean)
    : [];
  const images = many.length ? many.slice(0, 3) : single ? [single] : [];
  if (
    !images.length ||
    images.some((url) => !/^data:image\/(png|jpe?g|webp);base64,/i.test(url))
  ) {
    sendJson(res, 400, {
      error: 'imageDataUrl or imageDataUrls (png/jpeg/webp data URLs) required.',
      code: 'BAD_IMAGE'
    }, headers);
    return;
  }
  // Keep payload bounded (~4MB base64 ≈ 3MB binary per image).
  if (images.some((url) => url.length > 5_500_000)) {
    sendJson(res, 413, { error: 'Image too large for chord vision.', code: 'IMAGE_TOO_LARGE' }, headers);
    return;
  }

  const model = XAI_MODEL;
  const prompt =
    images.length > 1
      ? `${CHORD_EXTRACT_PROMPT}\n\nYou are given ${images.length} images of the same sheet (full page and close-up crops). Merge all printed chord labels across them.`
      : CHORD_EXTRACT_PROMPT;

  let upstreamRes;
  let data;
  try {
    ({ upstreamRes, data } = await xaiChatCompletion({
      model,
      temperature: 0,
      reasoning_effort: 'none',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            ...images.map((url) => ({ type: 'image_url', image_url: { url } }))
          ]
        }
      ]
    }));
  } catch (err) {
    console.error('[extract-chords] upstream network', err?.message || err);
    sendJson(res, 502, {
      error: 'Could not reach the chord vision service.',
      code: 'UPSTREAM_NETWORK'
    }, headers);
    return;
  }

  if (!upstreamRes.ok) {
    const msg =
      data?.error?.message ||
      data?.error ||
      `Chord vision failed (${upstreamRes.status}).`;
    console.error('[extract-chords] upstream error', upstreamRes.status, msg);
    sendJson(res, upstreamRes.status === 401 ? 401 : 502, {
      error:
        upstreamRes.status === 401
          ? 'Chord vision API key rejected.'
          : 'Chord vision failed.',
      code: upstreamRes.status === 401 ? 'UNAUTHORIZED' : 'UPSTREAM_ERROR'
    }, headers);
    return;
  }

  const reply = data?.choices?.[0]?.message?.content;
  if (!reply || typeof reply !== 'string') {
    sendJson(res, 502, {
      error: 'Chord vision returned an empty reply.',
      code: 'EMPTY_REPLY'
    }, headers);
    return;
  }

  sendJson(res, 200, {
    chords: parseChordJsonArray(reply),
    raw: reply
  }, headers);
}

export async function handleRequest(req, res) {
  const method = req.method || 'GET';
  const path = (req.url || '/').split('?')[0];

  if (
    method === 'OPTIONS' &&
    (path === '/api/assistant/chat' || path === '/api/assistant/extract-chords')
  ) {
    if (req.headers.origin && !isAllowedOrigin(req.headers.origin, req)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Origin not allowed');
      return;
    }
    res.writeHead(204, corsHeaders(req));
    res.end();
    return;
  }

  if (method === 'POST' && path === '/api/assistant/chat') {
    if (req.headers.origin && !isAllowedOrigin(req.headers.origin, req)) {
      sendJson(res, 403, { error: 'Origin not allowed.', code: 'CORS' });
      return;
    }
    try {
      await handleAssistantChat(req, res);
    } catch (err) {
      console.error('[assistant/chat] unexpected', err?.message || err);
      sendJson(res, 500, {
        error: 'Unexpected assistant error.',
        code: 'SERVER_ERROR'
      }, corsHeaders(req));
    }
    return;
  }

  if (method === 'POST' && path === '/api/assistant/extract-chords') {
    if (req.headers.origin && !isAllowedOrigin(req.headers.origin, req)) {
      sendJson(res, 403, { error: 'Origin not allowed.', code: 'CORS' });
      return;
    }
    try {
      await handleExtractChords(req, res);
    } catch (err) {
      console.error('[extract-chords] unexpected', err?.message || err);
      sendJson(res, 500, {
        error: 'Unexpected chord vision error.',
        code: 'SERVER_ERROR'
      }, corsHeaders(req));
    }
    return;
  }

  if (method === 'GET' || method === 'HEAD') {
    serveStatic(req, res);
    return;
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method not allowed');
}

const server = http.createServer(handleRequest);

const entryArg = process.argv[1];
const isDirectRun = Boolean(entryArg && import.meta.url === pathToFileURL(entryArg).href);

if (isDirectRun) {
  server.listen(PORT, BIND_HOST, () => {
    const keyStatus = XAI_API_KEY ? 'configured' : 'missing (set XAI_API_KEY in .env)';
    const bindLabel = BIND_HOST === '0.0.0.0' ? 'all interfaces' : BIND_HOST;
    console.log(`Riffle listening on http://${BIND_HOST === '0.0.0.0' ? 'localhost' : BIND_HOST}:${PORT}/riffle_web_app.html (${bindLabel})`);
    console.log(`Assistant API key: ${keyStatus}; model: ${XAI_MODEL}`);
    if (RIFFLE_API_SECRET) console.log('API secret header required: X-Riffle-Secret');
  });
}
