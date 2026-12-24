// Existing patterns in the app's own 3D page and chart: pictures from the build before and the build after, compared byte by byte.
// node before.cjs <old app> <new app> <out> file.cro ...
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const { spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const [was, now, out, ...files] = process.argv.slice(2), port = Number(process.env.PORT ?? 4571);
const shoot = async (app, tag) => {
  const url = `http://127.0.0.1:${port}/`, srv = spawn(process.execPath, [`${app}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: app, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch(), res = {};
  try {
    for (const f of files) {
      const name = path.basename(f, '.cro'), ctx = await br.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' }), page = await ctx.newPage();
      await page.goto(`${url}#/editor`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Pattern actions' }).click();
      await page.getByRole('menuitem', { name: /New pattern/ }).click();
      await page.getByRole('button', { name: /Motif blanket/ }).click();
      await page.waitForTimeout(500);
      await page.locator('textarea').first().fill(fs.readFileSync(f, 'utf8'));
      await page.waitForTimeout(1500);
      const shot = async (what, sel) => { if (!(await page.locator(sel).count())) { res[`${name} ${what}`] = 'no picture'; return; } const p = `${out}/${name}-${what}-${tag}.png`; await page.locator(sel).first().screenshot({ path: p }); res[`${name} ${what}`] = createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 12); };
      const at = page.url();
      await page.goto(at.replace('/editor/', '/sim/'));
      await page.waitForSelector('.sim-stage[data-state="ready"]', { timeout: 90000 }); await page.waitForTimeout(3500);
      await shot('3d', '.sim-stage canvas');
      const text = (await page.locator('.sim-side').first().innerText()).replace(/\s+/g, ' '); res[`${name} words`] = createHash('sha256').update(text).digest('hex').slice(0, 12);
      const b = page.getByRole('button', { name: /^Stuffed$/ }).or(page.getByRole('radio', { name: /^Stuffed$/ }));
      if (await b.count() && await b.first().isEnabled()) { await b.first().click(); await page.waitForTimeout(1500); await page.waitForSelector('.sim-stage[data-state="ready"]', { timeout: 25000 }).catch(() => { res[`${name} state`] = 'not stuffable'; }); await page.waitForTimeout(3500); await shot('stuffed', '.sim-stage canvas'); const t2 = (await page.locator('.sim-side').first().innerText()).replace(/\s+/g, ' '); res[`${name} stuffed words`] = createHash('sha256').update(t2).digest('hex').slice(0, 12); }
      await ctx.close();
    }
  } finally { await br.close(); srv.kill(); }
  return res;
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const a = await shoot(was, 'before'), b = await shoot(now, 'after');
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) console.log(a[k] === b[k] ? 'same     ' : 'DIFFERENT', k, a[k], b[k]);
})();
