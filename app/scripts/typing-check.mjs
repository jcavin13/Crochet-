// Typing into a built-in example at machine speed loses nothing, checked in a real browser:
//   npm run build && npm run typing:check          (or: node scripts/typing-check.mjs <built dir>)
// The first keystroke copies the example into My patterns; the ones after it must land in that same
// copy, in order and where the caret is, whether typed at the end or in the middle of the text.
import { createReadStream, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DIST = resolve(process.argv[2] ?? fileURLToPath(new URL('../dist', import.meta.url)));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const TYPED = '# abcdefghijklmnopqrstuvwxyz 0123456789';

async function main() {
  if (!existsSync(`${DIST}/index.html`)) throw new Error(`${DIST} not found: run \`npm run build\` first`);
  // the build uses a relative base: serve it under the project's path, as GitHub Pages does
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = join(DIST, path.replace(/^\/Crochet-\//, '/').replace(/\/$/, '/index.html'));
    if (!path.startsWith('/Crochet-/') || !file.startsWith(DIST) || !existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/Crochet-/`;
  const browser = await chromium.launch();
  const failures = [];
  try {
    for (const where of ['end', 'middle']) {
      for (const route of ['editor/fixture%3Asimple_doily', 'editor']) {
        // a new context each time: an empty library
        const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, serviceWorkers: 'block' });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => failures.push(`pageerror: ${e.message}`));
        await page.goto(`${url}#/${route}`, { waitUntil: 'load' });
        await page.waitForSelector('textarea.ed-input');
        const start = await page.$eval('textarea.ed-input', (el, w) => {
          const at = w === 'end' ? el.value.length : el.value.indexOf('\n') + 1;
          el.focus();
          el.setSelectionRange(at, at);
          return { text: el.value, at };
        }, where);
        await page.keyboard.type(TYPED); // no delay between keys
        await page.waitForTimeout(900); // the route change and the debounced save
        const got = await page.$eval('textarea.ed-input', (el) => ({ text: el.value, at: el.selectionStart, focused: document.activeElement === el }));
        const want = start.text.slice(0, start.at) + TYPED + start.text.slice(start.at);
        const copies = await page.evaluate(() => new Promise((ok, no) => {
          const open = indexedDB.open('crochet-patterns');
          open.onerror = () => no(open.error);
          open.onsuccess = () => {
            const all = open.result.transaction('kv').objectStore('kv').getAll();
            all.onsuccess = () => ok(all.result.map((r) => r.text));
            all.onerror = () => no(all.error);
          };
        }));
        const name = `${route}, typing at the ${where}`;
        const bad = [];
        if (got.text !== want) bad.push(`the text shown is not what was typed (${JSON.stringify(got.text.slice(Math.max(0, start.at - 5), start.at + 50))})`);
        if (got.at !== start.at + TYPED.length) bad.push(`the caret is at ${got.at}, not ${start.at + TYPED.length}`);
        if (!got.focused) bad.push('the text box lost the focus');
        if (copies.length !== 1) bad.push(`${copies.length} copies in My patterns, not 1`);
        else if (!copies[0].endsWith(want)) bad.push('the saved copy is not what was typed');
        // the example itself is untouched when opened again
        await page.evaluate(() => { location.hash = '#/editor/fixture%3Asimple_doily'; });
        await page.waitForTimeout(400);
        if (await page.$eval('textarea.ed-input', (el) => el.value) !== start.text) bad.push('the example, opened again, does not show its own text');
        console.log(`${bad.length ? 'FAIL' : 'ok  '} ${name}${bad.map((b) => `\n       ${b}`).join('')}`);
        failures.push(...bad.map((b) => `${name}: ${b}`));
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) { console.error(`${failures.length} problems`); process.exitCode = 1; } else console.log('no keystroke lost');
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
