// The painting room in a real browser, with a finger: it opens by the button and by a tap on the picture; Done, Escape and the phone's back
// button leave it, a reload too, and nothing is lost by any of them; a stroke is on the piece and in the pattern; Undo works across the door.
// (The tests of this folder run without a page.) Needs a served build and Playwright with a browser:
//   npm run build && npx vite preview --port 4600 &   then   node src/features/pixel/room.check.mjs http://127.0.0.1:4600/
import { createRequire } from 'node:module';

const url = process.argv[2] ?? 'http://127.0.0.1:4600/', { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
let bad = 0;
const ok = (what, is) => { console.log(is ? 'ok  ' : 'BAD ', what); if (!is) bad++; };
const br = await chromium.launch();
try {
  const page = await (await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' })).newPage(), wrong = [];
  page.on('pageerror', (e) => wrong.push(e.message));
  const cdp = await page.context().newCDPSession(page), wait = (ms = 350) => page.waitForTimeout(ms);
  const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const cells = () => page.evaluate(() => [...(document.querySelector('.px-canvas-svg') ?? document.querySelector('.px-still')).querySelectorAll('g > rect')].map((r) => r.getAttribute('fill')).join());
  const middle = async (row, col) => { const b = await page.locator('.px-canvas-svg g > rect').nth(row * 18 + col).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const stroke = async (row, lift = true) => { const a = await middle(row, 3), b = await middle(row, 14); await touch('touchStart', a); for (let i = 1; i <= 8; i++) await touch('touchMove', [a[0] + ((b[0] - a[0]) * i) / 8, a[1]]); if (lift) await touch('touchEnd'); await wait(150); };
  const open = async () => { await page.locator('.px-paint').tap(); await page.waitForSelector('.px-room[open]'); await wait(); }, inRoom = async () => (await page.locator('.px-room').count()) === 1;
  const pattern = async () => { await page.getByRole('tab', { name: 'Pattern' }).click(); const t = await page.locator('.ptr').innerText(); await page.getByRole('tab', { name: 'Change it' }).click(); await page.evaluate(() => scrollTo(0, 0)); await wait(); return t; };
  const undo = async () => { await page.locator('.ds-tools').getByRole('button', { name: 'Undo' }).tap(); await wait(150); };

  await page.goto(`${url}#/pixel`); await page.waitForSelector('.px-still'); await wait(600);
  const first = await cells(), firstText = await pattern();
  await page.touchscreen.tap(195, 330); await wait(); ok('a tap on the picture opens the room', await inRoom());
  await stroke(9); const one = await cells(); ok('a stroke paints', one !== first); ok('and does not scroll the page', (await page.evaluate(() => scrollY)) === 0);
  await page.getByRole('button', { name: 'Done' }).tap(); await wait(); ok('Done leaves', !(await inRoom())); ok('the stroke is on the piece', (await cells()) === one); ok('and in the pattern', (await pattern()) !== firstText);
  await undo(); ok('Undo on the page takes it back', (await cells()) === first); await page.locator('.ds-tools').getByRole('button', { name: 'Redo' }).tap(); await wait(150);
  await open(); await page.keyboard.press('Escape'); await wait(); ok('Escape leaves', !(await inRoom()));
  await open(); await stroke(13); const two = await cells(); await page.goBack(); await wait(); ok('back leaves the room and not the page', !(await inRoom()) && page.url().endsWith('#/pixel')); ok('and keeps the stroke', (await cells()) === two);
  await open(); await stroke(5, false); const three = await cells(); await page.goBack(); await wait(); await touch('touchEnd').catch(() => {}); ok('back in the middle of a stroke keeps it', three !== two && (await cells()) === three); await undo(); ok('as one step for Undo', (await cells()) === two);
  await open(); await stroke(4); const four = await cells(); await page.setViewportSize({ width: 844, height: 390 }); await wait(); ok('turning the phone keeps the room and the picture', (await inRoom()) && (await cells()) === four); await page.setViewportSize({ width: 390, height: 844 }); await wait();
  await page.reload(); await page.waitForSelector('.px-still'); await wait(600); ok('a reload keeps the picture', (await cells()) === four);
  await page.getByRole('button', { name: 'Round', exact: true }).tap(); await wait(); await page.getByRole('button', { name: 'Flat', exact: true }).tap(); await wait(); ok('Round and back brings the same picture', (await cells()) === four);
  await page.locator('.ds-card', { hasText: 'Sea Glass' }).first().tap(); await wait(250); await open();
  ok('a message of the app can be read in the room', await page.evaluate(() => { const m = document.querySelector('.px-room .ui-toast'), b = m?.getBoundingClientRect(); return !!b && b.top > 40 && m.contains(document.elementFromPoint(b.left + 20, b.top + b.height / 2)); }));
  ok(`no errors on the page ${wrong.join(' ')}`, !wrong.length);
} finally { await br.close(); }
process.exit(bad ? 1 : 0);
