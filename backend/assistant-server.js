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
  const upstream = `${XAI_BASE_URL}/chat/completions`;

  let upstreamRes;
  try {
    upstreamRes = await fetch(upstream, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${XAI_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7,
        // grok-4.3: keep Q&A snappy; ignored/redirected safely on older aliases
        reasoning_effort: 'none'
      })
    });
  } catch (err) {
    sendJson(res, 502, {
      error: 'Could not reach the assistant service.',
      code: 'UPSTREAM_NETWORK',
      detail: err?.message || String(err)
    });
    return;
  }

  const text = await upstreamRes.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    sendJson(res, 502, {
      error: 'Assistant returned an unreadable response.',
      code: 'UPSTREAM_PARSE'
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

const server = http.createServer(async (req, res) => {
  const method = req.method || 'GET';
  const path = (req.url || '/').split('?')[0];

  if (method === 'OPTIONS' && path === '/api/assistant/chat') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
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
