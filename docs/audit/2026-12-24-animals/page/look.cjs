// look.cjs <w> <h> <scale> <prefix> step…   steps: goto:<hash> click:<text|css=…> wait:<ms> ready shot:<name> full:<name> scroll:<y> key:<k>
const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process');
const APP = process.env.APP, [w, h, scale, prefix, ...steps] = process.argv.slice(2), port = Number(process.env.PORT ?? 4574), url = `http://127.0.0.1:${port}/`, touch = Number(w) < 700;
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch();
  try {
    const page = await (await br.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale, serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: touch, isMobile: touch })).newPage();
    page.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
    const loc = (x) => (x.startsWith('css=') ? page.locator(x.slice(4)).first() : page.getByRole(/^(tab|radio|button|switch|link)=/.test(x) ? x.split('=')[0] : 'button', { name: x.replace(/^[a-z]+=/, ''), exact: true }).first());
    for (const s of steps) {
      const [k, ...r] = s.split(':'), v = r.join(':');
      if (k === 'goto') { await page.goto(`${url}#${v}`, { waitUntil: 'networkidle' }); }
      else if (k === 'click') await loc(v).click();
      else if (k === 'wait') await page.waitForTimeout(+v);
      else if (k === 'ready') { await page.waitForSelector('.an-stage[data-state="ready"]', { timeout: 60000 }); await page.waitForTimeout(500); }
      else if (k === 'shot') await page.screenshot({ path: `${prefix}${v}.png` });
      else if (k === 'full') await page.screenshot({ path: `${prefix}${v}.png`, fullPage: true });
      else if (k === 'scroll') await page.evaluate((y) => window.scrollTo(0, y), +v);
      else if (k === 'key') await page.keyboard.press(v);
      else if (k === 'eval') console.log(JSON.stringify(await page.evaluate(v)));
    }
  } finally { await br.close(); srv.kill(); }
})();
