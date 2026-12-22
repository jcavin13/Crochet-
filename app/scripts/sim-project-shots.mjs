// Screenshots of multi-piece patterns in the 3D view (core/sim projects, SPEC_NOTES N11–N16).
//
//   npm run build && node scripts/sim-project-shots.mjs [names…]
//
// Each shot makes a new pattern from the editor's "Motif blanket" template, replaces its text with a
// project (spec/fixtures/extra/projects/*.cro or an inline pair), opens it in the 3D view and waits
// for the solve. Writes docs/screenshots/sim-project-*.png. Serves dist/ with `vite preview`; uses
// the globally installed Playwright Chromium.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = fileURLToPath(new URL('..', import.meta.url));
const OUT = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url));
const PROJ = fileURLToPath(new URL('../../spec/fixtures/extra/projects/', import.meta.url));
const cro = (n) => readFileSync(`${PROJ}${n}.cro`, 'utf8');

const sq = (name, st, ch) => `
piece ${name}:
shape: square
Rnd 1 (A): ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)
Rnd 2 (B): sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. (24 dc, 4 ch-2 sps, 4 ch-1 sps)
Rnd 3 (A): sl st in next 2 sts, sl st in next ch-2 sp, ch ${ch} (counts as ${st}), (2 ${st}, ch 2, 3 ${st}) in same sp, ch 1, 3 ${st} in next ch-1 sp, ch 1, *(3 ${st}, ch 2, 3 ${st}) in next ch-2 sp, ch 1, 3 ${st} in next ch-1 sp, ch 1* x3, join. Fasten off.
`;
const PUCKER = `title: Mismatched pair (tr edge)\nterms: US\nparams: worsted-4_5.0mm\ncolors: A Cream #f2ead8; B Sage #a3b18a\njoin: as you go\n`
  + sq('Small', 'dc', 3) + sq('Big', 'tr', 4) + '\nmake Motif 1: Small.\nmake Motif 2: Big, joining side 4 to side 2 of Motif 1, easing.\n';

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

/** A new pattern with this text; returns its 3D-view URL. */
async function makePattern(page, url, text) {
  await page.goto(`${url}#/editor`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Pattern actions' }).click();
  await page.getByRole('menuitem', { name: /New pattern/ }).click();
  await page.getByRole('button', { name: /Motif blanket/ }).click();
  await page.waitForTimeout(800);
  const ta = page.locator('textarea').first();
  await ta.fill(text);
  await page.waitForTimeout(2000);
  return page.url().replace('/editor/', '/sim/');
}

async function solved(page, timeout = 120000) {
  await page.waitForSelector('.sim-stage[data-state="ready"]', { timeout });
  await page.waitForTimeout(900);
}

/** Drag on the canvas to tilt the view (orbit). */
async function tilt(page, dy = 90, dx = 40) {
  const c = page.locator('canvas.sim-canvas, .sim-canvas canvas, .sim-stage canvas').first();
  const b = await c.boundingBox();
  if (!b) return;
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
}

async function pickColour(page, value) {
  await page.getByRole('radio', { name: 'Stitch map' }).click(); await page.getByLabel('Colour').selectOption(value);
  await page.waitForTimeout(400);
}

const SHOTS = [
  { name: 'sim-project-desktop', text: () => cro('project_granny_2x2_jayg') },
  { name: 'sim-project-tilted-desktop', text: () => cro('project_granny_2x2_jayg'), prepare: (p) => tilt(p) },
  { name: 'sim-project-phone', text: () => cro('project_granny_2x2_jayg'), phone: true },
  { name: 'sim-project-seam-desktop', text: () => cro('project_granny_2x2_sc_seam'), prepare: (p) => tilt(p, 110, 60) },
  { name: 'sim-project-hex-desktop', text: () => cro('project_hex_3_jayg'), prepare: (p) => pickColour(p, 'piece') },
  { name: 'sim-project-halves-desktop', text: () => cro('project_hex_halves'), prepare: (p) => pickColour(p, 'piece') },
  { name: 'sim-project-border-desktop', text: () => cro('project_granny_2x2_border') },
  {
    name: 'sim-project-pucker-desktop', text: () => PUCKER,
    prepare: async (p) => { await p.locator('.sim-join').first().click(); await p.waitForTimeout(600); await tilt(p, 70, 30); },
  },
  {
    name: 'sim-project-assemble-desktop', text: () => cro('project_granny_2x2_border'),
    prepare: async (p) => {
      const s = p.getByRole('slider', { name: /Assemble up to/ });
      await s.focus();
      for (let k = 0; k < 2; k++) await p.keyboard.press('ArrowLeft');
      await solved(p);
    },
  },
];

async function main() {
  if (!existsSync(`${APP}/dist/index.html`)) throw new Error('dist/ not found — run `npm run build` first');
  const only = process.argv.slice(2);
  const { proc, url } = await startPreview(await freePort());
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const s of SHOTS) {
      if (only.length && !only.some((w) => s.name.includes(w))) continue;
      const ctx = await browser.newContext(s.phone
        ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' }
        : { viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`${s.name}: ${e.message}`));
      const simUrl = await makePattern(page, url, s.text());
      await page.goto(simUrl, { waitUntil: 'networkidle' });
      await solved(page);
      if (s.prepare) await s.prepare(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${OUT}${s.name}.png`, fullPage: !!s.phone });
      console.log('wrote', s.name);
      await ctx.close();
    }
  } finally {
    await browser.close();
    proc.kill();
  }
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
}

main().catch((e) => { console.error(e); process.exit(1); });
