// Q5: the app's own Blocked view of named library pieces. Needs app/dist (npm run build). node shots.cjs <outdir> <file.cro> ...
const { chromium } = require('playwright'); const { spawn } = require('node:child_process'); const fs = require('node:fs'); const path = require('node:path');
const APP = process.env.P2_APP ?? path.resolve(__dirname, '../../../../app'); const [out, ...files] = process.argv.slice(2); const port = 4391, url = `http://127.0.0.1:${port}/`;
(async () => {
  fs.mkdirSync(out, { recursive: true }); const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch();
  try { for (const f of files) { const ctx = await br.newContext({ viewport: { width: 1300, height: 1000 }, serviceWorkers: 'block' }); const page = await ctx.newPage();
    try { const name = path.basename(f).replace(/\.\w+$/, ''); await page.goto(`${url}#/editor`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Pattern actions' }).click(); await page.getByRole('menuitem', { name: /New pattern/ }).click(); await page.getByRole('button', { name: /Motif blanket/ }).click(); await page.waitForTimeout(800);
      await page.locator('textarea').first().fill(fs.readFileSync(f, 'utf8')); await page.waitForTimeout(2000); await page.goto(page.url().replace('/editor/', '/sim/'), { waitUntil: 'networkidle' }); await page.getByRole('radio', { name: 'Blocked' }).first().click().catch(() => {}); await page.waitForSelector('.sim-stage[data-state="ready"]', { timeout: 90000 }); await page.waitForSelector('[data-testid="sim-block-verdict"]', { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(1200);
      const card = await page.locator('.sim-blocking').innerText().catch(() => ''); console.log(name, '|', card.replace(/\s+/g, ' ').slice(0, 420)); await page.locator('.sim-stage').first().screenshot({ path: `${out}/${name}.png` }); } catch (e) { console.log(f, e.message.slice(0, 200)); } await ctx.close(); } } finally { await br.close(); srv.kill(); }
})();
