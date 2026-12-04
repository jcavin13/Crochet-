// Zoom timing of the assembled chart on a big blanket (80 granny squares, 8 × 10, joined as you go):
// how long one zoom step takes to render once the symbols are drawn (core/chart assembly, features/
// chart ProjectChart culls pieces outside the viewport).
//
//   npm run build && node scripts/chart-zoom-perf.mjs [--throttle 6]
//
// --throttle N slows the CPU N× (Chrome DevTools emulation), roughly a mid-range phone at 4–6.
// Serves dist/ with `vite preview`; uses the globally installed Playwright Chromium.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = fileURLToPath(new URL('..', import.meta.url));
const FIX = fileURLToPath(new URL('../../spec/fixtures/extra/projects/', import.meta.url));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}
async function startPreview(port) {
  const vite = `${APP}/node_modules/vite/bin/vite.js`;
  const proc = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { cwd: APP, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url)).ok) return { proc, url }; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  proc.kill();
  throw new Error('vite preview did not start');
}

const text = readFileSync(`${FIX}project_granny_2x2_jayg.cro`, 'utf8').replace(/assembly:.*$/m, 'assembly: grid 8 x 10 of Square, joined as you go.').replace(/^title:.*$/m, 'title: Granny blanket 8 x 10');
const port = await freePort();
const { proc, url } = await startPreview(port);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(`${url}#/editor/corpus%3Agranny-blanket-3x3-jayg`, { waitUntil: 'networkidle' });
  const ta = page.locator('textarea').first();
  await ta.waitFor({ timeout: 15000 });
  await ta.fill(text);
  await page.waitForTimeout(2500);
  const id = decodeURIComponent(page.url().split('/editor/')[1] ?? '');
  await page.goto(`${url}#/chart/${encodeURIComponent(id)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.pc-view .ch-svg', { timeout: 60000 });
  await page.waitForTimeout(1500);
  const ti = process.argv.indexOf('--throttle');
  if (ti > 0) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.argv[ti + 1] ?? 6) });
    console.log(`CPU throttled ${process.argv[ti + 1] ?? 6}×`);
  }
  // the zoom from the whole view to the symbols (6 wheel steps), as chart-project-shots.mjs times it
  const b = await page.locator('.pc-view .ch-svg').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  const t2 = Date.now();
  const per = [];
  for (let i = 0; i < 6; i++) {
    const t = Date.now();
    await page.mouse.wheel(0, -200);
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
    per.push(Date.now() - t);
  }
  await page.waitForSelector('.pc-view .ch-sym', { timeout: 60000 });
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
  console.log(`zoom in to symbols (6 wheel steps): ${Date.now() - t2} ms (per step ${per.join(', ')} ms); symbol paths drawn: ${await page.evaluate(() => document.querySelectorAll('.pc-view .ch-sym path').length)}`);
  await page.dblclick('.pc-view .ch-svg');
  await page.waitForTimeout(800);
  await page.focus('.pc-view');
  const times = [];
  for (let i = 0; i < 14; i++) {
    const t = await page.evaluate(() => new Promise((resolve) => {
      const el = document.querySelector('.pc-view');
      const t0 = performance.now();
      el.dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }));
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - t0)));
    }));
    const lod = await page.evaluate(() => document.querySelector('.pc-view')?.classList.contains('is-lod'));
    const paths = await page.evaluate(() => document.querySelectorAll('.pc-view .ch-sym path').length);
    times.push({ step: i + 1, ms: Math.round(t), lod, symbolPaths: paths });
  }
  for (const t of times) console.log(`zoom step ${String(t.step).padStart(2)}: ${String(t.ms).padStart(5)} ms${t.lod ? ' (outlines)' : ''}  symbol paths ${t.symbolPaths}`);
  const sym = times.filter((t) => !t.lod);
  if (sym.length) console.log(`with symbols: max ${Math.max(...sym.map((t) => t.ms))} ms, mean ${Math.round(sym.reduce((a, t) => a + t.ms, 0) / sym.length)} ms`);
} finally {
  await browser.close();
  proc.kill();
}
