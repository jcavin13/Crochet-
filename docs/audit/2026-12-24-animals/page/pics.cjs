// The pictures for the owner, at double density.
const { chromium } = require('/opt/node22/lib/node_modules/playwright'), { spawn } = require('node:child_process');
const APP = process.env.APP, out = process.argv[2], only = process.argv.slice(3), port = Number(process.env.PORT ?? 4572), url = `http://127.0.0.1:${port}/`;
(async () => {
  const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { cwd: APP, stdio: 'ignore' });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(url)).ok) break; } catch { } await new Promise((r) => setTimeout(r, 200)); }
  const br = await chromium.launch(), T = { timeout: 90000 };
  const open = async (w, h, hash, scale = 2) => { const touch = w < 700, p = await (await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: touch, isMobile: touch })).newPage(); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); await p.goto(`${url}#${hash}`); return p; };
  const ready = async (p) => { await p.waitForFunction(() => { const s = document.querySelector('.an-stage'); return s?.dataset.state === 'ready' && s.dataset.mark; }, undefined, T); await p.waitForTimeout(3500); };
  const tab = (p, n) => p.getByRole('tab', { name: n, exact: true }).click(), pick = async (p, n) => { await p.locator('.an-panel').getByRole('radio', { name: n, exact: true }).first().click(); await p.waitForTimeout(400); }, chip = async (p, n) => { await p.locator('.an-panel').getByRole('button', { name: n, exact: true }).click(); await p.waitForTimeout(400); };
  const jobs = {
    start: async () => { const p = await open(1440, 900, '/animals'); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/1-start.png` }); },
    bunny: async () => { const p = await open(1440, 900, '/animals?animal=bunny'); await ready(p); await tab(p, 'Face'); await pick(p, 'Hanging'); await tab(p, 'Colours'); await pick(p, 'Lavender'); await tab(p, 'Extras'); await chip(p, 'Belly patch'); await tab(p, 'Face'); await ready(p); await p.screenshot({ path: `${out}/2-bunny-hanging-ears.png` }); },
    dragon: async () => { const p = await open(1440, 900, '/animals?animal=dragon'); await ready(p); await p.getByRole('button', { name: 'Turn it to the right' }).click(); await tab(p, 'Colours'); await pick(p, 'Night blue'); await ready(p); await p.screenshot({ path: `${out}/3-dragon-night-blue.png` }); },
    dog: async () => { const p = await open(1440, 900, '/animals?animal=dog'); await ready(p); await tab(p, 'Body'); await pick(p, 'On four legs'); await tab(p, 'Limbs'); await pick(p, 'Bushy'); await tab(p, 'Colours'); await pick(p, 'White and brown'); await tab(p, 'Limbs'); await ready(p); await p.screenshot({ path: `${out}/4-dog-on-four-legs.png` }); },
    phone1: async () => { const p = await open(390, 844, '/animals', 3); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/5-phone-start.png` }); },
    phone2: async () => { const p = await open(390, 844, '/animals?animal=frog', 3); await ready(p); await p.evaluate(() => window.scrollTo(0, 500)); await tab(p, 'Colours'); await pick(p, 'Tropical blue'); await ready(p); await p.screenshot({ path: `${out}/6-phone-frog.png` }); },
    surprise: async () => { const p = await open(1100, 1000, '/animals', 2); await p.waitForTimeout(800); await p.getByRole('button', { name: 'Surprise me' }).first().click(); for (let k = 1; k <= 12; k++) { if (k > 1) { const m = await p.locator('.an-stage').getAttribute('data-mark'); await p.getByRole('button', { name: 'Surprise me' }).first().click(); await p.waitForFunction((x) => { const s = document.querySelector('.an-stage'); return s.dataset.state === 'ready' && s.dataset.mark !== x; }, m, T); } await ready(p); await p.locator('.an-stage canvas').first().screenshot({ path: `${out}/s-${k}.png` }); console.log(k, await p.locator('.ht-hat__name').innerText(), await p.locator('.an-seed').innerText()); } },
    compare: async () => {
      for (const [name, animal, t, act, what] of [['duck', 'duck', 'Limbs', pick, 'Round and stuffed'], ['penguin', 'penguin', 'Limbs', pick, 'Round and stuffed'], ['dragon', 'dragon', 'Extras', pick, 'Small'], ['whale', 'whale', 'Extras', chip, 'Water spout']]) {
        const p = await open(1100, 1000, `/animals?animal=${animal}`); await ready(p); await p.locator('.an-stage canvas').first().screenshot({ path: `${out}/c-${name}-new.png` }); await tab(p, t); await act(p, what); await ready(p); await p.locator('.an-stage canvas').first().screenshot({ path: `${out}/c-${name}-old.png` }); await p.context().close(); console.log(name);
      }
      for (const [k, set] of [['brown', null], ['cream', 'Cream face'], ['black', 'Black face'], ['grey', 'Grey wool']]) { const p = await open(1100, 1000, '/animals?animal=sheep'); await ready(p); if (set) { await tab(p, 'Colours'); await pick(p, set); await ready(p); } await p.locator('.an-stage canvas').first().screenshot({ path: `${out}/c-sheep-${k}.png` }); await p.context().close(); }
    },
  };
  try { for (const [k, f] of Object.entries(jobs)) if (!only.length || only.includes(k)) { await f(); console.log('ok', k); } } finally { await br.close(); srv.kill(); }
})();
