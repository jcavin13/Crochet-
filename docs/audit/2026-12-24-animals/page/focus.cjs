const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process');
const APP = process.env.APP, port = 4576, url = `http://127.0.0.1:${port}/`;
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', '--outDir', process.env.DIST], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch();
  try {
    const page = await (await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage(); let bad = 0, n = 0;
    await page.goto(`${url}#/animals?animal=bear`); await page.waitForSelector('.an-stage[data-state="ready"][data-mark]', { timeout: 90000 });
    for (const t of ['Body', 'Face', 'Limbs', 'Extras', 'Colours', 'Size']) for (const [key, from] of [['Tab', 0], ['Shift+Tab', 3000]]) {
      await page.getByRole('tab', { name: t, exact: true }).evaluate((e) => e.click()); await page.waitForTimeout(150);
      await page.evaluate(({ back, y }) => { const l = [...document.querySelectorAll('.an-panel :is(button,input,select,summary)')].filter((e) => !e.disabled && e.tabIndex >= 0); window.scrollTo(0, y); (back ? l[l.length - 1] : l[0]).focus(); }, { back: key !== 'Tab', y: from });
      for (let k = 0; k < 30; k++) { const r = await page.evaluate(() => { const a = document.activeElement; if (!a.closest('.an-panel')) return null; const b = (a.closest('label') ?? a).getBoundingClientRect(), h = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); return { ok: !!h && (h === a || a.contains(h) || h.contains(a) || !!h.closest('label')?.contains(a)), what: a.getAttribute('aria-label') ?? (a.closest('label')?.textContent || a.textContent).trim().slice(0, 40), y: Math.round(b.top) }; }); if (!r) break; n++; if (!r.ok) { bad++; console.log('covered', t, key, r.what, r.y); } await page.keyboard.press(key); await page.waitForTimeout(30); }
    }
    console.log(n, 'stops,', bad, 'covered');
  } finally { await br.close(); srv.kill(); }
})();
