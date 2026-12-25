// Pictures of the ready villages (src/features/village/pictures/<id>.webp), taken from the page's own 3D view.
// Needs a build and Playwright with a browser. From app/: npm run build && node scripts/village-cards.mjs [id …]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), OUT = `${APP}/src/features/village/pictures`, port = Number(process.env.PORT ?? 4557), url = `http://127.0.0.1:${port}/`, W = 480, H = 320;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const only = process.argv.slice(2), srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { cwd: APP, stdio: 'ignore' });
let br;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  br = await chromium.launch(); mkdirSync(OUT, { recursive: true });
  const fresh = async () => (await br.newContext({ viewport: { width: 1500, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
  const first = await fresh(); await first.goto(`${url}#/village`); await first.waitForSelector('.vi-card');
  const ids = await first.locator('.vi-card').evaluateAll((els) => els.map((e) => e.dataset.id)); await first.context().close();
  for (const id of ids) {
    if (only.length && !only.includes(id)) continue;
    const page = await fresh(); await page.goto(`${url}#/village?ready=${id}&at=${id === 'green' ? 'day' : 'evening'}`);
    // (the stage as wide as the card, so that nothing is cut off; the buttons on it left out)
    await page.addStyleTag({ content: '.vi-scene { width: 900px !important; height: 600px !important; border: 0 !important; border-radius: 0 !important; } .vi-scene > button, .an-stage__busy { display: none !important; } .vi-main { display: block !important; }' });
    await page.waitForSelector('.vi-scene[data-state="ready"]', { timeout: 120000 }); await page.waitForTimeout(5000);
    const png = (await page.locator('.vi-scene').screenshot()).toString('base64');
    const webp = await page.evaluate(async ([data, w, h]) => { const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); return c.toDataURL('image/webp', 0.84).split(',')[1]; }, [png, W, H]);
    writeFileSync(`${OUT}/${id}.webp`, Buffer.from(webp, 'base64')); await page.context().close(); console.log(id, Math.round((webp.length * 3) / 4 / 1024), 'KB');
  }
} finally { await br?.close(); srv.kill(); }
