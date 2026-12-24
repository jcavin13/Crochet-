// The app's own 3D page showing patterns on a ball: from the side, from the first pole, at the join, with and without the balloon, and the time
// from opening the page to the finished picture. Needs a build. node page.cjs <folder of .cro files> <out folder> name ...
// (name@rrggbb: with a balloon of that colour. The page has no choice of colours yet, so the one it always takes is changed on its way to the browser.)
const { chromium } = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const APP = process.env.APP ?? path.resolve(__dirname, '../../../app'), [dir, out, ...names] = process.argv.slice(2), port = Number(process.env.PORT ?? 4485), url = `http://127.0.0.1:${port}/`;
// name:degrees round:degrees up:balloon:turns of the wheel nearer (the view opens 24 up; the controls turn 0.8 of a drag)
const VIEWS = (process.env.VIEWS ?? 'side:0:24:1,pole:0:84:1,join:0:2:1,bare:0:24:0').split(',').map((v) => { const [n, a, u, b, z] = v.split(':'); return { n, dx: -a / 0.8, dy: (u - 24) / 0.8, b: b === '1', z: Number(z ?? 0) }; });
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch();
  try {
    for (const [name, colour] of names.map((n) => n.split('@'))) {
      const ctx = await br.newContext({ viewport: { width: Number(process.env.WIDTH ?? 1000), height: 1000 }, serviceWorkers: 'block' }), page = await ctx.newPage();
      if (colour) await page.route('**/*.js', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replaceAll('#b3908a', `#${colour}`) }); });
      page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
      await page.goto(`${url}#/editor`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Pattern actions' }).click();
      await page.getByRole('menuitem', { name: /New pattern/ }).click();
      await page.getByRole('button', { name: /Motif blanket/ }).click();
      await page.waitForTimeout(800);
      await page.locator('textarea').first().fill(fs.readFileSync(`${dir}/${name}.cro`, 'utf8'));
      await page.waitForTimeout(1500);
      const t0 = Date.now();
      await page.goto(page.url().replace('/editor/', '/sim/'));
      await page.getByRole('radio', { name: 'On a ball', exact: true }).first().waitFor({ timeout: 30000 });
      await page.waitForSelector('[data-testid="sim-ball-size"]', { timeout: 60000 });
      await page.waitForSelector('.sim-stage[data-state="ready"]', { timeout: 60000 });
      const ms = Date.now() - t0, stage = page.locator('.sim-stage').first();
      await page.waitForTimeout(1200);
      for (const v of VIEWS) {
        const box = page.getByLabel('Show the balloon').first(); if ((await box.isChecked()) !== v.b) { await box.click({ force: true }); await page.waitForTimeout(500); }
        await page.getByRole('button', { name: 'Reset view' }).first().click(); await page.waitForTimeout(500); await stage.scrollIntoViewIfNeeded();
        const c = await page.locator('.sim-stage canvas').first().boundingBox(), x = c.x + c.width / 2, y = c.y + c.height / 2;
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + (v.dx / 360) * c.height, y + (v.dy / 360) * c.height, { steps: 2 }); await page.mouse.up(); await page.mouse.move(x, y); for (let k = 0; k < v.z; k++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(60); } await page.waitForTimeout(3500);
        await page.locator('.sim-stage canvas').first().screenshot({ path: `${out}/${name}-${v.n}.png` });
      }
      console.log(`${name}: ${(ms / 1000).toFixed(1)} s | ${(await page.locator('.sim-side .ui-card', { has: page.locator('[data-testid="sim-ball-size"]') }).innerText()).replace(/\s+/g, ' ').slice(0, 700)}`);
      await ctx.close();
    }
  } finally { await br.close(); srv.kill(); }
})();
