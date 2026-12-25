// The same animal opened by itself, and reached from another one in the same picture: is it the same picture?
const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process'), fs = require('node:fs');
const APP = process.env.APP, out = process.argv[2], list = (process.argv[3] ?? '').split(',').filter(Boolean), port = Number(process.env.PORT ?? 4577), url = `http://127.0.0.1:${port}/`; fs.mkdirSync(out, { recursive: true });
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', '--outDir', process.env.DIST], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch(), T = { timeout: 90000 };
  const open = async (hash) => { const p = await (await br.newContext({ viewport: { width: 1100, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage(); await p.goto(`${url}#${hash}`); return p; };
  const ready = async (p, not) => { await p.waitForFunction((x) => { const s = document.querySelector('.an-stage'); return s?.dataset.state === 'ready' && s.dataset.mark && s.dataset.mark !== x; }, not, T); };
  const shot = async (p, name) => { await p.getByRole('button', { name: 'Look from the front again' }).click(); await p.waitForTimeout(2500); await p.waitForFunction(() => { const c = document.querySelector('.an-stage canvas'); return c.width >= c.clientWidth * Math.min(2, devicePixelRatio) - 2; }, undefined, T); await p.waitForTimeout(700); await p.locator('.an-stage canvas').first().screenshot({ path: `${out}/${name}.png` }); };
  try {
    const chain = await open('/animals'); await chain.waitForSelector('.an-card', T);
    for (const id of list) {
      const a = await open(`/animals?animal=${id}`); await ready(a); await shot(a, `${id}-alone`); await a.context().close();
      const was = await chain.locator('.an-stage').getAttribute('data-mark', { timeout: 500 }).catch(() => null);
      if (await chain.getByRole('button', { name: 'Another animal' }).count()) { await chain.getByRole('button', { name: 'Another animal' }).click(); }
      await chain.locator(`.an-card[data-id="${id}"]`).click(); await ready(chain, was);
      // back to the one before and forth again: these stay in the same picture
      if (was) { const m = await chain.locator('.an-stage').getAttribute('data-mark'); await chain.getByRole('button', { name: 'Undo', exact: true }).click(); await ready(chain, m); const n = await chain.locator('.an-stage').getAttribute('data-mark'); await chain.waitForTimeout(400); await chain.getByRole('button', { name: 'Redo', exact: true }).click(); await ready(chain, n); }
      await shot(chain, `${id}-after`); console.log(id);
    }
  } finally { await br.close(); srv.kill(); }
})();
