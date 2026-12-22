// Contact sheets: the blocked pictures, worst first for each measure, 20 to a sheet.
//   cd app && npx tsx ../docs/audit/lace-cycles/sheet.ts <run> [measure | verdicts | all | list:id,id,...] [--top 20] [--layout] [--mark crossings]
// "list" with up to four pieces draws them twice as large; --mark names the stitches to mark there.
// Writes PNG files into out/runs/<run>/sheets/. Marks: black dots are pins, red dots the stitches the measure counted.
// --layout draws the flat layout the solve started from instead.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { OUT, fileOf, readRun, type Rec } from './measure';
import { FLAGS, flagsOf, headline, verdictFlag } from './flags';

const COLS = 5, W = 380, H = 380, CAP = 74;
const esc = (s: string) => s.replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' })[c]!);
function draw(run: string, r: Rec, x: number, y: number, mark: string | null, layout: boolean, w = W, h = H): string {
  const f = `${OUT}runs/${run}/pos/${fileOf(r.id)}.json`; let out = `<g transform="translate(${x},${y})"><rect width="${w - 6}" height="${h + CAP - 6}" fill="#fff" stroke="#bbb"/>`;
  const fl = flagsOf(r), cap = [r.id.length > 58 ? r.id.slice(0, 57) + '…' : r.id, `${r.shown ?? 'error'}${r.needed !== undefined && r.shown !== "can't judge" ? ` ${Math.round(r.needed * 100)} %` : ''} · ${r.expect} · ${r.nodes} st · ${mark ? headline(r, mark) : ''}`, r.error ? r.error : fl.length ? 'flags: ' + fl.join(', ') : 'no flags']; const last = cap.pop()!; cap.push(...(last.match(/.{1,62}(\s|$)/g) ?? [last]).slice(0, 2));
  cap.forEach((t, k) => { out += `<text x="8" y="${h + 8 + k * 16}" font-size="${k ? 12 : 13}" font-weight="${k ? 400 : 700}" fill="${k >= 2 && fl.length ? '#b00' : '#222'}">${esc(t)}</text>`; });
  if (existsSync(f)) {
    const d = JSON.parse(readFileSync(f, 'utf8')), X: (number | null)[] = layout ? d.P : d.X; let a = 1e9, b = -1e9, c = 1e9, e = -1e9;
    for (let i = 0; i < X.length; i += 2) if (X[i] !== null) { a = Math.min(a, X[i]!); b = Math.max(b, X[i]!); c = Math.min(c, X[i + 1]!); e = Math.max(e, X[i + 1]!); }
    const S = Math.min((w - 30) / (b - a || 1), (h - 30) / (e - c || 1)), ox = (w - 6 - S * (b - a)) / 2, oy = (h - 6 - S * (e - c)) / 2, px = (i: number) => (ox + (X[2 * i]! - a) * S).toFixed(1), py = (i: number) => (oy + (e - X[2 * i + 1]!) * S).toFixed(1);
    const thin = Math.max(0.35, Math.min(1.6, (S * Math.sqrt(((b - a) * (e - c)) / (X.length / 2))) / 5)), path = new Map<string, string>();
    for (let q = 0; q < d.links.length; q += 3) { const [i, j, k] = [d.links[q], d.links[q + 1], d.links[q + 2]]; if (X[2 * i] === null || X[2 * j] === null) continue; const col = k === 0 ? `hsl(${(d.round[Math.max(i, j)] * 67) % 360} 75% 38%)` : '#9a9a9a'; path.set(col, (path.get(col) ?? '') + `M${px(i)} ${py(i)}L${px(j)} ${py(j)}`); }
    for (const [col, p] of [...path].sort((p) => (p[0] === '#9a9a9a' ? -1 : 1))) out += `<path d="${p}" stroke="${col}" stroke-width="${col === '#9a9a9a' ? thin * 0.7 : thin * 1.3}" fill="none"/>`;
    if (mark && d.marks[mark]) for (const i of (d.marks[mark] as number[]).slice(0, 400)) if (X[2 * i] !== null) out += `<circle cx="${px(i)}" cy="${py(i)}" r="${1.6 + thin}" fill="#e00" fill-opacity=".6"/>`;
    for (const i of d.pins) if (X[2 * i] !== null) out += `<circle cx="${px(i)}" cy="${py(i)}" r="2.6" fill="#000"/>`;
  }
  return out + '</g>';
}

