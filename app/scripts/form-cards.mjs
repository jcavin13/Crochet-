// Pictures of the lace shapes on a form for the cards of the designer (src/features/ornaments/pictures/<id>.webp), taken from the page's own
// view, as scripts/ball-cards.mjs does for the balls. Needs a build and Playwright with a browser. From app/: npm run build && node
// scripts/form-cards.mjs [id …]. It also records what each picture shows (pictures/shown.json), so that a test notices a design that has changed.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), OUT = `${APP}/src/features/ornaments/pictures`, port = Number(process.env.PORT ?? 4537), url = `http://127.0.0.1:${port}/`;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const only = process.argv.slice(2), srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: APP, stdio: 'ignore' });
const SIZE = 240, seen = existsSync(`${OUT}/shown.json`) ? JSON.parse(readFileSync(`${OUT}/shown.json`, 'utf8')) : {};
let br;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  br = await chromium.launch(); mkdirSync(OUT, { recursive: true });
  const page = await (await br.newContext({ viewport: { width: 1500, height: 1100 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
  for (const shape of ['tree', 'bell', 'egg', 'icicle', 'angel', 'lantern']) {
    await page.goto(`${url}#/ornaments/${shape}`); await page.waitForSelector(`.ds-kind[aria-current="page"][href$="/${shape}"]`); await page.waitForSelector(".ds-card");
    await page.addStyleTag({ content: '.lb-stage .sim-note, .lb-stage .lb-reset, .ds-corner, .ds-tools { display: none !important; }' });
    for (const id of await page.locator('.ds-card').evaluateAll((els) => els.map((e) => e.dataset.id))) {
      if (only.length && !only.includes(id)) continue;
      await page.locator(`.ds-card[data-id="${id}"]`).click();
      await page.waitForFunction((x) => { const s = document.querySelector('.lb-stage'); return s?.dataset.state === 'ready' && document.querySelector(`.ds-card[data-id="${x}"]`)?.getAttribute('aria-pressed') === 'true'; }, id, { timeout: 180000 });
      await page.waitForTimeout(2500);
      // the ornament fills the card: a square round what is drawn, not round its shadow
      const canvas = page.locator('.lb-3d__layer:not([data-hidden]) canvas').first(), png = (await canvas.screenshot()).toString('base64');
      const webp = await page.evaluate(async ([data, size]) => {
        const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
        const W = img.width, H = img.height, t = document.createElement('canvas'); t.width = W; t.height = H; const u = t.getContext('2d'); u.drawImage(img, 0, 0);
        const p = u.getImageData(0, 0, W, H).data, at = (x, y) => 4 * (y * W + x), far = (i, j) => Math.abs(p[i] - p[j]) + Math.abs(p[i + 1] - p[j + 1]) + Math.abs(p[i + 2] - p[j + 2]);
        const xs = [], ys = []; for (let y = 2; y < H - 2; y += 2) for (let x = 2; x < W - 4; x += 2) if (far(at(x, y), at(x + 2, y)) > 36) { xs.push(x); ys.push(y); }
        xs.sort((a, b) => a - b); ys.sort((a, b) => a - b); const q = (v, k) => v[Math.floor(k * (v.length - 1))];
        const x0 = q(xs, 0.01), x1 = q(xs, 0.985), y0 = q(ys, 0.002), y1 = q(ys, 0.998), side = Math.min(1.1 * Math.max(x1 - x0, y1 - y0), W, H), sx = Math.max(0, Math.min(W - side, (x0 + x1 - side) / 2)), sy = Math.max(0, Math.min(H - side, (y0 + y1 - side) / 2));
        const c = document.createElement('canvas'); c.width = c.height = size;
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        return c.toDataURL('image/webp', 0.8).split(',')[1];
      }, [png, SIZE]);
      writeFileSync(`${OUT}/${id}.webp`, Buffer.from(webp, 'base64'));
      seen[id] = await page.locator('.lb-stage').getAttribute('data-ball');
      writeFileSync(`${OUT}/shown.json`, `${JSON.stringify(Object.fromEntries(Object.entries(seen).sort()), null, 2)}\n`);
      console.log(id, Math.round((webp.length * 3) / 4 / 1024), 'KB', seen[id]);
    }
  }
  writeFileSync(`${OUT}/shown.json`, `${JSON.stringify(Object.fromEntries(Object.entries(seen).sort()), null, 2)}\n`);
} finally { await br?.close(); srv.kill(); }
