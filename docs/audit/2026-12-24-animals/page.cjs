// The app's own 3D page showing animals from the saved text. node page.cjs <folder of .cro> <out> name ...
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const APP = process.env.APP, [dir, out, ...names] = process.argv.slice(2), port = Number(process.env.PORT ?? 4570), url = `http://127.0.0.1:${port}/`;
const VIEWS = (process.env.VIEWS ?? 'front:0:8,quarter:40:14,side:90:8').split(',').map((v) => { const [n, a, u, z] = v.split(':'); return { n, a: Number(a), u: Number(u), z: Number(z ?? 0) }; });
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch();
  try {
    for (const name of names) {
      const ctx = await br.newContext({ viewport: { width: 1000, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' }), page = await ctx.newPage();
      page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
      await page.goto(`${url}#/editor`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Pattern actions' }).click();
      await page.getByRole('menuitem', { name: /New pattern/ }).click();
      await page.getByRole('button', { name: /Motif blanket/ }).click();
      await page.waitForTimeout(600);
      await page.locator('textarea').first().fill(fs.readFileSync(`${dir}/${name}.cro`, 'utf8'));
      await page.waitForTimeout(1500);
      const t0 = Date.now();
      await page.goto(page.url().replace('/editor/', '/sim/'));
      await page.waitForSelector('[data-testid="sim-stuffed-size"]', { timeout: 120000 });
      await page.waitForSelector('.sim-stage[data-state="ready"]', { timeout: 60000 });
      const ms = Date.now() - t0, stage = page.locator('.sim-stage').first();
      await page.waitForTimeout(1500);
      let at = { a: 0, u: 18 };
      for (const v of VIEWS) {
        await stage.scrollIntoViewIfNeeded();
        const c = await page.locator('.sim-stage canvas').first().boundingBox(), x = c.x + c.width / 2, y = c.y + c.height / 2;
        const dx = -(v.a - at.a) / 0.8, dy = (v.u - at.u) / 0.8; at = { a: v.a, u: v.u };
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + (dx / 360) * c.height, y + (dy / 360) * c.height, { steps: 2 }); await page.mouse.up(); await page.mouse.move(x, y); for (let k = 0; k < v.z; k++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(60); }
        await page.waitForTimeout(Number(process.env.WAIT ?? 2500));
        await page.locator('.sim-stage canvas').first().screenshot({ path: `${out}/${name}-${v.n}.png` });
      }
      console.log(`${name}: ${(ms / 1000).toFixed(1)} s | ${(await page.locator('.sim-side .ui-card', { has: page.locator('[data-testid="sim-stuffed-size"]') }).innerText()).replace(/\s+/g, ' ').slice(0, 260)}`);
      await ctx.close();
    }
  } finally { await br.close(); srv.kill(); }
})();
