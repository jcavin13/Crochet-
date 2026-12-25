// The reader of pasted patterns: the practice set, a sample of the app's own patterns written loosely
// by the messer, and what must never happen (a line that disappears, a guess nobody is told of).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { cleanText } from './clean';
import { wantsReading } from './offer';
import { isPasted, readPattern } from './index';
import { measure } from './measure';
import { mess, NoLooseWords } from './messer';

const here = fileURLToPath(new URL('.', import.meta.url));
const set = (name: string) => readdirSync(join(here, 'testdata', name)).filter((f) => f.endsWith('.txt')).sort().map((f) => {
  const [head, rest] = readFileSync(join(here, 'testdata', name, f), 'utf8').split(/^---- pasted\n/m);
  const [pasted, means] = rest.split(/^---- means\n/m);
  return { name: f.replace('.txt', ''), kind: /^kind:\s*(.*)$/m.exec(head)![1], pasted, means, rows: Number(/^rows:\s*(\d+)/m.exec(head)?.[1]) || undefined };
});
const rounds = (text: string) => readPattern(text).text.split('\n').filter((l) => /^(?:Rnds?|Rows?|Foundation)\b/.test(l));

describe('patterns written the way people write them', () => {
  // known not to be read whole, or to need an answer; they say so
  const known: Record<string, string> = { '54-heart-keychain': 'asked', '74-lace-strip': 'said', '96-snake': 'said', '119-blanket-corner-chat': 'said', '134-worry-worm': 'asked', '152-heart-applique': 'asked' };
  for (const p of set('practice')) it(`${p.name} (${p.kind})`, () => {
    const m = measure(p.pasted, p.means, p.rows ? { rows: p.rows } : {});
    expect(m.outcome).toBe(known[p.name] ?? 'right');
  });
  it('the set covers every kind, and the holdout is whole', () => {
    expect(new Set(set('practice').map((p) => p.kind)).size).toBeGreaterThanOrEqual(11);
    expect(set('holdout')).toHaveLength(20);
    for (const p of set('holdout')) expect(compilePattern(p.means).pattern, p.name).toBeTruthy();
  });
});

describe('nothing disappears', () => {
  it('every line of every text is accounted for: read, left out with a reason, kept as a note, or said not to be understood', () => {
    for (const p of [...set('practice'), ...set('holdout')]) {
      const r = readPattern(p.pasted);
      expect(r.lines).toHaveLength(cleanText(p.pasted).length);
      const n = r.text.split('\n').length;
      for (const l of r.lines) {
        if (l.status === 'blank') { expect(l.text.trim(), p.name).toBe(''); continue; }
        expect(l.to.length > 0 || !!l.why, `${p.name}: ${l.text}`).toBe(true);
        for (const t of l.to) expect(t <= n && t >= 1).toBe(true);
      }
    }
  });
  it('what is not understood stands in the new text as it was written, at its place, and the rounds behind it wait', () => {
    const r = readPattern('Rnd 1: 6 sc in magic ring (6)\nRnd 2: florble twice in every stitch\nRnd 3: sc in each st around (12)\n');
    expect(r.text).toContain('# Not read: Rnd 2: florble twice in every stitch');
    expect(r.text).toContain('# Waiting: Rnd 3: sc in each st around (12)');
    expect(r.lines.map((l) => l.status)).toEqual(['read', 'not understood', 'waiting', 'blank']);
    expect([r.read, r.total]).toEqual([1, 3]);
    expect(compilePattern(r.text).pattern!.graph.rounds).toHaveLength(1);
  });
  it('words nobody expects in the middle of a round are kept and said', () => {
    const r = readPattern('Rnd 1: 6 sc in magic ring\nRnd 2: sc in next st, wiggle the dangle, 2 sc in next st, repeat around');
    expect(r.text).toContain('# wiggle the dangle');
    expect(r.remarks.some((m) => m.text.includes('wiggle the dangle'))).toBe(true);
  });
  it('strange input ends in words, not in an exception', () => {
    for (const t of ['', '\n\n', '((((', '*'.repeat(400), 'Rnd 1:', 'Rnd 0: 6 sc', 'Row 99999: sc', '\u0000\ufeff', 'R1 R2 R3', '1. 2. 3.', 'x '.repeat(5000), 'Rnd 1: 99999999 sc in MR', 'ch 1000000, sc in 2nd ch from hook and in each ch across']) {
      const r = readPattern(t);
      expect(r.lines.length).toBeGreaterThan(0);
    }
  });
});

