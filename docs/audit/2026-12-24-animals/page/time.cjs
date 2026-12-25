// where the time goes for one change: worker, main thread, drawing
const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process');
const APP = process.env.APP, port = 4578, url = `http://127.0.0.1:${port}/`;
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch();
  try {
    const page = await (await br.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
    await page.addInitScript(() => { const O = Worker; window.__log = []; window.Worker = class extends O { constructor(...a) { super(...a); this.addEventListener('message', (e) => { if (e.data?.answer) window.__log.push([performance.now(), e.data.early ? 'pattern' : 'shape', Math.round(e.data.answer.made?.ms), e.data.answer.made?.shaped]); }); } }; new PerformanceObserver((l) => { for (const x of l.getEntries()) window.__log.push([x.startTime, 'long task', Math.round(x.duration)]); }).observe({ entryTypes: ['longtask'] }); });
    await page.goto(`${url}#/animals?animal=bear`); await page.waitForSelector('.an-stage[data-mark]', { timeout: 60000 }); await page.waitForTimeout(3000);
    for (const [tab, name] of [['Face', 'Pointed'], ['Face', 'Pig’s snout'], ['Body', 'Standing'], ['Body', 'Sitting'], ['Limbs', 'Bushy']]) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      const m = await page.evaluate(() => { window.__log.length = 0; window.__t = performance.now(); return document.querySelector('.an-stage').dataset.mark; });
      await page.locator('.an-panel').getByRole('radio', { name, exact: true }).first().click();
      await page.waitForFunction((x) => { const s = document.querySelector('.an-stage'); return s.dataset.state === 'ready' && s.dataset.mark !== x; }, m);
      console.log(name, await page.evaluate(() => { const t = window.__t; return `done ${Math.round(performance.now() - t)} ms: ` + window.__log.map((x) => `${Math.round(x[0] - t)} ${x.slice(1).join(' ')}`).join(' | '); }));
      await page.waitForTimeout(1500);
    }
  } finally { await br.close(); srv.kill(); }
})();
