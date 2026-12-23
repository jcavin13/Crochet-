// The Hats page itself: the drawing, and the 3D tab from the side, above and below, with the time from the tap to the finished picture.
// Needs a build of that app folder (vite build). node page.cjs <app folder> <designs.json> <out folder> [name ...]
const { chromium } = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const [app, file, out, ...names] = process.argv.slice(2), port = Number(process.env.PORT ?? 4481), url = `http://127.0.0.1:${port}/`, designs = JSON.parse(fs.readFileSync(file, 'utf8'));
const VIEWS = (process.env.VIEWS ?? 'side,above,below').split(','), UP = { side: -15, above: 32, below: -50 };
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = spawn(process.execPath, [`${app}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: app, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch();
  try {
    for (const name of names.length ? names : Object.keys(designs)) {
      const ctx = await br.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: 'block' }), page = await ctx.newPage();
      await page.goto(`${url}#/hats`, { waitUntil: 'networkidle' });
      // any change makes the page keep its state; then that state is replaced
      await page.getByRole('button', { name: 'Slouchy hat' }).click(); await page.waitForTimeout(900);
      const put = await page.evaluate(async (s) => {
        for (const { name: db } of await indexedDB.databases()) {
          const d = await new Promise((ok, no) => { const r = indexedDB.open(db); r.onsuccess = () => ok(r.result); r.onerror = no; });
          for (const store of d.objectStoreNames) {
            const t = d.transaction(store, 'readwrite').objectStore(store), old = await new Promise((ok) => { const r = t.get('hats:state'); r.onsuccess = () => ok(r.result); });
            if (old !== undefined) { const next = old && typeof old === 'object' && 'v' in old && 'design' in old ? s : { ...old, value: s }; await new Promise((ok) => { t.put(next, 'hats:state').onsuccess = ok; }); d.close(); return `${db}/${store} ${Object.keys(old).join()}`; }
          }
          d.close();
        }
        return null;
      }, designs[name]);
      if (!put) throw new Error('no stored state');
      await page.reload({ waitUntil: 'networkidle' });
      const shown = (await page.locator('.ht-hat__name').innerText()).trim();
      if (shown !== designs[name].design.title) throw new Error(`${shown} is shown, not ${designs[name].design.title}`);
      await page.locator('.ht-hat__pic').first().screenshot({ path: `${out}/${name.replace(/ /g, '-')}-drawing.png` });
      await page.waitForTimeout(800);
      const t0 = Date.now();
      await page.getByRole('tab', { name: '3D' }).click();
      await page.waitForSelector('.ht-3d .sim-stage[data-state="ready"]', { timeout: 180000 });
      const solved = Date.now() - t0;
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const done = Date.now() - t0; if (process.env.LAPS) console.log('ready', done); const stage = page.locator('.ht-3d canvas').first(), say = (await page.locator('.ht-3d figcaption').innerText()).trim();
      for (const v of VIEWS) {
        await stage.scrollIntoViewIfNeeded(); const b = await stage.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + (UP[v] / 360) * b.height, { steps: 2 }); await page.mouse.up(); await page.waitForTimeout(1200); if (process.env.LAPS) console.log('turned', Date.now() - t0);
        await stage.screenshot({ path: `${out}/${name.replace(/ /g, '-')}-${v}.png` });
        // and back to where the view started
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - (UP[v] / 360) * b.height, { steps: 2 }); await page.mouse.up(); await page.waitForTimeout(500);
        if (process.env.LAPS) console.log(v, Date.now() - t0);
      }
      console.log(`${name}: solved ${(solved / 1000).toFixed(1)} s, drawn ${(done / 1000).toFixed(1)} s | ${say}`);
      await ctx.close();
    }
  } finally { await br.close(); srv.kill(); }
})();
