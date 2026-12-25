// Pictures of the lace ball designs for the cards of the designer (src/features/balls/pictures/<id>.webp), taken from the page's own
// view. Needs a build and Playwright with a browser. From app/: npm run build && node scripts/ball-cards.mjs [id …]
// It also records what each picture shows (pictures/shown.json), so that a test notices a design that has changed since.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), OUT = `${APP}/src/features/balls/pictures`, port = Number(process.env.PORT ?? 4536), url = `http://127.0.0.1:${port}/`;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const only = process.argv.slice(2), srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: APP, stdio: 'ignore' });
const SIZE = 240, seen = existsSync(`${OUT}/shown.json`) ? JSON.parse(readFileSync(`${OUT}/shown.json`, 'utf8')) : {};
let br;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  br = await chromium.launch(); mkdirSync(OUT, { recursive: true });
  const page = await (await br.newContext({ viewport: { width: 1500, height: 1100 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
  await page.goto(`${url}#/balls`); await page.waitForSelector('.ds-card');
  await page.addStyleTag({ content: '.lb-stage .sim-note, .lb-stage .lb-reset, .ds-corner, .ds-tools { display: none !important; }' });
  for (const id of await page.locator('.ds-card').evaluateAll((els) => els.map((e) => e.dataset.id))) {
    if (only.length && !only.includes(id)) continue;
    await page.locator(`.ds-card[data-id="${id}"]`).click();
    await page.waitForFunction((x) => { const s = document.querySelector('.lb-stage'); return s?.dataset.state === 'ready' && document.querySelector(`.ds-card[data-id="${x}"]`)?.getAttribute('aria-pressed') === 'true'; }, id, { timeout: 120000 });
    await page.waitForTimeout(2500);
    // the ball fills the card: a square round the middle of the picture
    const canvas = page.locator('.lb-3d__layer:not([data-hidden]) canvas').first(), png = (await canvas.screenshot()).toString('base64');
    const webp = await page.evaluate(async ([data, size]) => {
      const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
      const q = Math.min(img.width, img.height) * 0.95, c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, (img.width - q) / 2, (img.height - q) / 2, q, q, 0, 0, size, size);
      return c.toDataURL('image/webp', 0.8).split(',')[1];
    }, [png, SIZE]);
    writeFileSync(`${OUT}/${id}.webp`, Buffer.from(webp, 'base64'));
    seen[id] = await page.locator('.lb-stage').getAttribute('data-ball');
    console.log(id, Math.round((webp.length * 3) / 4 / 1024), 'KB', seen[id]);
  }
  writeFileSync(`${OUT}/shown.json`, `${JSON.stringify(Object.fromEntries(Object.entries(seen).sort()), null, 2)}\n`);
} finally { await br?.close(); srv.kill(); }
