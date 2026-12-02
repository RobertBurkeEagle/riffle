/**
 * Light Playwright smoke (TEST-002) using the existing `playwright` dependency.
 * Run: npm run test:e2e
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 5179;
const BASE = `http://127.0.0.1:${PORT}`;

function startServer() {
  const server = spawn(process.execPath, ['backend/assistant-server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const ready = new Promise((resolveReady, reject) => {
    const timer = setTimeout(() => reject(new Error('server start timeout')), 15000);
    const onData = (buf) => {
      if (String(buf).includes('listening')) {
        clearTimeout(timer);
        server.stdout.off('data', onData);
        server.stderr.off('data', onData);
        resolveReady();
      }
    };
    server.stdout.on('data', onData);
    server.stderr.on('data', onData);
    server.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited early: ${code}`));
    });
  });
  return { server, ready };
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  const { server, ready } = startServer();
  let browser;
  try {
    await ready;
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    const res = await page.goto(`${BASE}/riffle_web_app.html`, {
      waitUntil: 'domcontentloaded'
    });
    assert(res && res.ok(), `expected 200 from app shell, got ${res?.status()}`);
    await page.waitForSelector('#auth-gate', { state: 'visible' });
    await page.waitForSelector('button:text("Continue as guest")', { state: 'visible' });

    const vendors = await page.evaluate(() => ({
      pdf: typeof window.pdfjsLib !== 'undefined',
      tess: typeof window.Tesseract !== 'undefined'
    }));
    assert(vendors.pdf, 'pdf.js vendor global missing');
    assert(vendors.tess, 'Tesseract vendor global missing');

    await page.click('button:text("Continue as guest")');
    await page.waitForSelector('#app-shell', { state: 'visible' });
    await page.waitForSelector('#nav-dashboard', { state: 'visible' });

    // data-action delegation (SPAG-002)
    await page.click('#nav-practice');
    await page.waitForSelector('#practice:not(.hidden)', { state: 'visible' });

    console.log('e2e smoke: ok');
  } finally {
    if (browser) await browser.close();
    if (server && !server.killed) server.kill();
  }
}

main().catch((err) => {
  console.error('e2e smoke failed:', err);
  process.exit(1);
});
