// Screenshots of the assembled chart of multi-piece patterns (spec/project.md 5, core/chart assembly.ts).
//
//   npm run build && node scripts/chart-project-shots.mjs
//
// Writes docs/screenshots/chart-project-*.png and counter-project-phone.png. The project fixtures
// (spec/fixtures/extra/projects) are not built in: each is typed into a copy of a built-in project
// in the editor (which saves it to My patterns), then opened on the chart page. Serves dist/ with
// `vite preview`; uses the globally installed Playwright Chromium.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = fileURLToPath(new URL('..', import.meta.url));
const OUT = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url));
const FIX = fileURLToPath(new URL('../../spec/fixtures/extra/projects/', import.meta.url));
const fixture = (n) => readFileSync(`${FIX}${n}.cro`, 'utf8');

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

/** A 3 × 4 grid of granny squares in three colourways, joined as you go (make lines written out). */
function grid3x4() {
  const head = fixture('project_granny_2x2_jayg').replace(/assembly:.*$/m, '').replace(/^title:.*$/m, 'title: Granny squares 3 x 4 in three colourways');
  const C = 3, R = 4;
  const order = [];
  for (let r = 0; r < R; r++) for (let k = 0; k < C; k++) order.push([r % 2 ? C - 1 - k : k, r]);
  const name = new Map(order.map(([c, r], i) => [`${c},${r}`, `Motif ${i + 1}`]));
  const made = new Set();
  const ways = ['', ', colours A=B B=A', ', colours B=C'];
  const lines = order.map(([c, r]) => {
    const j = [];
    for (const [dc, dr, mine, theirs] of [[-1, 0, 4, 2], [1, 0, 2, 4], [0, -1, 1, 3]]) {
      const k = `${c + dc},${r + dr}`;
      if (made.has(k)) j.push(`side ${mine} to side ${theirs} of ${name.get(k)}`);
    }
    made.add(`${c},${r}`);
    const way = ways[(c + r) % 3];
    return `make ${name.get(`${c},${r}`)}: Square${way}${j.length ? `, joining ${j.sort().join(' and ')}` : ''}.`;
  });
  return `${head.trim()}\n\n${lines.join('\n')}\n`;
}

async function typeProject(page, url, text) {
  await page.goto(`${url}#/editor/corpus%3Agranny-blanket-3x3-jayg`, { waitUntil: 'networkidle' });
  const ta = page.locator('textarea').first();
  await ta.waitFor({ timeout: 15000 });
  await ta.fill(text);
  await page.waitForTimeout(1500);
  return decodeURIComponent(page.url().split('/editor/')[1] ?? '');
}