describe('questions and counts', () => {
  it('the count chooses between two readings, and it is said', () => {
    const r = readPattern('Rnd 1: Ch 3, 11 dc in magic ring, join (12)');
    expect(rounds('Rnd 1: Ch 3, 11 dc in magic ring, join (12)')).toEqual(['Rnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)']);
    expect(r.questions.filter((q) => q.id !== 'terms')).toHaveLength(0);
    expect(r.remarks.some((m) => m.kind === 'settled' && /chain of 3/.test(m.text))).toBe(true);
    expect(rounds('Rnd 1: Ch 3, 12 dc in magic ring, join (12)')).toEqual(['Rnd 1: mr, ch 3 (does not count as st), 12 dc in ring, join. (12)']);
  });
  it('without a count it asks, and the answer is used', () => {
    const t = 'Rnd 1: Ch 3, 11 dc in magic ring, join';
    const q = readPattern(t).questions.find((x) => x.kind === 'chain')!;
    expect(q.answered).toBe(false);
    expect(q.options.length).toBe(2);
    const other = q.options.find((o) => o.id !== q.taken)!;
    const r = readPattern(t, { answers: { [q.id]: other.id } });
    expect(r.questions.find((x) => x.id === q.id)).toMatchObject({ answered: true, taken: other.id });
    expect(r.text).not.toBe(readPattern(t).text);
  });
  it('a count that fits no reading is said, and the pattern is not bent to it', () => {
    const r = readPattern('Rnd 1: 6 sc in magic ring (6)\nRnd 2: 2 sc in each st around (14)');
    expect(r.text).toContain('Rnd 2: 2 sc in each st around. (12)');
    expect(r.remarks.find((m) => m.kind === 'count')!.text).toBe('Worked as written this round makes 12 stitches; the pattern says 14.');
  });
  it('things counted by name are held against the repeats', () => {
    const t = (n: number) => readPattern(`Rnd 1: 8 sc in magic ring, join (8)\nRnd 2: *Ch 4, 2 tr in same st, ch 4, sl st in same st, sl st in next st; rep from * around (${n} petals)`);
    expect(t(8).remarks.filter((m) => m.kind === 'count')).toHaveLength(0);
    expect(t(9).remarks.filter((m) => m.kind === 'count')).toHaveLength(1);
  });
  it('"rep from * twice" closes a round of four, is asked once for all rounds, and one answer turns all of them', () => {
    const t = 'Ch 4, join.\nRnd 1: Ch 3, 2 dc in ring, *ch 2, 3 dc in ring; rep from * twice, ch 2, join.\nRnd 2: Sl st to corner sp, ch 3, (2 dc, ch 2, 3 dc) in same sp, *ch 1, (3 dc, ch 2, 3 dc) in next sp; rep from * twice, ch 1, join.';
    const r = readPattern(t);
    expect(r.text.match(/\* x3/g)).toHaveLength(2);
    const qs = r.questions.filter((q) => q.kind === 'repeat');
    expect(qs).toHaveLength(1);
    const back = readPattern(t, { answers: { [qs[0].id]: 'all' } });
    expect(back.text.match(/\* x2/g)).toHaveLength(2);
  });
  it('asks how many rows and how many chains, with a number to start from', () => {
    const r = readPattern('Ch a multiple of 4 + 2.\nRow 1: sc in 2nd ch from hook and in each ch across.\nRow 2: ch 1, turn, sc in each st across.\nRepeat Row 2 until piece measures 20 cm.');
    const [ch, rows] = [r.questions.find((q) => q.id.startsWith('chains'))!, r.questions.find((q) => q.kind === 'rows')!];
    expect((+ch.taken - 2) % 4).toBe(0);
    expect(rows.number).toMatchObject({ unit: 'rows' });
    expect(readPattern('Ch 11.\nRow 1: sc in 2nd ch from hook and in each ch across.\nRow 2: ch 1, turn, sc in each st across.\nRepeat Row 2 until piece measures 20 cm.', { answers: { [`rows:4`]: '9' } }).text).toMatch(/Rows 2-9:/);
  });
  it('more rows than the app can hold: as many as fit, and it says so; it does not hang', () => {
    const a = performance.now();
    const r = readPattern('Row 1: Ch 200, sc in 2nd ch from hook and across\nRow 2: ch 1, turn, sc in each st across\nRepeat row 2 until 1000 rows');
    expect(performance.now() - a).toBeLessThan(20_000);
    expect(r.ok).toBe(true);
    expect(r.text).toMatch(/Rows 2-2\d\d: ch 1, sc in each st across\./);
    expect(r.remarks.find((m) => m.kind === 'count')!.text).toMatch(/bigger than the app can hold \(50,000 stitches\)\. 2\d\d rows are shown/);
  });
  it('US or UK from the words, asked when it stays open', () => {
    expect(readPattern('Rnd 1: ch 3, 11 tr in magic ring, ss to top of ch\nRnd 2: 1 dc in each st, miss none').terms).toBe('UK');
    expect(readPattern('Rnd 1: 6 sc in magic ring').terms).toBe('US');
    const open = readPattern('Ch 4, join.\nRnd 1: 12 dc in ring, join.');
    expect(open.questions[0]).toMatchObject({ id: 'terms' });
    expect(readPattern('Ch 4, join.\nRnd 1: 12 dc in ring, join.', { answers: { terms: 'UK' } }).terms).toBe('UK');
  });
});

