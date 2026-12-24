const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process');
const APP = process.env.APP, [id, out] = process.argv.slice(2), port = 4579, url = `http://127.0.0.1:${port}/`;
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', '--outDir', process.env.DIST], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch();
  try {
    const page = await (await br.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
    page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
    await page.addInitScript(() => { window.print = () => { window.__printed = document.body.className; }; });
    await page.goto(`${url}#/animals?animal=${id}`); await page.waitForSelector('.an-stage[data-mark]', { timeout: 60000 }); await page.waitForTimeout(2500);
    await page.getByRole('button', { name: 'Print', exact: true }).click(); await page.waitForTimeout(600);
    console.log('body while printing:', await page.evaluate(() => window.__printed));
    await page.pdf({ path: out, format: 'A4', margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' }, printBackground: true });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await page.waitForTimeout(200); console.log('after:', await page.evaluate(() => [document.body.className, document.querySelectorAll('.an-sheet').length]));
  } finally { await br.close(); srv.kill(); }
})();