async function openChart(page, url, id, query = '') {
  await page.goto(`${url}#/chart/${encodeURIComponent(id)}${query}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.pc-view .ch-svg', { timeout: 15000 });
  await page.waitForTimeout(700);
  // (toasts from making the copies would cover the chart)
  await page.addStyleTag({ content: '[class*="toast"]{display:none!important}' });
}

async function main() {
  if (!existsSync(`${APP}/dist/index.html`)) throw new Error('dist/ not found — run `npm run build` first');
  const { proc, url } = await startPreview(await freePort());
  const browser = await chromium.launch();
  const errors = [];
  const shots = [];
  const shot = async (page, name, el) => {
    const path = `${OUT}${name}.png`;
    if (el) {
      // the stage at the top of the screen (the phone's bottom bar is fixed: a page shot, not an element shot)
      await page.locator(el).first().evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 64));
      await page.waitForTimeout(300);
    }
    await page.screenshot({ path });
    shots.push(name);
  };
  try {
    const desk = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const d = await desk.newPage();
    d.on('pageerror', (e) => errors.push(e.message));
    const ids = {};
    for (const n of ['project_granny_2x2_jayg', 'project_granny_2x2_sc_seam', 'project_hex_3_jayg', 'project_hex_halves', 'project_granny_2x2_border']) ids[n] = await typeProject(d, url, fixture(n));
    ids.grid = await typeProject(d, url, grid3x4());
    ids.g33 = await typeProject(d, url, fixture('project_granny_2x2_jayg').replace('grid 2 x 2', 'grid 3 x 3').replace(/^title:.*$/m, 'title: Granny squares 3 x 3'));

    // render time of a 12- and an 80-motif grid (whole view: outlines; zoomed in: symbols)
    for (const [c, r] of [[4, 3], [10, 8]]) {
      const gid = await typeProject(d, url, fixture('project_granny_2x2_jayg').replace('grid 2 x 2', `grid ${c} x ${r}`).replace(/^title:.*$/m, `title: Grid ${c} x ${r}`));
      const t0 = Date.now();
      await d.goto(`${url}#/chart/${encodeURIComponent(gid)}`, { waitUntil: 'domcontentloaded' });
      await d.waitForSelector('.pc-view .pc-names', { timeout: 30000 });
      const t1 = Date.now();
      const b = await d.locator('.pc-view .ch-svg').boundingBox();
      await d.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      const t2 = Date.now();
      for (let i = 0; i < 6; i++) await d.mouse.wheel(0, -200);
      await d.waitForSelector('.pc-view .ch-sym', { timeout: 30000 });
      await d.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
      console.log(`${c * r} motifs: chart page to whole view ${t1 - t0} ms (layout + outlines), zoom in to symbols ${Date.now() - t2} ms`);
    }

    await openChart(d, url, ids.project_granny_2x2_jayg);
    await shot(d, 'chart-project-desktop');
    await openChart(d, url, ids.project_granny_2x2_sc_seam);
    await shot(d, 'chart-project-seam-desktop');
    await openChart(d, url, ids.project_hex_3_jayg);
    await shot(d, 'chart-project-hex-desktop');
    await openChart(d, url, ids.project_hex_halves);
    await shot(d, 'chart-project-halves-desktop');
    await openChart(d, url, ids.project_granny_2x2_border);
    await shot(d, 'chart-project-border-desktop');
    // 3 × 4 grid: low zoom (outlines), then zoomed in (symbols)
    await openChart(d, url, ids.grid);
    await shot(d, 'chart-project-grid-desktop');
    const box = await d.locator('.pc-view .ch-svg').boundingBox();
    await d.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.4);
    for (let i = 0; i < 2; i++) { await d.mouse.wheel(0, -280); await d.waitForTimeout(80); }
    await d.waitForTimeout(600);
    await shot(d, 'chart-project-grid-zoom-desktop');
    // symmetry overlay on a 3 × 3 grid
    await openChart(d, url, ids.g33);
    await d.locator('label.ui-toggle', { hasText: /^Symmetry$/ }).click();
    await d.waitForTimeout(600);
    await shot(d, 'chart-project-symmetry-desktop');

    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const p = await phone.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const pid = await typeProject(p, url, fixture('project_granny_2x2_jayg'));
    await openChart(p, url, pid);
    await shot(p, 'chart-project-phone');
    // join detail: the four-corner meeting (the first spot)
    await p.locator('.pc-viewbar select[aria-label="Join detail"]').selectOption('0');
    await p.waitForTimeout(600);
    await shot(p, 'chart-project-join-phone', '.ch-stage');
    // one piece: Motif 4 with its joins, the neighbours ghosted
    await openChart(p, url, pid, '?piece=3');
    await shot(p, 'chart-project-piece-phone', '.ch-stage');
    // counter on a join stitch (Motif 2's last round), the assembly mini map
    await p.goto(`${url}#/counter/${encodeURIComponent(pid)}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.ctr-tap', { timeout: 15000 });
    await p.waitForTimeout(800);
    for (let i = 0; i < 400; i++) {
      if (await p.locator('.ctr-join').count()) break;
      await p.locator('.ctr-tap').click({ position: { x: 30, y: 30 } });
      await p.waitForTimeout(20);
    }
    const open = p.getByRole('button', { name: 'Show chart' });
    if (await open.count()) await open.click();
    await p.waitForTimeout(800);
    await p.locator('.pc-view').first().scrollIntoViewIfNeeded().catch(() => {});
    await shot(p, 'counter-project-phone');
  } finally {
    await browser.close();
    proc.kill();
  }
  if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
  console.log(`wrote ${shots.length} screenshots: ${shots.join(', ')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