describe('a list before "around", "to end", "across", "rep"', () => {
  const R18 = 'Rnd 1: 6 sc in MR\nRnd 2: 2 sc in each st around\nRnd 3: *sc in next st, 2 sc in next st* 6 times\n';
  const R24 = `${R18}Rnd 4: *sc in next 2 sts, 2 sc in next st* 6 times\n`;
  const grow = ['sc 2, inc', '2 sc, inc', 'sc in next 2 sts, 2 sc in next st', 'sc, sc, inc', 'inc, sc 2', 'sc in 2, inc in 1', '1 sc in each of next 2 sts, 2 sc in next st', 'sc 1 inc 1 sc 1'];
  const shrink = ['sc 2, sc2tog', '2 sc, dec', 'dec, sc 2', 'sc in next 2 sts, dec', 'sc 1, dec, sc 1'];
  const tails = [' around', ', around', ' to end', ' all the way around', ' repeat around', ', rep around', ', repeat', ' x6', ' 6 times', ', repeat 6 times'];
  const last = (t: string) => { const r = readPattern(t); return { n: +(/\d+/.exec(r.counts.at(-1)?.count ?? '')?.[0] ?? 0), check: r.counts.at(-1)?.check, asked: r.questions.filter((q) => q.id !== 'terms').length, all: r.read === r.total }; };
  for (const tail of tails) it(`…${tail}: the whole list, with a printed number and without`, () => {
    for (const [below, lists, want] of [[R18, grow, 24], [R24, shrink, 18]] as const) for (const l of lists) {
      const no = below.split('\n').length;
      expect(last(`${below}Rnd ${no}: ${l}${tail}`), l).toEqual({ n: want, check: 'open', asked: 0, all: true });
      expect(last(`${below}Rnd ${no}: ${l}${tail} (${want})`), l).toEqual({ n: want, check: 'yes', asked: 0, all: true });
    }
  });
  it('whatever stands between the stitches', () => {
    for (const sep of [', ', '; ', ' and ', ' + ', ' then ', ', then ', ' & ']) for (const [below, l, want] of [[R18, `sc 2${sep}inc around`, 24], [R18, `1 sc in each of next 2 sts${sep}1 inc around`, 24], [R18, `2 sc${sep}inc, around`, 24], [R24, `sc 2${sep}sc2tog to end`, 18]] as const) {
      expect(last(`${below}Rnd ${below.split('\n').length}: ${l}`), l).toEqual({ n: want, check: 'open', asked: 0, all: true });
    }
    // brackets round the whole of it are the round, not a count
    expect(last(`${R18}Rnd 4: (1 inc, 2 sc), repeat`)).toEqual({ n: 24, check: 'open', asked: 0, all: true });
  });
  it('what is not plainly the usual reading is asked, with the reason', () => {
    // 12 stitches: (2 sc, inc) x4 comes out even, but adds 4 where the round before added 6
    const q = (t: string) => readPattern(t).questions.filter((x) => x.id !== 'terms');
    const four = q('Rnd 1: 6 sc in MR\nRnd 2: inc around\nRnd 3: sc 2, inc around');
    expect(four).toHaveLength(1);
    expect(four[0]).toMatchObject({ kind: 'repeat', taken: 'all', ask: 'What is repeated here?' });
    expect(four[0].why).toBe('it comes out even, but the whole list adds 4 and the rounds before added 6');
    expect(four[0].options.map((o) => o.label)).toEqual(['(2 sc, inc), all the way round', '2 sc once, then inc all the way round']);
    // 18 stitches: (3 sc, inc) does not come out even
    expect(q(`${R18}Rnd 4: sc 3, inc around`)).toHaveLength(1);
    // nothing says "around" at all
    const once = q(`${R18}Rnd 4: sc 2, inc`);
    expect(once[0]).toMatchObject({ ask: 'Is this worked once, or over and over?', taken: 'all' });
    // different stitches side by side
    expect(q('Row 1: ch 21, sc in 2nd ch from hook and across.\nRow 2: ch 1, turn, sc 1, dc across')).toHaveLength(1);
  });
  it('a printed number settles it the other way, and an answer does too', () => {
    const t = `${R18.replace('Rnd 3: *sc in next st, 2 sc in next st* 6 times\n', '')}Rnd 3: sc 3, inc around`;
    expect(rounds(`${t} (21)`).at(-1)).toBe('Rnd 3: 3 sc, inc x9. (21)');
    expect(readPattern(`${t} (21)`).questions).toHaveLength(0);
    const k = readPattern(t).questions.find((x) => x.kind === 'repeat')!;
    expect(rounds(t).at(-1)).toBe('Rnd 3: *3 sc, inc* x3. (15)');
    expect(readPattern(t, { answers: { [k.id]: 'last' } }).text).toContain('Rnd 3: 3 sc, inc x9. (21)');
  });
  it('"dec, sc across" is one decrease and then plain stitches, "sc in first st" is worked once', () => {
    const r = rounds('Row 1: ch 12, sc in 2nd ch from hook and across.\nRow 2: ch 1, turn, dec, sc to end\nRow 3: ch 1, turn, dec, sc to end\nRow 4: ch 1, turn, sc in first st, dc across');
    expect(r.map((x) => /\((\d+)\)$/.exec(x)?.[1])).toEqual(['11', '10', '9', '9']);
    expect(r[3]).toBe('Row 4: ch 1, sc in next st, dc in each st across. (9)');
  });
  it('a ball without a single number', () => {
    const t = 'Little ball\nStart with a magic circle.\nRd 1: sc 6.\nRd 2: 2 sc in each.\nRd 3: sc 1, inc, repeat around.\nRd 4: sc 2, inc around.\nRds 5-8: sc in each st.\nRd 9: sc 2, sc2tog around.\nStuff.\nRd 10: sc 1, sc2tog around.\nRd 11: sc2tog around. Close.';
    const r = readPattern(t);
    expect(r.counts.map((c) => c.count)).toEqual(['6', '12', '18', '24', '24', '18', '12', '6']);
    expect(r.checks).toEqual({ yes: 0, no: 0, open: 8 });
    expect(r.text).toContain('Rnd 11: sc2tog x6. (6)\n# Close the hole');
  });
});

