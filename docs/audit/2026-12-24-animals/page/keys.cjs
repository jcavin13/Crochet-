// With the keyboard alone, and turning it while the next one is worked out.
const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process'), fs = require('node:fs');
const APP = process.env.APP, out = process.argv[2], port = 4573, url = `http://127.0.0.1:${port}/`;
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', '--outDir', process.env.DIST], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch(), ok = (what, v) => console.log(v ? 'ok  ' : 'FAIL', what);
  try {
    const page = await (await br.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage(); let errors = 0;
    page.on('pageerror', (e) => { errors++; console.log('PAGE ERROR', e.message); }); page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log('CONSOLE', m.text()); } });
    const now = () => page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(), c = getComputedStyle(a); return { what: a.getAttribute('aria-label') || a.textContent.trim().slice(0, 40), role: a.getAttribute('role') ?? a.tagName, ring: c.boxShadow !== 'none' || c.outlineStyle !== 'none', seen: r.width > 0 }; }), mark = () => page.evaluate(() => document.querySelector('.an-stage')?.dataset.mark);
    const until = async (test, max = 60) => { for (let k = 0; k < max; k++) { await page.keyboard.press('Tab'); const n = await now(); if (test(n)) return n; } return null; };
    const change = (m) => page.waitForFunction((x) => { const s = document.querySelector('.an-stage'); return s?.dataset.state === 'ready' && s.dataset.mark && s.dataset.mark !== x; }, m, { timeout: 60000 }).then(() => true, () => false);
    await page.goto(`${url}#/animals`); await page.waitForSelector('.an-card'); await page.waitForTimeout(500);
    const fox = await until((n) => n.what === 'Fox'); ok('Tab reaches the fox, with a ring round it', fox?.ring); await page.keyboard.press('Enter'); ok('Enter opens it', await change(undefined));
    const tab = await until((n) => n.role === 'tab'); ok(`one stop for the tabs (${tab?.what})`, tab?.what === 'Body'); await page.keyboard.press('ArrowRight'); ok('arrow: Face', (await now()).what === 'Face');
    const ears = await until((n) => n.role === 'radio'); ok(`the ears: the one chosen has the focus (${ears?.what})`, ears?.what === 'Pointed'); let m = await mark(); await page.keyboard.press('ArrowRight'); ok(`arrow: ${(await now()).what} ears`, await change(m));
    const sl = await until((n) => n.role === 'INPUT'); m = await mark(); for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowRight'); ok('slider with the arrows', !!sl && await change(m));
    m = await mark(); await page.keyboard.press('Control+z'); ok('Ctrl+Z', await change(m)); m = await mark(); await page.keyboard.press('Control+Shift+z'); ok('Ctrl+Shift+Z', await change(m));
    const t = await until((n) => n.what === 'Turn it to the right'); ok('the turning buttons', t?.ring);
    const shot = async (n) => { const b = await page.locator('.an-stage canvas').first().screenshot({ path: `${out}/${n}.png` }); return b; };
    // turned by hand while the next one is on its way
    const c = await page.locator('.an-stage canvas').first().boundingBox(), x = c.x + c.width / 2, y = c.y + c.height / 2;
    await page.getByRole('tab', { name: 'Body', exact: true }).click(); m = await mark(); await page.getByRole('radio', { name: 'Standing', exact: true }).click();
    await page.mouse.move(x, y); await page.mouse.down(); for (let k = 1; k <= 30; k++) { await page.mouse.move(x - 9 * k, y); await page.waitForTimeout(60); }
    ok('the next one came while it was being turned', await change(m)); await shot('drag-during'); for (let k = 31; k <= 40; k++) { await page.mouse.move(x - 9 * k, y); await page.waitForTimeout(40); } await page.mouse.up(); await page.waitForTimeout(2500); await shot('drag-after');
    ok('no errors', errors === 0);
  } finally { await br.close(); srv.kill(); }
})();
