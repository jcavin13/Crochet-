// Screenshots of multi-piece patterns (spec/project.md) in the editor and the counter.
//
//   npm run build && node scripts/project-shots.mjs
//
// Writes docs/screenshots/project-editor-desktop.png, project-editor-phone.png,
// project-mismatch-desktop.png, project-counter-phone.png. Serves dist/ with `vite preview`;
// uses the globally installed Playwright Chromium.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = fileURLToPath(new URL('..', import.meta.url));
const OUT = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url));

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
  const proc = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: APP, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url)).ok) return { proc, url }; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  proc.kill();
  throw new Error('vite preview did not start');
}

/** New pattern from the "Motif blanket" template; returns the editor URL hash. */
async function newFromTemplate(page, url) {
  await page.goto(`${url}#/editor`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Pattern actions' }).click();
  await page.getByRole('menuitem', { name: /New pattern/ }).click();
  await page.getByRole('button', { name: /Motif blanket/ }).click();
  await page.waitForSelector('.ed-pieces', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  return page.url();
}

async function main() {
  if (!existsSync(`${APP}/dist/index.html`)) throw new Error('dist/ not found — run `npm run build` first');
  const { proc, url } = await startPreview(await freePort());
  const browser = await chromium.launch();
  const errors = [];
  try {
    // desktop: editor with the 2 × 2 join-as-you-go project and its Pieces panel
    const desk = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const page = await desk.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const edUrl = await newFromTemplate(page, url);
    const side = page.locator('.ed-side');
    await side.evaluate((el) => {
      const h = [...el.querySelectorAll('h2')].find((x) => x.textContent === 'Pieces');
      const sc = (n) => { while (n && n !== document.body) { if (n.scrollHeight > n.clientHeight + 4 && getComputedStyle(n).overflowY !== 'visible') return n; n = n.parentElement; } return null; };
      const box = sc(el);
      if (h && box) box.scrollTop += h.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}project-editor-desktop.png` });
    // a join mismatch: the fourth square's last round loses a group per side
    const ta = page.locator('textarea').first();
    const text = await ta.inputValue();
    const broken = text.replace('assembly: grid 2 x 2 of Square, joined as you go.', `piece Small:
shape: square
Rnd 1 (A): ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)
Rnd 2 (B): sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. Fasten off. (24 dc)

make Motif 1: Square.
make Motif 2: Square, joining side 4 to side 2 of Motif 1.
make Motif 3: Small, joining side 1 to side 3 of Motif 2.`).replace(/\nborder \(C\):[\s\S]*$/, '\n');
    await ta.fill(broken);
    await page.waitForTimeout(1500);
    await page.locator('.ed-diaggroup').first().scrollIntoViewIfNeeded().catch(() => {});
    await page.screenshot({ path: `${OUT}project-mismatch-desktop.png` });
    await ta.fill(text);
    await page.waitForTimeout(1200);

    // phone: the same project, Check tab with the Pieces panel
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const pp = await phone.newPage();
    pp.on('pageerror', (e) => errors.push(e.message));
    // reuse the record: IndexedDB is per context, so make it again from the template
    await newFromTemplate(pp, url);
    await pp.getByRole('tab', { name: /Check/ }).click().catch(() => {});
    await pp.waitForTimeout(600);
    await pp.evaluate(() => {
      const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Pieces');
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 120);
    });
    await pp.waitForTimeout(300);
    await pp.screenshot({ path: `${OUT}project-editor-phone.png` });

    // phone: the counter on a join stitch (Motif 2's last round)
    const id = decodeURIComponent(edUrl.split('/editor/')[1] ?? '');
    void id;
    const counterUrl = pp.url().replace('/editor/', '/counter/');
    await pp.goto(counterUrl, { waitUntil: 'networkidle' });
    await pp.waitForSelector('.ctr-tap', { timeout: 15000 });
    await pp.waitForTimeout(800);
    // tap through to the first join step
    for (let i = 0; i < 400; i++) {
      if (await pp.locator('.ctr-join').count()) break;
      await pp.locator('.ctr-tap').click({ position: { x: 30, y: 30 } });
      await pp.waitForTimeout(25);
    }
    await pp.waitForTimeout(500);
    await pp.screenshot({ path: `${OUT}project-counter-phone.png` });
    console.log('counter step:', await pp.locator('.ctr-now__text').textContent());
  } finally {
    await browser.close();
    proc.kill();
  }
  if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
  else console.log('wrote 4 screenshots to docs/screenshots/');
}

main().catch((e) => { console.error(e); process.exit(1); });
