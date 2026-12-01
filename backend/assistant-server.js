import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 5173;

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
  '.map': 'application/json'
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

const XAI_API_KEY = process.env.XAI_API_KEY || '';
const XAI_BASE_URL = (process.env.XAI_BASE_URL || 'https://api.x.ai/v1').replace(/\/$/, '');
const XAI_MODEL = process.env.XAI_MODEL || 'grok-4.3';

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload)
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

function safeStaticPath(urlPath) {
  const decoded = decodeURIComponent((urlPath || '/').split('?')[0]);
  let raw = decoded === '/' ? 'riffle_web_app.html' : decoded;
  // Common entry aliases → app shell
  if (raw === '/index.html' || raw === 'index.html' || raw === '/index' || raw === 'index') {
    raw = 'riffle_web_app.html';
  }
  if (raw.includes('\0')) return null;
  const normalized = normalize(raw).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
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

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
}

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
  if (!XAI_API_KEY) {
    sendJson(res, 503, {
      error: 'Assistant unavailable — API key not configured.',
      code: 'NO_API_KEY'
    });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON body.', code: 'BAD_JSON' });
    return;
  }

  const messages = Array.isArray(body.messages) ? body.messages : null;
  if (!messages?.length) {
    sendJson(res, 400, { error: 'messages array is required.', code: 'BAD_MESSAGES' });
    return;
  }

  const model = typeof body.model === 'string' && body.model ? body.model : XAI_MODEL;

  let upstreamRes;
  let data;
  try {
    ({ upstreamRes, data } = await xaiChatCompletion({
      model,
      messages,
      temperature: 0.7,
      // grok-4.3: keep Q&A snappy; ignored/redirected safely on older aliases
      reasoning_effort: 'none'
    }));
  } catch (err) {
    sendJson(res, 502, {
      error: 'Could not reach the assistant service.',
      code: 'UPSTREAM_NETWORK',
      detail: err?.message || String(err)
    });
    return;
  }

  if (!upstreamRes.ok) {
    const msg =
      data?.error?.message ||
      data?.error ||
      `Assistant request failed (${upstreamRes.status}).`;
    sendJson(res, upstreamRes.status === 401 ? 401 : 502, {
      error: typeof msg === 'string' ? msg : 'Assistant request failed.',
      code: upstreamRes.status === 401 ? 'UNAUTHORIZED' : 'UPSTREAM_ERROR'
    });
    return;
  }

  const reply = data?.choices?.[0]?.message?.content;
  if (!reply || typeof reply !== 'string') {
    sendJson(res, 502, {
      error: 'Assistant returned an empty reply.',
      code: 'EMPTY_REPLY'
    });
    return;
  }

  sendJson(res, 200, { reply });
}

async function handleExtractChords(req, res) {
  if (!XAI_API_KEY) {
    sendJson(res, 503, {
      error: 'Chord vision unavailable — API key not configured.',
      code: 'NO_API_KEY'
    });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON body.', code: 'BAD_JSON' });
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
    });
    return;
  }
  // Keep payload bounded (~4MB base64 ≈ 3MB binary per image).
  if (images.some((url) => url.length > 5_500_000)) {
    sendJson(res, 413, { error: 'Image too large for chord vision.', code: 'IMAGE_TOO_LARGE' });
    return;
  }

  const model = typeof body.model === 'string' && body.model ? body.model : XAI_MODEL;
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
    sendJson(res, 502, {
      error: 'Could not reach the chord vision service.',
      code: 'UPSTREAM_NETWORK',
      detail: err?.message || String(err)
    });
    return;
  }

  if (!upstreamRes.ok) {
    const msg =
      data?.error?.message ||
      data?.error ||
      `Chord vision failed (${upstreamRes.status}).`;
    sendJson(res, upstreamRes.status === 401 ? 401 : 502, {
      error: typeof msg === 'string' ? msg : 'Chord vision failed.',
      code: upstreamRes.status === 401 ? 'UNAUTHORIZED' : 'UPSTREAM_ERROR'
    });
    return;
  }

  const reply = data?.choices?.[0]?.message?.content;
  if (!reply || typeof reply !== 'string') {
    sendJson(res, 502, {
      error: 'Chord vision returned an empty reply.',
      code: 'EMPTY_REPLY'
    });
    return;
  }

  sendJson(res, 200, {
    chords: parseChordJsonArray(reply),
    raw: reply
  });
}

const server = http.createServer(async (req, res) => {
  const method = req.method || 'GET';
  const path = (req.url || '/').split('?')[0];

  if (
    method === 'OPTIONS' &&
    (path === '/api/assistant/chat' || path === '/api/assistant/extract-chords')
  ) {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  if (method === 'POST' && path === '/api/assistant/chat') {
    try {
      await handleAssistantChat(req, res);
    } catch (err) {
      sendJson(res, 500, {
        error: 'Unexpected assistant error.',
        code: 'SERVER_ERROR',
        detail: err?.message || String(err)
      });
    }
    return;
  }

  if (method === 'POST' && path === '/api/assistant/extract-chords') {
    try {
      await handleExtractChords(req, res);
    } catch (err) {
      sendJson(res, 500, {
        error: 'Unexpected chord vision error.',
        code: 'SERVER_ERROR',
        detail: err?.message || String(err)
      });
    }
    return;
  }

  if (method === 'GET' || method === 'HEAD') {
    serveStatic(req, res);
    return;
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method not allowed');
});

server.listen(PORT, () => {
  const keyStatus = XAI_API_KEY ? 'configured' : 'missing (set XAI_API_KEY in .env)';
  console.log(`Riffle listening on http://localhost:${PORT}/riffle_web_app.html`);
  console.log(`Assistant API key: ${keyStatus}; model: ${XAI_MODEL}`);
});
