// Pictures of the sixteen animals for the row on the animal page (src/features/animals/pictures/<name>.webp), taken from the page's own
// 3D view. Needs a build and Playwright with a browser. From app/: npm run build && node scripts/animal-cards.mjs [name …]
// It also records which pattern each picture shows (pictures/shown.json), so that a test notices an animal that has changed since.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), OUT = `${APP}/src/features/animals/pictures`, port = Number(process.env.PORT ?? 4537), url = `http://127.0.0.1:${port}/`;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const only = process.argv.slice(2), srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { cwd: APP, stdio: 'ignore' });
const SIZE = 300, seen = existsSync(`${OUT}/shown.json`) ? JSON.parse(readFileSync(`${OUT}/shown.json`, 'utf8')) : {};
let br;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  br = await chromium.launch(); mkdirSync(OUT, { recursive: true });
  const fresh = async () => (await br.newContext({ viewport: { width: 1500, height: 1100 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
  const first = await fresh(); await first.goto(`${url}#/animals`); await first.waitForSelector('.ds-card');
  const names = await first.locator('.ds-designs .ds-card').evaluateAll((els) => els.map((e) => e.dataset.id));
  for (const id of names) {
    if (only.length && !only.includes(id)) continue;
    // (each in a browser of its own, so that nothing is left of the one before)
    const page = await fresh(); await page.goto(`${url}#/animals?animal=${id}`);
    await page.waitForSelector('.an-stage[data-state="ready"][data-mark]', { timeout: 120000 }); await page.waitForTimeout(1500);
    // (the picture alone, without the buttons that stand on it)
    await page.addStyleTag({ content: '.an-round, .ds-tools, .ds-corner { visibility: hidden !important; }' });
    const png = (await page.locator('.an-stage canvas').first().screenshot()).toString('base64');
    const webp = await page.evaluate(async ([data, size]) => {
      const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
      const q = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, (img.width - q) / 2, (img.height - q) / 2, q, q, 0, 0, size, size);
      return c.toDataURL('image/webp', 0.82).split(',')[1];
    }, [png, SIZE]);
    writeFileSync(`${OUT}/${id}.webp`, Buffer.from(webp, 'base64'));
    seen[id] = await page.locator('.an-stage').getAttribute('data-mark');
    await page.context().close();
    console.log(id, Math.round((webp.length * 3) / 4 / 1024), 'KB', seen[id]);
  }
  writeFileSync(`${OUT}/shown.json`, `${JSON.stringify(Object.fromEntries(Object.entries(seen).sort()), null, 2)}\n`);
} finally { await br?.close(); srv.kill(); }
