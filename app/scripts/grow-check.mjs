// Leaves "Watch it grow" in every way one can leave it, and looks whether anything is left behind: the address one went to must stay, and no
// dialog, history mark, drawing loop, video encoder or worker may live on. Then opens and closes it many times: the 3D view must still be there.
// Needs a build and Playwright with a browser. From app/: npm run build && node scripts/grow-check.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), port = Number(process.env.PORT ?? 4543), url = `http://127.0.0.1:${port}/`, SIM = '#/sim/fixture%3Asimple_doily';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const srv = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { cwd: APP, stdio: 'ignore' });
let br, bad = 0;
/** Counts what is alive. */
const count = () => {
  const c = window.__alive = { frames: 0, encoders: new Set(), workers: new Set(), made: 0 }, raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => { c.frames++; return raf(f); };
  const V = window.VideoEncoder; if (V) window.VideoEncoder = class extends V { constructor(i) { super(i); c.encoders.add(this); c.made++; } close() { c.encoders.delete(this); super.close(); } };
  const K = window.Worker; window.Worker = class extends K { constructor(...a) { super(...a); c.workers.add(this); } terminate() { c.workers.delete(this); super.terminate(); } };
};
const say = (ok, what, more) => { if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', what, ok ? '' : JSON.stringify(more)); };
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page0 = async () => { const p = await (await br.newContext({ viewport: { width: 900, height: 800 }, serviceWorkers: 'block' })).newPage(); await p.addInitScript(count); return p; };
  const begin = async (p, linked) => {
    await p.goto(`${url}${SIM}${linked ? '?grow=1' : ''}`);
    if (!linked) { await p.waitForSelector('.sim-stage[data-state="ready"]', { timeout: 90000 }); await p.getByRole('button', { name: /Watch it grow/ }).click(); }
    await p.waitForSelector('.film-view[data-ready]', { timeout: 90000 }); await p.waitForTimeout(400);
  };
  for (const mode of ['playing', 'saving a film', 'opened by a link']) for (const how of ['the address changes', 'a link is followed', 'the back button']) {
    const p = await page0();
    await p.goto(`${url}#/library`); await p.waitForTimeout(300);
    await begin(p, mode === 'opened by a link');
    if (mode === 'saving a film') { await p.getByRole('button', { name: 'Save a film' }).click(); await p.getByRole('button', { name: 'Make the film' }).click(); await p.waitForFunction(() => window.__alive.made > 0 && document.querySelector('.film-bar')?.value > 0.003, null, { timeout: 60000 }); }
    if (how === 'the back button') await p.goBack(); else await p.evaluate((h) => { if (h === 'the address changes') location.hash = '#/settings'; else { const a = document.createElement('a'); a.href = '#/settings'; document.body.append(a); a.click(); } }, how);
    await p.waitForTimeout(1500);
    const left = () => p.evaluate(() => ({ at: location.hash, dialogs: document.querySelectorAll('dialog[open]').length, marks: history.state?.overlays?.length ?? 0, frames: window.__alive.frames, encoders: window.__alive.encoders.size, workers: window.__alive.workers.size, view: document.querySelectorAll('.film-view').length }));
    const a = await left(); await p.waitForTimeout(1000); const b = await left();
    // (back closes the view and stays on the 3D page, where the solver of that view may be at work)
    const back = how === 'the back button', at = back ? SIM : '#/settings';
    say(b.at === at && !b.dialogs && !b.marks && !b.view && !b.encoders && (back || (b.frames === a.frames && !b.workers)), `${mode}, then ${how}`, { a, b });
    await p.context().close();
  }
  const p = await page0(); await begin(p, false);
  for (let k = 0; k < 24; k++) { await p.getByRole('button', { name: 'Close' }).click(); await p.waitForTimeout(150); await p.getByRole('button', { name: /Watch it grow/ }).click(); await p.waitForSelector('.film-view[data-ready]', { timeout: 60000 }); }
  await p.getByRole('button', { name: 'Close' }).click(); await p.waitForTimeout(500);
  const kind = await p.locator('.sim-stage').getAttribute('data-renderer');
  say(kind === 'webgl', 'opened and closed 25 times: the 3D view is still drawn in 3D', { kind });
} finally { await br?.close(); srv.kill(); }
process.exitCode = bad ? 1 : 0;
