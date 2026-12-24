// Stuffed shapes the way they are written by the thousand, without a single stitch count: random numbers of
// stitches, random growth, and for every round one of the many ways to say "2 sc, inc, all the way round".
// The stitches of every round are known, so the reading can be checked round by round.
//   cd app && npx tsx --tsconfig tsconfig.json ../docs/audit/2026-12-24-paste/balls.mts [how many] [seed] [-v] [--lines]
//   --lines: without round numbers too, one round to a line, under a heading, with "6 rounds even" and notes in between
import { join } from 'node:path';
const { readPattern } = await import(join(process.cwd(), 'src/core/paste/read.ts'));
const args = process.argv.slice(2).filter((x) => !x.startsWith('-'));
const many = parseInt(args[0] ?? '500', 10), loud = process.argv.includes('-v'), bare = process.argv.includes('--lines');
let seed = parseInt(args[1] ?? '1', 10) * 7919 + 13;
const r = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T,>(...x: T[]): T => x[Math.floor(r() * x.length)];
const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));

const tally = { right: 0, asked: 0, said: 0, wrong: 0 };
let quiet = 0;
for (let k = 0; k < many; k++) {
  const base = int(5, 9), st = pick('sc', 'sc', 'sc', 'sc', 'hdc', 'dc');
  const sep = pick(', ', ', ', ', ', '; ', ' and ', ' then ', ', then ');
  const label = bare ? () => '' : pick((a: string) => `Rnd ${a}: `, (a: string) => `R${a}: `, (a: string) => `Rd ${a}. `, (a: string) => `Round ${a} - `, (a: string) => `${a}. `, (a: string) => `${a}) `);
  const incr = pick('inc', 'inc', `2 ${st} in next st`, 'inc 1', '1 inc', 'inc in next st'), decr = pick('dec', st === 'sc' ? 'sc2tog' : `${st}2tog`, 'dec 1', '1 dec', st === 'sc' ? 'invdec' : 'dec');
  const plain = pick((n: number) => `${st} ${n}`, (n: number) => `${n} ${st}`, (n: number) => (n === 1 ? `${st} in next st` : `${st} in next ${n} sts`), (n: number) => `${st} in ${n}`, (n: number) => (n === 1 ? `1 ${st}` : `1 ${st} in each of next ${n} sts`));
  const tail = pick(' around', ' around', ', around', ' to end', ' all the way around', ', repeat around', ', rep', ', repeat', ' repeat to end', ', rep to end', 'x', ' all around');
  const bracket = r() < 0.25 ? pick(['(', ')'], ['[', ']'], ['*', '*']) : ['', ''];
  const order = pick('last', 'last', 'last', 'first', 'middle');
  const each = pick(`${st} in each st around`, `${st} in each st`, `${st} around`, `1 ${st} in each st`, `${st} in every st`);
  const turn = (n: number, w: string): string => {
    if (n === 0) return pick(`${w} around`, `${w === incr && /in next/.test(incr) ? `2 ${st} in each st` : w} around`.replace(/1 around/, 'around').replace(/1 (inc|dec)/, '$1'));
    const list = order === 'first' ? [w, plain(n)] : order === 'middle' && n >= 2 ? [plain(Math.floor(n / 2)), w, plain(n - Math.floor(n / 2))] : [plain(n), w];
    const body = `${bracket[0]}${list.join(sep)}${bracket[1]}`;
    return tail === 'x' ? `${body} x${base}` : `${body}${bracket[0] ? tail.replace(/^, (?=around)/, ' ') : tail}`;
  };
  const lines: string[] = [], want: number[] = [];
  let no = 1, n = base;
  const put = (text: string, rows = 1) => { lines.push(`${label(rows > 1 ? `${no}-${no + rows - 1}` : `${no}`)}${text}`); for (let q = 0; q < rows; q++) want.push(n); no += rows; };
  put(pick(`${base} ${st} in magic ring`, `magic ring, ${base} ${st}`, `MR, ${base} ${st}`));
  const up = int(2, 5);
  let gap = 0;
  for (let q = 1; q <= up; q++) { n = base * (q + 1); put(q === 1 ? pick(`2 ${st} in each st`, 'inc around', `2 ${st} in each st around`) : turn(q - 1, incr)); if (q > 1 && r() < 0.15) put(each); gap = q; }
  const evens = int(2, 9);
  if (bare) { lines.push(pick(`${evens} rounds even`, `${evens} rnds even`, `sc even for ${evens} rounds`, `${evens} rounds of sc`, `work even for ${evens} rounds`, `${evens} rounds straight`).replace(/\bsc\b/, st)); for (let q = 0; q < evens; q++) want.push(n); no += evens; } else put(each, evens);
  if (bare && r() < 0.3) lines.push(pick('place the eyes between rounds 4 and 5', 'Put the eyes in now.', 'stuff', 'start to stuff here'));
  const down = int(0, gap);
  for (let q = gap; q > gap - down; q--) { n = base * q; put(turn(q - 1, decr)); if (r() < 0.2) put(each); if (r() < 0.15) lines.push(pick('Stuff.', 'Add eyes.', 'Start stuffing.')); }
  lines.push(pick('Fasten off.', 'FO', 'Cut yarn and close the hole.', 'Leave a tail for sewing.'));
  if (bare) lines.unshift(...pick(['Teddy', 'HEAD (brown)'], ['Head'], ['Little toy', '', 'BODY'], ['Round toy']));
  const text = lines.join(bare && r() < 0.15 ? '\n\n' : '\n');
  const res = readPattern(text);
  const got: number[] = [];
  for (const c of res.counts) { const l = res.text.split('\n')[c.line - 1]; const m = /^Rnds? (\d+)(?:-(\d+))?/.exec(l); if (!m) continue; for (let q = +m[1]; q <= +(m[2] ?? m[1]); q++) got.push(parseInt(c.count, 10)); }
  const same = got.join() === want.join();
  const open = res.questions.filter((q: { id: string; answered: boolean }) => q.id !== 'terms' && !q.answered).length;
  const told = res.read < res.total || res.remarks.some((m: { kind: string }) => m.kind === 'count');
  const out = same ? 'right' : open ? 'asked' : told ? 'said' : 'wrong';
  tally[out]++;
  if (same && !open) quiet++;
  if (loud && out !== 'right') console.log(`\n${out}\n${text.replace(/^/gm, '   | ')}\n${res.text.split('\n').filter((l: string) => /^(Rnd|#)/.test(l)).join('\n').replace(/^/gm, '   > ')}\n   want ${want.join(' ')}\n   got  ${got.join(' ')}\n${res.questions.map((q: { ask: string; taken: string; why: string }) => `   ? ${q.ask} ${q.taken} (${q.why})`).join('\n')}\n${res.lines.filter((l: { status: string }) => l.status === 'not understood').map((l: { text: string; why?: string }) => `   ! ${l.text} -> ${l.why}`).join('\n')}`);
}
console.log(`${many} shapes without a ${bare ? 'count or a round number' : 'count'}: right ${tally.right} (${quiet} without a question), asked ${tally.asked}, said so ${tally.said}, WRONG WITHOUT ASKING ${tally.wrong}`);
