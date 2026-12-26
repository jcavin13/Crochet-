// Pictures of the lace shawls, pinned out in yarn, for the cards of the designer (src/features/shawls/pictures/<id>.webp), taken from the page's
// own view, on nothing, so that they stand on a light and on a dark page alike. Needs a build and Playwright with a browser. From app/:
// npm run build && node scripts/shawl-cards.mjs [id …]. It also records what each picture shows (pictures/shown.json), so that a test notices a
// design that has changed. DIST: another build than dist/.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), OUT = `${APP}/src/features/shawls/pictures`, port = Number(process.env.PORT ?? 4541), url = `http://127.0.0.1:${port}/`;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const only = process.argv.slice(2), srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { cwd: APP, stdio: 'ignore' });
const W = 320, H = 180, seen = existsSync(`${OUT}/shown.json`) ? JSON.parse(readFileSync(`${OUT}/shown.json`, 'utf8')) : {};
let br;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  br = await chromium.launch(); mkdirSync(OUT, { recursive: true });
  const page = await (await br.newContext({ viewport: { width: 1500, height: 1100 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
  await page.goto(`${url}#/shawls`); await page.waitForSelector('.ds-card');
  // (nothing but the yarn: no frame, no round corners)
  await page.addStyleTag({ content: '.sh-stage *:not(canvas), .sh-stage { background: var(--behind, transparent) !important; border: 0 !important; border-radius: 0 !important; } .lb-reset, .ds-tools, .sh-bar { display: none !important; }' });
  for (const id of await page.locator('.ds-card').evaluateAll((els) => els.map((e) => e.dataset.id))) {
    if (only.length && !only.includes(id)) continue;
    await page.locator(`.ds-card[data-id="${id}"]`).click();
    await page.waitForFunction((x) => document.querySelector('.sh-stage')?.dataset.state === 'ready' && document.querySelector(`.ds-card[data-id="${x}"]`)?.getAttribute('aria-pressed') === 'true', id, { timeout: 400000 });
    const pins = page.locator('.ds-corner input'); if (await pins.isChecked()) await page.locator('.ds-corner label').click();
    await page.waitForTimeout(2500);
    // on white and on black: what is between the two is how much shows through
    const canvas = page.locator('.sh-stage canvas').first(), on = async (c) => { await page.evaluate((x) => document.querySelector('.sh-stage').style.setProperty('--behind', x), c); await page.waitForTimeout(150); return (await canvas.screenshot()).toString('base64'); };
    const webp = await page.evaluate(async ([a, b, w, h]) => {
      const load = async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
      const A = await load(a), B = await load(b), p = A.data, q = B.data, cols = new Uint32Array(A.width), rows = new Uint32Array(A.height);
      for (let i = 0; i < p.length; i += 4) {
        const alpha = 1 - (p[i] - q[i] + p[i + 1] - q[i + 1] + p[i + 2] - q[i + 2]) / 765;
        for (let k = 0; k < 3; k++) p[i + k] = alpha > 0.01 ? Math.max(0, Math.min(255, q[i + k] / alpha)) : 0;
        p[i + 3] = 255 * Math.max(0, Math.min(1, alpha));
        if (alpha > 0.3) { cols[(i / 4) % A.width]++; rows[Math.floor(i / 4 / A.width)]++; }
      }
      // (a stray point or line does not make the picture smaller)
      const ends = (n) => { const on = [...n].map((k, i) => (k > 3 ? i : -1)).filter((i) => i >= 0); let a = 0, b = on.length - 1; while (on[a + 6] - on[a] > 12) a++; while (on[b] - on[b - 6] > 12) b--; return [Math.max(0, on[a] - 3), on[b] + 3]; }, [x0, x1] = ends(cols), [y0, y1] = ends(rows);
      const c = document.createElement('canvas'); c.width = A.width; c.height = A.height; c.getContext('2d').putImageData(A, 0, 0);
      const k = Math.min((0.96 * w) / (x1 - x0), (0.96 * h) / (y1 - y0)), out = document.createElement('canvas'); out.width = w; out.height = h;
      const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x0, y0, x1 - x0, y1 - y0, (w - k * (x1 - x0)) / 2, (h - k * (y1 - y0)) / 2, k * (x1 - x0), k * (y1 - y0));
      return out.toDataURL('image/webp', 0.78).split(',')[1];
    }, [await on('#fff'), await on('#000'), W, H]);
    await page.evaluate(() => document.querySelector('.sh-stage').style.removeProperty('--behind'));
    writeFileSync(`${OUT}/${id}.webp`, Buffer.from(webp, 'base64'));
    seen[id] = await page.locator('.sh-stage').getAttribute('data-shawl');
    writeFileSync(`${OUT}/shown.json`, `${JSON.stringify(Object.fromEntries(Object.entries(seen).sort()), null, 2)}\n`);
    console.log(id, Math.round((webp.length * 3) / 4 / 1024), 'KB', seen[id]);
  }
} finally { await br?.close(); srv.kill(); }
