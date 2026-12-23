// The app's own 3D view in the yarn look: Free as it is, stuffed light and firm from the side, firm at an
// angle. Needs a build (npm run build in app/). From app/:
//   npx tsx ../docs/audit/2026-12-23-stuffing/patterns.ts <folder>
//   node ../docs/audit/2026-12-23-stuffing/yarn.cjs <folder> <out.jpg> sphere egg ...
const { chromium } = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const APP = path.resolve(__dirname, '../../../app'), [dir, out, ...names] = process.argv.slice(2), port = Number(process.env.PORT ?? 4473), url = `http://127.0.0.1:${port}/`;
// view, firmness, degrees the camera is raised from where the view starts it
const SHOTS = [['Free', '', -35, 'Free'], ['Stuffed', 'Light', -15, 'Stuffed, light'], ['Stuffed', 'Firm', -15, 'Stuffed, firm'], ['Stuffed', 'Firm', 25, 'Stuffed, firm, at an angle']];
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch(), cells = [];
  try {
    for (const name of names) {
      const ctx = await br.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: 'block' }), page = await ctx.newPage();
      await page.goto(`${url}#/editor`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Pattern actions' }).click();
      await page.getByRole('menuitem', { name: /New pattern/ }).click();
      await page.getByRole('button', { name: /Motif blanket/ }).click();
      await page.waitForTimeout(800);
      await page.locator('textarea').first().fill(fs.readFileSync(`${dir}/${name}.cro`, 'utf8'));
      await page.waitForTimeout(1500);
      await page.goto(page.url().replace('/editor/', '/sim/'), { waitUntil: 'networkidle' });
      for (const [mode, firm, up, label] of SHOTS) {
        await page.getByRole('radio', { name: mode, exact: true }).first().click();
        if (mode === 'Stuffed') {
          // an open piece shows a sentence and this button first
          const sew = page.getByRole('button', { name: /Show it sewn/ }), firmness = page.getByRole('radio', { name: firm, exact: true });
          await firmness.or(sew).first().waitFor();
          await page.waitForTimeout(1500);
          if (await sew.count()) { await sew.click(); await page.waitForTimeout(1500); }
          await page.getByRole('radio', { name: firm, exact: true }).first().click();
        }
        await page.waitForSelector('.sim-stage[data-state="ready"]', { timeout: 120000 });
        await page.waitForTimeout(1500);
        const reset = page.getByRole('button', { name: 'Reset view' }).first();
        await reset.click(); await page.waitForTimeout(800);
        const b = await page.locator('.sim-stage canvas').first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + (up / 360) * b.height, { steps: 8 }); await page.mouse.up();
        await page.waitForTimeout(2500);
        const png = await page.locator('.sim-stage').first().screenshot();
        const size = (await page.locator('[data-testid="sim-stuffed-size"]').innerText().catch(() => '')).trim();
        cells.push(`<figure><img width="340" src="data:image/png;base64,${png.toString('base64')}"><figcaption><b>${name.replace(/-/g, ' ')}</b> ${label}${size ? `<br>${size}` : '<br>&nbsp;'}</figcaption></figure>`);
        console.log(name, label, size);
      }
      await ctx.close();
    }
    const page = await br.newPage({ viewport: { width: 1400, height: 800 } });
    await page.setContent(`<style>body{margin:8px;font:13px sans-serif;display:grid;grid-template-columns:repeat(4,340px);gap:8px}figure{margin:0}</style>${cells.join('')}`);
    await page.screenshot({ path: out, type: 'jpeg', quality: 82, fullPage: true });
  } finally { await br.close(); srv.kill(); }
})();