export async function render(file: string, body: string, w: number, h: number) {
  const { chromium } = createRequire(new URL('../../../app/package.json', import.meta.url))('playwright'), br = await chromium.launch(), pg = await br.newPage({ viewport: { width: Math.ceil(w), height: Math.ceil(h) } });
  await pg.setContent(`<body style="margin:0;background:#eee"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="sans-serif">${body}</svg></body>`); await pg.screenshot({ path: file }); await br.close();
}
async function sheet(run: string, name: string, title: string, rs: Rec[], mark: string | null, layout: boolean, big = 1) {
  const W = 380 * big, H = 380 * big; if (!rs.length) return; const cols = Math.min(COLS, rs.length), n = Math.ceil(rs.length / cols), dir = `${OUT}runs/${run}/sheets`; mkdirSync(dir, { recursive: true });
  let s = `<text x="8" y="22" font-size="18" font-weight="700">${esc(title)}</text>`; rs.forEach((r, k) => { s += draw(run, r, 4 + (k % cols) * W, 34 + Math.floor(k / cols) * (H + CAP), mark, layout, W, H); });
  await render(`${dir}/${name}.png`, s, cols * W + 6, n * (H + CAP) + 38); console.log(`${dir.slice(OUT.length - 4)}/${name}.png`, rs.length);
}

if (process.argv[1]?.endsWith('sheet.ts')) void (async () => {
  const args = process.argv.slice(2), take = (k: string) => { const i = args.indexOf('--' + k); return i < 0 ? null : args.splice(i, 2)[1]; }, top = Number(take('top') ?? 20), mark = take('mark'), li = args.indexOf('--layout'), layout = li >= 0; if (layout) args.splice(li, 1);
  const [run, what = 'all'] = args, rs = readRun(run); if (!rs.length) { console.error('no results for run', run); process.exit(1); }
  if (what.startsWith('list:')) { const ids = what.slice(5).split(','); const v = ids.flatMap((i) => rs.filter((r) => r.id.includes(i))).slice(0, 40); await sheet(run, 'list' + (layout ? '-layout' : ''), run, v, mark, layout, v.length <= 4 ? 2 : 1); return; }
  if (what === 'verdicts' || what === 'all') {
    // 1: words that contradict what the piece is; then the ones that could not be judged or not solved
    const odd = rs.filter((r) => verdictFlag(r)), cant = rs.filter((r) => !r.error && !verdictFlag(r) && !['FLAT', 'FIRM', 'NO'].includes(r.shown!));
    await sheet(run, 'verdicts-contradict', `${run}: the words contradict the piece (flat ones read NO, full ones read flat)`, odd.slice(0, top), null, layout);
    for (let k = 0; k * 20 < cant.length; k++) await sheet(run, `verdicts-cannot-judge${k ? k + 1 : ''}`, `${run}: can't judge, not judged, no layout`, cant.slice(k * 20, k * 20 + 20), null, layout);
  }
  if (what === 'everything') { const s = [...rs].sort((a, b) => a.family.localeCompare(b.family)); for (let k = 0; k * 20 < s.length; k++) await sheet(run, `all-${String(k + 1).padStart(2, '0')}`, `${run}: every piece, by family, ${k + 1}`, s.slice(k * 20, k * 20 + 20), null, layout); return; }
  for (const f of FLAGS) if (what === 'all' || what === f.key) { const v = rs.filter((r) => r.m && f.value(r) !== null).sort((a, b) => f.value(b)! - f.value(a)!).slice(0, top).filter((r) => f.value(r)! > 0); await sheet(run, f.key, `${run}: worst first by ${f.label} (flag at ${f.limit})`, v, f.mark ?? null, layout); }
})();
