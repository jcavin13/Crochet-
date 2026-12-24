const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process');
const APP = process.env.APP, port = 4578, url = `http://127.0.0.1:${port}/`;
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', '--outDir', process.env.DIST], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch(), T = { timeout: 90000 };
  try {
    const p = await (await br.newContext({ viewport: { width: 1100, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage(); await p.goto(`${url}#/animals?animal=penguin`);
    const ready = (not) => p.waitForFunction((x) => { const s = document.querySelector('.an-stage'); return s?.dataset.state === 'ready' && s.dataset.mark && s.dataset.mark !== x; }, not, T); await ready(); await p.waitForTimeout(1500);
    const watch = async (what) => { const o = []; for (let k = 0; k < 20; k++) { o.push(await p.evaluate(() => { const c = document.querySelector('.an-stage canvas'); return Math.round(100 * c.width / c.clientWidth) / 100; })); await p.waitForTimeout(1000); } console.log(what.padEnd(26), o.join(' ')); };
    for (let n = 0; n < 4; n++) { const m = await p.locator('.an-stage').getAttribute('data-mark'); await p.getByRole('button', { name: 'Surprise me' }).first().click(); await ready(m); await watch(`${await p.locator('.ht-hat__name').innerText()}, new`); await p.getByRole('button', { name: 'Look from the front again' }).click(); await watch('front again'); }
  } finally { await br.close(); srv.kill(); }
})();
