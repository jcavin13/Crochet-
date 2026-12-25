// What a person does with the finished animal: save, open elsewhere, come back to it.
const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process');
const APP = process.env.APP, port = Number(process.env.PORT ?? 4574), url = `http://127.0.0.1:${port}/`;
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', '--outDir', process.env.DIST], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch(), ok = (what, v) => console.log(v ? 'ok  ' : 'FAIL', what), T = { timeout: 90000 };
  try {
    const page = await (await br.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage(); let errors = 0;
    page.on('pageerror', (e) => { errors++; console.log('PAGE ERROR', e.message); }); page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log('CONSOLE', m.text().slice(0, 200)); } });
    const ready = () => page.waitForSelector('.an-stage[data-state="ready"][data-mark]', T), body = () => page.evaluate(() => document.body.innerText);
    await page.goto(`${url}#/amigurumi`); await page.waitForTimeout(1500); await page.getByRole('link', { name: 'Stuffed animals' }).last().click(); await page.waitForSelector('.an-card', T); ok('from Amigurumi to the animals', true);
    await page.locator('.an-card[data-id="cat"]').click(); await ready();
    await page.getByRole('tab', { name: 'Face', exact: true }).click(); await page.locator('.an-panel').getByRole('radio', { name: 'Hanging', exact: true }).click(); await page.waitForTimeout(400); await ready();
    await page.getByLabel('Name', { exact: true }).fill('Mimi'); await page.waitForTimeout(300);
    await page.getByRole('radio', { name: 'UK terms' }).click(); await page.waitForTimeout(400); ok('UK terms', (await body()).includes('double crochet'));
    const first = await page.locator('.an-stage').getAttribute('data-mark');
    await page.getByRole('button', { name: 'Open in 3D' }).click(); await page.waitForSelector('[data-testid="sim-stuffed-size"]', T); await page.waitForSelector('.sim-stage[data-state="ready"]', T); ok('3D tab: stuffed, whole', (await body()).includes('everything counted'));
    await page.goBack(); await ready(); ok('back: the same cat', await page.locator('.an-stage').getAttribute('data-mark') === first && (await body()).includes('Mimi'));
    await page.getByRole('button', { name: 'Crochet it with the counter' }).click(); await page.waitForTimeout(2500); ok('counter', /Head \(1 of 10\)/.test(await body()));
    await page.goBack(); await ready(); await page.getByRole('button', { name: 'Open in the editor' }).click(); await page.waitForTimeout(2500); const ed = await body(); ok('editor: checks out, no problems', ed.includes('No problems') && ed.includes('Mimi'));
    await page.goto(`${url}#/animals`); await ready(); await page.getByRole('button', { name: 'Another animal' }).click(); await page.waitForSelector('.an-card'); ok('the way back to the cat', (await body()).includes('Back to your cat')); await page.locator('.an-card[data-id="whale"]').click(); await page.waitForTimeout(600); await ready();
    await page.goto(`${url}#/library`); await page.waitForTimeout(1500); const row = page.locator('li, tr, article, div').filter({ hasText: /^Mimi/ }).first(); await page.getByRole('button', { name: /Mimi/ }).last().click().catch(() => {}); await page.waitForTimeout(500);
    const item = page.getByRole('menuitem', { name: /Open in Stuffed animals/ }); if (await item.count()) { await item.first().click(); await page.waitForTimeout(800); await ready(); ok('from My patterns: the cat again, in UK terms', await page.locator('.an-stage').getAttribute('data-mark') === first && (await body()).includes('double crochet')); } else ok('menu entry in My patterns', false);
    await page.goto(`${url}#/help/notation`); await page.waitForTimeout(800); ok('notation guide has the sewing lines', (await body()).includes('Sewing parts on'));
    ok('no errors', errors === 0);
  } finally { await br.close(); srv.kill(); }
})();