describe('what the pattern itself confirms', () => {
  it('the same number, another one, none; and the rounds that repeat it', () => {
    const r = readPattern('Rnd 1: 6 sc in MR (6)\nRnd 2: inc around (12)\nRnd 3: sc in each st\nRnd 4: sc in each st (13)\nRepeat Rnd 2 once more.');
    expect(r.counts.map((c) => c.check)).toEqual(['yes', 'yes', 'open', 'no', 'open']);
    const rows = readPattern('Row 1: ch 11, sc in 2nd ch from hook and across (10)\nRow 2: ch 1, turn, sc in each st (10)\nRepeat row 2 5 more times.');
    expect(rows.counts.map((c) => c.check)).toEqual(['yes', 'yes']);
    expect(rows.checks).toEqual({ yes: 3, no: 0, open: 0 });
  });
  it('rows repeated until a number of stitches: worked out, listed, and the number of the row stays with the row', () => {
    const t = 'Ch 2.\nRow 1: 2 sc in 2nd ch from hook. Ch 1, turn.\nRow 2: 2 sc in first st, sc in next. Ch 1, turn (3)\nRow 3: 2 sc in first st, sc to end. Ch 1, turn (4)\nRepeat row 3 until you have 10 sts.';
    const r = readPattern(t);
    expect(r.questions).toHaveLength(0);
    expect(r.counts.map((c) => c.count)).toEqual(['2', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(r.remarks.filter((m) => m.kind === 'count')).toHaveLength(0);
    expect(r.remarks.some((m) => m.text === 'How many rows until there are 10 stitches? 6 more, 9 in all.')).toBe(true);
    // never reached: the two numbers around it are said
    const no = readPattern('Row 1: ch 3, 2 sc in 2nd ch from hook\nRow 2: ch 1, turn, inc, sc to last st, inc\nRepeat row 2 until you have 9 sts.');
    expect(no.remarks.some((m) => m.kind === 'count' && /8 and then 10 stitches, never 9/.test(m.text))).toBe(true);
  });
});

describe('one wording at a time', () => {
  const S = 'Rnd 1: 6 sc in MR (6)\n';
  const cases: [string, string][] = [
    ['Rnd 2: in each st work 2 sc', '2 sc in each st around'],
    ['Rnd 2: into each st place 2 sc (12)', '2 sc in each st around'],
    ['R2 inc *6 (12)', '6 inc'],
    ['2. 2sc in ea st [12]', '2 sc in each st around'],
    ['2nd round: two single crochet in every stitch = 12', '2 sc in each st around'],
    ['Rnd 2 - (sc, inc) 3x -- 9 sts', '*sc, inc* x3'],
    ['Rnd 2 — sc 1, inc, repeat 3 times', '*sc, inc* x3'],
  ];
  for (const [t, want] of cases) it(t, () => { expect(rounds(S + t)[1]).toContain(want); });
  it('a ring said last is made first; a loop in every repeat; the loop slipped into gets its stitches', () => {
    expect(rounds('Rnd 1: Ch 5 (counts as dc, ch 2), [dc, ch 2] 5 times into magic ring, join')[0]).toBe('Rnd 1: mr, ch 5 (counts as dc, ch 2), *dc in ring, ch 2* x5, join. (6)');
    const t = 'Ch 6, join.\nRnd 1: *Ch 5, sc in ring* 6 times, join.\nRnd 2: sl st into 1st loop, ch 1, 5 sc in each loop around, join. (30)';
    expect(rounds(t).slice(1)).toEqual(['Rnd 1: ch 5 (loop), sc in ring, *ch 5, sc in ring* x5, join. (6)', 'Rnd 2: sl st in next ch-5 sp, ch 1, 5 sc in same sp, 5 sc in each of next 5 ch-5 sps, join. (30)']);
    expect(readPattern(t).remarks.filter((m) => m.kind === 'count')).toHaveLength(0);
  });
  it('a round with three rules: stitches, spaces and corners', () => {
    const t = 'Rnd 1: MR, ch 3, 2 dc, ch 2, *3 dc, ch 2; rep from * 2 more times, join. (12 dc)\nRnd 2: Sl st across to corner sp, ch 3, (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1; rep from * 2 more times, join. (24 dc)\nRnd 3: Ch 1, sc in each dc and in each ch-1 sp, 3 sc in each corner, join.';
    expect(rounds(t)[1]).toMatch(/^Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, /);
    expect(rounds(t)[2]).toMatch(/join\. \(40\)$/);
    expect(readPattern(t).remarks.filter((m) => m.kind === 'count')).toHaveLength(0);
  });
  it('"sc in each dc and dc in each sc" is two rules, not one; "and across" is the rest of the chain', () => {
    const r = rounds('Row 1: Ch 21, sc in 2nd ch from hook and across. (20)\nRow 2: Ch 1, turn, *sc in next st, dc in next st* across. (20)\nRow 3: Ch 1, turn, sc in each dc and dc in each sc across. (20)');
    expect(r).toEqual(['Row 1: ch 21, sc in 2nd ch from hook, sc in each ch across. (20)', 'Rows 2-3: ch 1, *sc in next st, dc in next st* x10. (20)']);
  });
  it('how many rounds, said behind them', () => {
    const t = 'Rnd 1: 6 sc in MR\nRnd 2: inc around\nSc around for 3 more rounds.\nRnds 6-7: sc = 12';
    expect(rounds(t).slice(2)).toEqual(['Rnds 3-7: sc in each st around. (12)']);
    expect(rounds('Row 1: Ch 16. Sc in 2nd ch from hook and each ch across.\nRow 2: Ch 1, turn. Sc in each sc across.\nContinue row 2 for 14 rows.').at(-1)).toBe('Rows 2-16: ch 1, sc in each st across. (15)');
  });
  it('what ends a run of equal rounds is done once', () => {
    expect(rounds('Rnd 1: 6 sc in MR\nRnd 2: inc around\nRnds 3-6: sc in each st around\nSl st in next st and fasten off.').slice(2)).toEqual(['Rnds 3-5: sc in each st around. (12)', 'Rnd 6: sc in each st around, join. (12) Fasten off.']);
  });
});

describe('rounds without any label, one to a line', () => {
  const counts = (t: string, answers = {}) => { const r = readPattern(t, { answers }); return r.text.split('\n').flatMap((l) => { const m = /^Rnds? (\d+)(?:-(\d+))?.*?\((\d+)\)/.exec(l); return m ? Array.from({ length: +(m[2] ?? m[1]) - +m[1] + 1 }, () => +m[3]) : []; }); };
  it('under a heading, with notes in between and "N rounds even"', () => {
    const t = 'Little bear\nHEAD (brown)\nMR with 6 sc\ninc x 6\n(1 sc, inc) x 6\n(2 sc, inc) x 6\n6 rounds even\nplace the eyes between rounds 6 and 7\n(2 sc, dec) x 6\nstuff\n(1 sc, dec) x 6\ndec x 6\nFO\n\nEAR (brown, make 2)\nMR with 6 sc\ninc x 6\n2 rnds even\nsl st, FO';
    expect(counts(t)).toEqual([6, 12, 18, 24, 24, 24, 24, 24, 24, 24, 18, 12, 6, 6, 12, 12, 12]);
    const r = readPattern(t);
    expect(r.read).toBe(r.total);
    expect(r.checks).toMatchObject({ yes: 0, no: 0 });
    expect(r.questions).toHaveLength(0);
    expect(r.text).toMatch(/Rnd 4: sc in each st around, join\. \(12\) Fasten off\./);
    // blank lines between them change nothing
    expect(counts(t.replace(/\n+/g, '\n\n'))).toEqual(counts(t));
  });
  for (const w of ['3 rounds even', '3 rnds even', 'sc even for 3 rounds', 'work even for 3 rounds', '3 rounds of sc', '3 rounds straight']) it(w, () => { expect(counts(`Toy\nMR, 6 sc\ninc x 6\n${w}\ndec x 6`)).toEqual([6, 12, 12, 12, 12, 6]); });
  it('two lines that only together come round are one round; lines that could be one with the ring are asked about', () => {
    expect(counts('Toy\nMR with 6 sc\ninc x 6\n(1 sc, inc) x 3\n(1 sc, inc) x 3\n18 sc')).toEqual([6, 12, 18, 18]);
    const snake = 'Snake\nMR 6 sc\n6 sc\n6 sc\ninc x 6';
    const q = readPattern(snake).questions.find((x) => /^lines:/.test(x.id))!;
    expect(q).toMatchObject({ ask: 'Is each of these lines a round of its own?', taken: 'each', answered: false });
    expect(counts(snake)).toEqual([6, 6, 6, 12]);
    expect(counts(snake, { [q.id]: 'one' })[0]).toBe(12);
  });
  it('a line that does not fit is not made to fit', () => {
    const r = readPattern('Toy\nMR with 6 sc\ninc x 6\n(3 sc, inc) x 6\n30 sc');
    expect(r.lines.find((l) => l.line === 4)!.status).toBe('not understood');
  });
  it('a colour on a line of its own', () => {
    expect(rounds('Bee\nYellow: MR, 6 sc\ninc x 6\nblack\nsc in each st\nyellow\n2 rounds even').map((l) => /\((\w)\)/.exec(l)?.[1])).toEqual(['A', undefined, 'B', 'A']);
  });
  it('rows as well', () => {
    const r = readPattern('washcloth\nch 21\nsc in 2nd ch from hook and in each ch across, turn\nch 1, sc in each st across, turn\nrepeat last row until square');
    expect(r.read).toBe(r.total);
    expect(r.questions.map((q) => q.kind)).toEqual(['rows']);
  });
});

describe('the start behind other words', () => {
  for (const [t, first] of [
    ['Market bag base. Ch 4, join with sl st into a ring.\nRnd 1: ch 3, 11 dc in ring, join (12)', 'Foundation: ch 4, join to form ring.'],
    ['Sleepy mouse, magic ring, 6 sc.\nRnd 2: inc around (12)', 'Rnd 1: mr, 6 sc in ring. (6)'],
    ['My favourite dishcloth for the kitchen. Ch 22.\nRow 1: sc in 2nd ch from hook and in each ch across (21)', 'Foundation: ch 22.'],
    ['Lampshade - magic ring 6 sc\nRnd 2: inc around (12)', 'Rnd 1: mr, 6 sc in ring. (6)'],
    ['Bobble hat, ch 2, 11 dc in 2nd ch from hook, join\nRnd 2: ch 2, 2 dc in each st, join', 'Rnd 1: ch 2, 11 dc in 2nd ch from hook, join. (11)'],
  ] as const) it(t.split('\n')[0], () => { const r = readPattern(t); expect(rounds(t)[0]).toBe(first); expect(r.read).toBe(r.total); expect(r.title).toBe(t.split(/[.,]| - /)[0]); });
  it('an explanation of a stitch, an abbreviation or an "if" is no start', () => {
    for (const t of ['Shell: ch 3, 4 dc in same st.', 'Note: ch 3, turn at the end of each row.', 'If you like it bigger, ch 30, join.']) expect(rounds(`Mat\n${t}\nCh 13.\nRow 1: sc in 2nd ch from hook and across (12)`), t).toEqual(['Foundation: ch 13.', 'Row 1: sc in 2nd ch from hook, sc in each ch across. (12)']);
  });
  it('a second piece begun the same way', () => {
    expect(readPattern('Basket\nBase. Ch 5, join.\nRnd 1: 10 sc in ring, join\nHandle. Ch 12.\nRow 1: sc in 2nd ch from hook and across').parts).toHaveLength(2);
  });
});

describe('every second, every third', () => {
  const S = 'Rnd 1: 6 sc in MR\nRnd 2: double every st\n';
  const at = (t: string) => rounds(t).at(-1);
  for (const w of ['double every 2nd st', 'increase every 2nd st', 'inc in every second stitch', 'double every other st', '2 sc in every 2nd st']) it(w, () => { expect(at(`${S}Rnd 3: ${w}`)).toBe('Rnd 3: *sc in next st, inc* x6. (18)'); });
  it('decreases need both stitches', () => {
    const up = `${S}Rnd 3: double every 2nd st\nRnd 4: double every 3rd st\n`;
    for (const w of ['decrease every 3rd and 4th st', 'dec every 3rd and 4th stitch', 'crochet every 3rd and 4th st together']) expect(at(`${up}Rnd 5: ${w}`), w).toBe('Rnd 5: *sc in next 2 sts, dec* x6. (18)');
    // one number leaves open which two are meant
    expect(readPattern(`${up}Rnd 5: decrease every 4th st`).read).toBe(4);
  });
});

describe('small things of the first row', () => {
  it('"2 sc in same ch as first st" ends an oval in the chain it began in', () => {
    const r = readPattern('Ch 9\nRnd 1: sc in 2nd ch from hook, sc in next 6 ch, 3 sc in last ch, working on other side of ch sc in next 6 ch, 2 sc in same ch as first st (18)');
    expect(r.text).toContain('sc in next 6 ch, 2 sc in next ch. (18)');
    expect(r.text).not.toMatch(/Not understood/);
  });
  it('the first hole of a net: the row says what the skipped chains are', () => {
    const net = (ord: number, ch: number) => readPattern(`Ch 32\nRow 1: dc in ${ord}th ch from hook, *ch ${ch}, skip ${ch} ch, dc in next ch; rep from * across.`).text;
    expect(net(6, 1)).toContain('dc in 6th ch from hook (skipped ch count as dc, ch 1), ');
    expect(net(8, 2)).toContain('dc in 8th ch from hook (skipped ch count as dc, ch 2), ');
  });
});

describe('two instructions in one line', () => {
  it('"Row 2: … Repeat row 2 until …" is a row and how often', () => {
    for (const t of ['Ch 21. Row 1: Dc in 4th ch from hook, dc across. Row 2: Ch 3, turn, dc across. Repeat row 2 until 150 cm. Fasten off.', 'ch 26\n1. sc in 2nd ch from hook and every ch\n2. ch 1, turn, sc in every st\nrepeat row 2 until square']) {
      const r = readPattern(t);
      expect(r.read, t).toBe(r.total);
      expect(r.questions.some((q) => q.kind === 'rows'), t).toBe(true);
    }
  });
  it('"turn to other side" of the chain turns the work round, not over', () => {
    expect(rounds('Ch 11\nRnd 1: 2 sc in 2nd ch from hook, sc 8, 4 sc in last ch, turn to other side, sc 8, 2 sc in last ch').at(-1)).not.toMatch(/turn/);
  });
});

describe('starts and rings', () => {
  it('"make 8ch, ss into first ch to form a ring", a hook in front of it, a loop that is the ring', () => {
    for (const t of ['Using 2.5mm hook make 8ch, ss into first ch to form a ring.', 'With 3.5 mm hook and cream yarn, make 8 ch and join with a ss to make a ring.', 'Begin with 8ch joined into a ring with ss.', 'Chain 8, slip stitch into the first chain to form a loop.']) {
      const r = readPattern(`${t}\nRnd 1: 1ch, 12dc into ring, ss.`);
      expect(r.read, t).toBe(1);
      expect(r.text, t).toMatch(/Foundation(?: \(A\))?: ch 8, join to form ring\./);
    }
    expect(rounds('R1: magic loop, 10 dc in loop, pull tight, sl st to first dc.')).toEqual(['Rnd 1: mr, 10 dc in ring, join. (10)']);
  });
  it('a centre and its petals, each with a name and a colour in front', () => {
    const r = readPattern('Centre: with yellow, magic loop, 10 dc in loop, pull tight, sl st to first dc. Break yarn.\nPetals: with pink join in any st. *(sc, hdc, dc, hdc, sc) in next st, sl st in next st* 5 times. Fasten off.');
    expect(r.read).toBe(2);
    expect(r.counts.map((c) => c.count)).toEqual(['10', '25']);
    expect(r.text).toMatch(/Rnd 2 \(B\): sl st in next st, /);
  });
  it('words to the reader in front of the first round do not hold it up', () => {
    const r = readPattern('Bear\nUse sc2tog or an invisible decrease, whatever you like best.\nRnd 1: 6 sc in magic ring (6)');
    expect(r.read).toBe(1);
    expect(r.text).toContain('# Use sc2tog or an invisible decrease');
  });
  it('rounds told in sentences', () => {
    const r = readPattern('Start with a magic ring of 6 sc. Increase in every stitch. Next round: *1 sc, 1 increase*, repeat to the end. Work 5 rounds straight. *1 sc, 1 decrease* to the end. Stuff. Decrease all the way round, fasten off and close.');
    expect(r.counts.map((c) => c.count)).toEqual(['6', '12', '18', '18', '12', '6']);
  });
});

describe('the app\'s own patterns written loosely', () => {
  const dir = join(here, '../../../../data/presets/motif');
  it('without any counts and with plain lists as well: stitch for stitch, asked, or said', () => {
    const fixtures = join(here, '../../../../spec/fixtures');
    for (const f of ['sc_sphere.cro', 'flat_sc_circle.cro', 'flat_dc_circle.cro', 'sc_cone.cro']) {
      const strict = readFileSync(join(fixtures, f), 'utf8');
      for (let k = 0; k < 4; k++) expect(measure(mess(strict, 500 + k, { bare: true }).text, strict).outcome, `${f} ${k}`).not.toBe('wrong');
    }
  }, 60_000);
  it('come back stitch for stitch, or the reader says so', () => {
    let right = 0, all = 0;
    for (const [k, f] of readdirSync(dir).filter((x) => x.endsWith('.cro')).sort().slice(0, 14).entries()) {
      const strict = readFileSync(join(dir, f), 'utf8');
      let loose: string;
      try { loose = mess(strict, 77 + k).text; } catch (e) { if (e instanceof NoLooseWords) continue; throw e; }
      const m = measure(loose, strict);
      expect(m.outcome, `${f}\n${loose}`).not.toBe('wrong');
      all++; if (m.outcome === 'right') right++;
    }
    expect(right / all).toBeGreaterThan(0.8);
  }, 60_000);
});

describe('around the reader', () => {
  it('the text it makes is marked as pasted in, and the editor offers the reader for loose words only', () => {
    const loose = 'Round 1: 6 sc in magic ring (6)\nRound 2: inc in each st around (12)';
    const r = readPattern(loose);
    expect(isPasted(r.text)).toBe(true);
    expect(isPasted('title: X\nRnd 1: mr, 6 sc in ring.')).toBe(false);
    expect(wantsReading('Rnd 1: 6 sc into a magic circle (6)\nRnd 2: 2 sc in ea st (12)')).toBe(true);
    expect(wantsReading(r.text)).toBe(false);
    expect(wantsReading('Dear all,\nit rains today.\nYours')).toBe(false);
  });
});
