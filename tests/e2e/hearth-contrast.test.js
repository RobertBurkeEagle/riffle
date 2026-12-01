import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { generateRoadmap } from '../../src/domain/roadmap.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.json': 'application/json'
};

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/local/bin/google-chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].filter(Boolean);

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname.endsWith('/')) pathname += 'riffle_web_app.html';
      const filePath = normalize(join(root, pathname));
      if (!filePath.startsWith(normalize(root))) {
        res.writeHead(403);
        res.end();
        return;
      }
      const data = await readFile(filePath);
      res.writeHead(200, { 'content-type': TYPES[extname(filePath)] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function launchBrowser() {
  const args = ['--no-sandbox', '--disable-dev-shm-usage'];
  let fallback;
  try {
    return await chromium.launch({ headless: true, args });
  } catch (err) {
    fallback = err;
  }
  for (const executablePath of CHROME_CANDIDATES) {
    try {
      return await chromium.launch({ headless: true, args, executablePath });
    } catch {
      /* try the next browser */
    }
  }
  throw fallback;
}

function measureContrast(el) {
  function parse(c) {
    const m = String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    return { rgb: m.slice(1, 4).map(Number), a: m[4] == null ? 1 : Number(m[4]) };
  }
  function lin(n) {
    const s = n / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }
  function lum(rgb) {
    return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  }
  function opaqueBackground(nodeStart) {
    let node = nodeStart;
    while (node) {
      const parsed = parse(getComputedStyle(node).backgroundColor);
      if (parsed && parsed.a > 0.9) return parsed.rgb;
      node = node.parentElement;
    }
    return [228, 221, 210];
  }
  const cs = getComputedStyle(el);
  const fg = parse(cs.color).rgb;
  const bg = opaqueBackground(el);
  const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
  return {
    text: el.textContent.trim().slice(0, 60),
    color: cs.color,
    ratio: +((hi + 0.05) / (lo + 0.05)).toFixed(2)
  };
}

describe('hearth practice contrast', () => {
  let server;
  let browser;
  let base;

  before(async () => {
    server = await startServer();
    base = `http://127.0.0.1:${server.address().port}`;
    browser = await launchBrowser();
  });

  after(async () => {
    await browser?.close();
    await new Promise((resolve) => server?.close(resolve));
  });

  it('keeps chords, phase titles, and lesson beats readable, and restores the session', { timeout: 60000 }, async () => {
    const roadmap = generateRoadmap({ skillLevel: 'beginner', genres: ['acoustic-folk'] });
    const profile = {
      id: 'u_contrast',
      displayName: 'Contrast Player',
      email: 'contrast@example.com',
      passwordHash: 'unused',
      isGuest: false,
      skillLevel: 'beginner',
      genres: ['acoustic-folk'],
      skillCheckDone: true,
      preferences: { continuousAiAdaptation: false, cloudSync: false },
      practiceHistory: [],
      learningPrompt: '',
      roadmap,
      chordBank: [],
      library: [
        {
          id: 'lib_1',
          title: 'Campfire chart',
          type: 'text',
          textContent: 'G Em C D',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z'
        }
      ],
      dayCount: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z'
    };

    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const missing = [];
    page.on('response', (res) => {
      if (res.status() === 404) missing.push(new URL(res.url()).pathname);
    });
    await page.addInitScript((stored) => {
      localStorage.setItem('riffle.accounts.v1', JSON.stringify({ [stored.id]: stored }));
      localStorage.setItem('riffle.session.v1', stored.id);
    }, profile);

    await page.goto(`${base}/riffle_web_app.html`, { waitUntil: 'networkidle' });
    await page.locator('#sidebar-name').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#auth-gate').isVisible(), false);
    assert.equal((await page.locator('#sidebar-name').innerText()).trim(), 'Contrast Player');

    await page.locator('#nav-practice').click();
    const chord = await page.locator('#practice-stage .font-serif').first().evaluate(measureContrast);
    assert.ok(chord.ratio >= 4.5, `current chord contrast ${chord.ratio}:1 (${chord.text} ${chord.color})`);
    assert.notEqual(chord.color, 'rgb(255, 255, 255)');

    await page.locator('#nav-roadmap').click();
    const title = await page.locator('#roadmap-body h3').first().evaluate(measureContrast);
    assert.match(title.text, /Phase 1/);
    assert.ok(title.ratio >= 4.5, `phase title contrast ${title.ratio}:1 (${title.color})`);

    await page.locator('.roadmap-station').first().click();
    await page.locator('.lesson-beat-cell').first().waitFor();
    const beat = await page.locator('.lesson-beat-cell').first().evaluate(measureContrast);
    assert.ok(beat.ratio >= 4.5, `beat cell contrast ${beat.ratio}:1 (${beat.text} ${beat.color})`);

    await page.locator('#lesson-timer-btn').click();
    await page.locator('.lesson-beat-cell.text-app-accent').waitFor();
    const activeBeat = await page.locator('.lesson-beat-cell.text-app-accent').evaluate(measureContrast);
    assert.ok(activeBeat.ratio >= 4.5, `active beat contrast ${activeBeat.ratio}:1 (${activeBeat.text} ${activeBeat.color})`);
    await page.locator('#lesson-timer-btn').click();

    const step = await page.locator('#lesson-steps li').first().evaluate(measureContrast);
    assert.ok(step.ratio >= 4.5, `current step contrast ${step.ratio}:1 (${step.text})`);

    await page.locator('#nav-library').click();
    const rowHtml = await page.locator('#library-list').innerHTML();
    assert.match(rowHtml, /Campfire chart/);
    assert.equal(rowHtml.includes('#1A1A1A'), false);

    await page.reload({ waitUntil: 'networkidle' });
    assert.equal((await page.locator('#sidebar-name').innerText()).trim(), 'Contrast Player');
    assert.equal((await page.locator('#stat-skill').innerText()).trim(), 'Beginner');
    assert.equal(await page.locator('#auth-gate').isVisible(), false);

    const unexpected = missing.filter((path) => path !== '/favicon.ico');
    assert.deepEqual(unexpected, []);
    await page.close();
  });
});
