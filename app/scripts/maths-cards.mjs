// Pictures of the mathematical pieces for the start of their page (src/features/maths/pictures/<piece>.webp), taken from the page's own 3D view.
// (the window is of a size at which the picture is square) Needs a build and Playwright with a browser. From app/: npm run build && node scripts/maths-cards.mjs [piece …]
// It also records which piece each picture shows (pictures/shown.json), so that a test notices one that has changed since. URL: a server that runs already.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), OUT = `${APP}/src/features/maths/pictures`, port = Number(process.env.PORT ?? 4543), url = process.env.URL ?? `http://127.0.0.1:${port}/`;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const only = process.argv.slice(2), srv = process.env.URL ? null : spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: APP, stdio: 'ignore' });
const SIZE = 300, seen = existsSync(`${OUT}/shown.json`) ? JSON.parse(readFileSync(`${OUT}/shown.json`, 'utf8')) : {};
let br;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  br = await chromium.launch(); mkdirSync(OUT, { recursive: true });
  const page = await (await br.newContext({ viewport: { width: 1130, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
  await page.goto(`${url}#/maths`); await page.waitForSelector('.an-card', { timeout: 60000 });
  await page.addStyleTag({ content: '.ms-stage .an-round, .ms-stage .an-stage__busy { display: none !important; }' });
  const names = await page.locator('.an-card').evaluateAll((els) => els.map((e) => e.dataset.id));
  for (const id of names) {
    if (only.length && !only.includes(id)) continue;
    await page.goto(`${url}#/maths?piece=${id}`);
    await page.waitForFunction((p) => { const s = document.querySelector('.ms-stage'); return s?.dataset.state === 'ready' && s.dataset.key?.startsWith(`["${p}"`); }, id, { timeout: 120000 }); await page.waitForTimeout(1800);
    const png = (await page.locator('.ms-stage canvas').first().screenshot()).toString('base64');
    const webp = await page.evaluate(async ([data, size]) => {
      const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
      const q = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, (img.width - q) / 2, (img.height - q) / 2, q, q, 0, 0, size, size);
      return c.toDataURL('image/webp', 0.82).split(',')[1];
    }, [png, SIZE]);
    writeFileSync(`${OUT}/${id}.webp`, Buffer.from(webp, 'base64'));
    seen[id] = await page.locator('.ms-stage').getAttribute('data-key');
    writeFileSync(`${OUT}/shown.json`, `${JSON.stringify(Object.fromEntries(Object.entries(seen).sort()), null, 2)}\n`);
    console.log(id, Math.round((webp.length * 3) / 4 / 1024), 'KB', seen[id]);
  }
} finally { await br?.close(); srv?.kill(); }
