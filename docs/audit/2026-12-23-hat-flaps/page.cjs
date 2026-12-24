// The Hats page's 3D tab from round about and from below, with the time from the tap to the finished picture.
// Needs a build of that app folder (vite build). node page.cjs <app folder> <designs.json> <out folder> [name ...]
// VIEWS: name:degrees round (0 the right side, 95 the front):degrees up, ...
const { chromium } = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const [app, file, out, ...names] = process.argv.slice(2), port = Number(process.env.PORT ?? 4481), url = `http://127.0.0.1:${port}/`, designs = JSON.parse(fs.readFileSync(file, 'utf8'));
// (the view opens at START degrees round and 18 up; the controls turn 0.8 of a drag)
const START = Number(process.env.START ?? 60), VIEWS = (process.env.VIEWS ?? `opens:${START}:18,front:95:8,side:5:8,back:-85:8,below:60:-38`).split(',').map((v) => { const [n, a, u] = v.split(':'); return { n, a: (START - a) / 0.8, u: (u - 18) / 0.8 }; });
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
      await page.waitForTimeout(800);
      const t0 = Date.now();
      await page.getByRole('tab', { name: '3D' }).click();
      await page.waitForSelector('.ht-3d .sim-stage[data-state="ready"]', { timeout: 180000 });
      const solved = Date.now() - t0;
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const done = Date.now() - t0; const stage = page.locator('.ht-3d canvas').first(), say = (await page.locator('.ht-3d figcaption').innerText()).trim();
      const drag = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 2 }); await page.mouse.up(); };
      for (const v of VIEWS) {
        await stage.scrollIntoViewIfNeeded(); const b = await stage.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, dx = (v.a / 360) * b.height, dy = (v.u / 360) * b.height;
        await drag(x, y, dx, dy); await page.waitForTimeout(2200);
        await stage.screenshot({ path: `${out}/${name.replace(/ /g, '-')}-${v.n}.png` });
        // and back to where the view started
        await drag(x, y, -dx, -dy); await page.waitForTimeout(500);
      }
      console.log(`${name}: solved ${(solved / 1000).toFixed(1)} s, drawn ${(done / 1000).toFixed(1)} s | ${say}`);
      await ctx.close();
    }
  } finally { await br.close(); srv.kill(); }
})();
