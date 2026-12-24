// Every choice of every animal, clicked once in the real page. node every.cjs <w> <h> <out.tsv> [animal …]
const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process'), fs = require('node:fs');
const APP = process.env.APP, [w, h, out, ...only] = process.argv.slice(2), port = Number(process.env.PORT ?? 4576), url = `http://127.0.0.1:${port}/`, touch = +w < 700;
const ALL = ['bear', 'bunny', 'cat', 'dog', 'fox', 'pig', 'mouse', 'elephant', 'sheep', 'frog', 'dragon', 'turtle', 'penguin', 'duck', 'octopus', 'whale'];
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch(), rows = []; let errors = 0;
  try {
    for (const id of only.length ? only : ALL) {
      const page = await (await br.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: touch, isMobile: touch })).newPage();
      const say = (t) => { errors++; console.log(id, t); };
      page.on('pageerror', (e) => say(`PAGE ERROR ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') say(`CONSOLE ${m.text().slice(0, 200)}`); });
      const t00 = Date.now(); await page.goto(`${url}#/animals?animal=${id}`); await page.waitForSelector('.an-stage[data-mark]', { timeout: 120000 }); rows.push([id, 'first', Date.now() - t00].join('\t'));
      const settle = async (what, before, t0) => {
        // FAST: every choice clicked, the page looked at after each; the picture waited for at the end of a tab only
        if (process.env.FAST) { await page.waitForTimeout(180); rows.push([id, what, 0].join('\t')); } else
        await page.waitForFunction((m) => { const s = document.querySelector('.an-stage'); return s.dataset.state === 'ready' && s.dataset.mark !== m; }, before, { timeout: 60000 }).then(() => rows.push([id, what, Date.now() - t0].join('\t')), async () => { const s = await page.evaluate(() => ({ ...document.querySelector('.an-stage').dataset })); say(`no new picture after ${what}: ${JSON.stringify(s)}`); });
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (wide > 0) say(`${what}: ${wide} px sideways`);
        const bad = await page.locator('.an-results .ui-badge--error').count(); if (bad) say(`${what}: ${await page.locator('.an-results .ui-badge--error').first().innerText()}`);
      };
      const mark = () => page.evaluate(() => document.querySelector('.an-stage').dataset.mark);
      for (const tab of ['Body', 'Face', 'Limbs', 'Extras']) {
        await page.getByRole('tab', { name: tab, exact: true }).click();
        const groups = await page.locator('.an-panel [role="radiogroup"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
        for (const g of groups) {
          const group = page.locator(`.an-panel [role="radiogroup"][aria-label="${g}"]`), names = await group.getByRole('radio').evaluateAll((els) => els.map((e) => e.textContent)), own = await group.locator('[aria-checked="true"]').first().textContent();
          for (const n of [...names.filter((x) => x !== own), own]) {
            const b = page.locator(`.an-panel [role="radiogroup"][aria-label="${g}"]`).getByRole('radio', { name: n, exact: true });
            if (!(await b.count()) || await b.isDisabled() || (await b.getAttribute('aria-checked')) === 'true') continue;
            const m = await mark(), t0 = Date.now(); await b.click(); await settle(`${tab}/${g}/${n}`, m, t0);
          }
        }
        if (tab === 'Extras') { const n = await page.locator('.an-panel .an-chip[aria-pressed]').count(); for (let k = 0; k < n; k++) for (const again of [0, 1]) { const b = page.locator('.an-panel .an-chip[aria-pressed]').nth(k); if (await b.isDisabled()) continue; const m = await mark(), t0 = Date.now(), what = await b.innerText(); await b.click(); await settle(`Extras/${what}${again ? ' back' : ''}`, m, t0); } }
        if (tab === 'Body' && await page.locator('.an-panel .ui-toggle input').count()) for (const again of [0, 1]) { const m = await mark(), t0 = Date.now(); await page.locator('.an-panel .ui-toggle').click(); await settle(`Body/one piece${again ? ' back' : ''}`, m, t0); }
        const sl = await page.locator('.an-panel input[type="range"]').count();
        for (let k = 0; k < sl; k++) { const el = page.locator('.an-panel input[type="range"]').nth(k), m = await mark(), t0 = Date.now(), name = await el.evaluate((e) => document.querySelector(`label[for="${e.id}"]`)?.textContent ?? ''); await el.focus(); for (let q = 0; q < 4; q++) await page.keyboard.press('ArrowRight'); await settle(`${tab}/${name.slice(0, 24)} +20 %`, m, t0); }
      }
      if (process.env.FAST) await page.waitForFunction(() => document.querySelector('.an-stage').dataset.state === 'ready', undefined, { timeout: 90000 }).catch(() => say('never ready again'));
      await page.getByRole('tab', { name: 'Colours', exact: true }).click();
      for (let k = 0; k < 4; k++) await page.locator('.an-set').nth(k).click();
      await page.getByRole('tab', { name: 'Size', exact: true }).click();
      for (const y of ['worsted-4_5.0mm', 'bulky-5_6.5mm']) { const m = await mark(), t0 = Date.now(); await page.locator('.an-panel select').selectOption(y); await settle(`Size/${y}`, m, t0); }
      await page.context().close(); fs.writeFileSync(out, rows.join('\n') + '\n'); console.log(id, 'done', rows.length);
    }
  } finally { await br.close(); srv.kill(); }
  console.log(rows.length, 'changes,', errors, 'errors');
})();
