// Pictures of what the designers make, for the cards on Home and the Design page (src/features/gallery/pictures/<name>.webp), taken from
// the app's own views: lace pinned out in 3D, the hat and the blanket from their designers, the pixel pictures from the yarn view.
// Needs a build and Playwright with a browser. From app/: npm run build && node scripts/design-cards.mjs [name …]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), DATA = resolve(APP, '../data'), OUT = `${APP}/src/features/gallery/pictures`;
const port = Number(process.env.PORT ?? 4541), url = `http://127.0.0.1:${port}/`, SIZE = 360, WHITE = 'Natural #f4efe2';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');

/** A piece in 3D: the file, the yarn where it names none, the view, the ground, and the part of the picture that is kept. */
const IN_3D = {
  doily: { file: 'corpus/wheel-mesh-centrepiece-8.cro', yarn: WHITE, ground: '#8fa3ae' },
  snowflake: { file: 'presets/snowflake/branched.cro', yarn: WHITE, ground: '#6f8fae' },
  mandala: { file: 'presets/mandala/sunburst.cro', ground: '#f4ecdd' },
  edging: { file: 'presets/edging/fan-arches.cro', yarn: WHITE, ground: '#b58a86', zoom: 1.9 },
  granny: { file: 'presets/motif/classic-granny.cro', ground: '#f4ecdd', zoom: 1.2 },
  vintage: { file: 'corpus/vintage-mee-doily-fan-wheel-8.cro', yarn: WHITE, ground: '#8d9a80' },
  shape: { file: 'presets/amigurumi/pear.cro', yarn: 'Pear #a9ad4e', view: 'Stuffed', ground: '#f4ecdd', wait: 20000 },
};
/** A drawing on a designer's own page. */
const DRAWN = {
  hat: { at: 'hats?style=bucket', el: '.ht-stage svg', ground: '#f4ecdd', pad: 0.08 },
  'hat-baby': { at: 'hats?style=baby', el: '.ht-stage svg', ground: '#dfe6e2', pad: 0.14 },
  blanket: { at: 'blanket?demo=granny-stripe-baby', el: '.bk-hero__svg', ground: '#f4ecdd', pad: 0.03, wait: 6000 },
  squares: { at: 'blanket?demo=motifs', el: '.bk-hero__svg', ground: '#f4ecdd', pad: 0.03, wait: 6000 },
  drawing: { at: 'anything?shape=star', el: '.cx-stage canvas', ground: '#e4d9c6', pad: 0, wait: 9000 },
  'pixel-flat': { at: 'pixel', start: ['Flat', 'Mountain and Sun Tapestry Panel'], el: 'canvas', ground: '#f8f5ea', pad: 0.04, wait: 3500 },
  'pixel-round': { at: 'pixel?shape=round', start: ['Round', 'Back-Loop Round Pinwheel Mat'], el: 'canvas', ground: '#f8f5ea', pad: 0.04, wait: 3500 },
};

const only = process.argv.slice(2), srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { cwd: APP, stdio: 'ignore' });
let br;
/** The middle of a picture as a square on its ground. */
const square = (page, png, { ground, zoom = 1, pad = 0, whole }) => page.evaluate(async ([data, size, bg, z, p, all]) => {
  const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = bg; g.fillRect(0, 0, size, size);
  if (all) { const k = (size * (1 - 2 * p)) / Math.max(img.width, img.height), w = img.width * k, h = img.height * k; g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h); }
  else { const q = Math.min(img.width, img.height) / z; g.drawImage(img, (img.width - q) / 2, (img.height - q) / 2, q, q, 0, 0, size, size); }
  return c.toDataURL('image/webp', 0.8).split(',')[1];
}, [png, SIZE, ground, zoom, pad, !!whole]);

try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  br = await chromium.launch(); mkdirSync(OUT, { recursive: true });
  const fresh = async () => (await br.newContext({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 2, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
  const keep = (name, webp) => { writeFileSync(`${OUT}/${name}.webp`, Buffer.from(webp, 'base64')); console.log(name, Math.round((webp.length * 3) / 4 / 1024), 'KB'); };
  for (const [name, it] of Object.entries(IN_3D)) {
    if (only.length && !only.includes(name)) continue;
    let text = readFileSync(`${DATA}/${it.file}`, 'utf8');
    if (it.yarn) text = text.replace(/^(title:.*)$/m, `$1\ncolors: A ${it.yarn}`).replace(/^((?:Rnd|Row) 1)(\s*\([^)]*\))?:/m, '$1 (A):');
    const page = await fresh();
    await page.goto(`${url}#/shared?p=u${Buffer.from(text).toString('base64url')}`); await page.getByRole('button', { name: 'Save to my patterns' }).click(); await page.waitForTimeout(900);
    await page.goto(`${url}#/library`); const href = await page.locator('a[href*="/editor/p-"]').first().getAttribute('href');
    await page.goto(url + href.replace('/editor/', '/sim/').replace(/^#?/, '#')); await page.waitForTimeout(1200);
    await page.getByRole('radio', { name: it.view ?? 'Blocked', exact: true }).click(); if (!it.view) await page.getByText('Show the pins').click();
    // (the ground is behind the canvas, which is clear)
    await page.addStyleTag({ content: `.sim-stage { background: ${it.ground} !important; } .sim-stage > :not(:has(canvas)):not(canvas) { visibility: hidden; }` });
    await page.waitForFunction(() => !document.querySelector('.sim-busy'), null, { timeout: 120000 }); await page.waitForTimeout(it.wait ?? 3000);
    keep(name, await square(page, (await page.locator('.sim-stage canvas').first().screenshot({ timeout: 90000 })).toString('base64'), it)); await page.context().close();
  }
  for (const [name, it] of Object.entries(DRAWN)) {
    if (only.length && !only.includes(name)) continue;
    const page = await fresh(); await page.goto(`${url}#/${it.at}`); await page.waitForTimeout(2500);
    if (it.start) { await page.getByRole('button', { name: 'Start from a design' }).click(); await page.locator('.px-starts').getByRole('radio', { name: it.start[0], exact: true }).click(); await page.locator('.px-start', { hasText: it.start[1] }).click(); await page.waitForTimeout(800); }
    // (the piece alone, without the outline over it)
    if (it.at.startsWith('anything')) await page.getByText('Lay my drawing over it').click();
    // (the card the drawing stands on takes the colour of the ground)
    await page.addStyleTag({ content: `.cx-made__head, .cx-stage button, .ds-tools, .ds-corner { visibility: hidden; } .cx-stage, .ht-stage, .bk-hero, .px-canvas-card, .px-yarnview__stage { background: ${it.ground} !important; box-shadow: none !important; }` });
    await page.waitForTimeout(it.wait ?? 1200);
    const el = it.at.startsWith('pixel') ? page.locator('.yp-canvas, [class*="yarn"] canvas').last() : page.locator(it.el).first();
    keep(name, await square(page, (await el.screenshot({ omitBackground: true })).toString('base64'), { ...it, whole: true })); await page.context().close();
  }
} finally { await br?.close(); srv.kill(); }
