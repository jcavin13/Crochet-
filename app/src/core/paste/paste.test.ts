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

describe('the app\'s own patterns written loosely', () => {
  const dir = join(here, '../../../../data/presets/motif');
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
