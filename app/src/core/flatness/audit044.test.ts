// Rule v0.4.4: the concrete findings of the outside audit (docs/audit/2026-12-08-independent-audit.md
// §4.1), each pinned as found under v0.4.3 and as fixed under v0.4.4, and the monotone checks of
// spec/flatness.md "v0.4.4" (double a round's count: ruffle; halve it: cup — or the stated exemption).
// The default rule stays v0.4.3; v0.4.4 is opt-in (`rule: 'v0.4.4'`).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeFlatness, shapeVerdict, verdictLabel, RING_OPEN_MAX, type FlatnessOptions } from './index';
import { paramsFor } from '../params';
import { compilePattern } from '../notation';

const dir = fileURLToPath(new URL('../../../../spec/fixtures/extra/flatness/', import.meta.url));
const H = 'title: t\nparams: worsted-4_5.0mm\n';
function pat(text: string) {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
  return r.pattern!;
}
const fixture = (name: string) => pat(readFileSync(dir + `${name}.cro`, 'utf8'));
function judge(text: string, rule?: FlatnessOptions['rule']) {
  const p = pat(text);
  return analyzeFlatness(p.graph, paramsFor(p), rule ? { rule } : {});
}
const last = (rep: ReturnType<typeof judge>) => rep.rounds[rep.rounds.length - 1];
const ring = (n: number, ch = 6) => `${H}\nRnd 1: ch ${ch}, join to form ring, ch 1, ${n} sc in ring, join. (${n})\n`;

describe('audit §4.1 a — a chain ring opens only so far (v0.4.4)', () => {
  it('v0.4.3: no count of stitches in a chain ring reads as a ruffle (the finding)', () => {
    for (const n of [36, 100, 400]) expect(last(judge(ring(n))).class, `${n} sc`).toBe('flat');
  });
  it('v0.4.4: a crowded ring ruffles once its stitches need more than RING_OPEN_MAX ring lengths', () => {
    expect(RING_OPEN_MAX).toBeGreaterThan(2.571); // the 2.57 group (24 sc in ch 8: white fringe wheel, Beeton wheel-24, …) stays flat
    for (const n of [36, 100, 400]) expect(last(judge(ring(n), 'v0.4.4')).class, `${n} sc`).toBe('ruffle');
    for (const n of [9, 12, 18]) expect(last(judge(ring(n), 'v0.4.4')).class, `${n} sc`).toBe('flat');
  });
  it('the flat printed crowded rings and the synthetic crowded ring stay flat', () => {
    for (const name of ['fringe_wheel', 'crowded_ring']) {
      const p = fixture(name);
      expect(analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.4.4' }).rounds[0].class, name).toBe('flat');
    }
  });
});

const pointsOver = `${H}\nRnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, *3 sc in next st, ch 4, sl st in 2nd ch from hook, sc in next 2 ch, 3 sc in next st* x6, join. (48)\n`;
describe('audit §4.1 b — a round of points is judged (v0.4.4)', () => {
  it('v0.4.3: a round with points is flat by construction, whatever its count (the finding)', () => {
    const r = last(judge(pointsOver));
    expect(r.fit?.kind).toBe('points');
    expect([r.class, r.eMin, r.eMax]).toEqual(['flat', 0, 0]);
  });
  it('v0.4.4: its course stitches alone ruffle, so the round ruffles', () => {
    const r = last(judge(pointsOver, 'v0.4.4'));
    expect(r.fit?.kind).toBe('points');
    expect(r.class).toBe('ruffle');
  });
  it('v0.4.4: a printed round of points stays flat, and is never called a cup (one-sided)', () => {
    const p = fixture('point_rosette');
    const r = analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.4.4' }).rounds[2];
    expect([r.fit?.kind, r.class]).toEqual(['points', 'flat']);
    expect(r.eMax).toBeGreaterThanOrEqual(0);
  });
});

// the same granny square, its first corner split at the round's start / join seam or not
const granny = (split: boolean) => `${H}shape: square\n\nRnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)\n` + (split
  ? 'Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), 2 dc in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, 3 dc in first ch-2 sp of Rnd 1, ch 2, join. (24 dc, 4 ch-2 sps, 4 ch-1 sps)\nRnd 3: sl st in next 2 sts, sl st in next ch-1 sp, ch 3 (counts as dc), 2 dc in same sp, *(3 dc, ch 2, 3 dc) in next ch-2 sp, 3 dc in next ch-1 sp* x3, (3 dc, ch 2, 3 dc) in next ch-2 sp, join. (36 dc, 4 ch-2 sps)\n'
  : 'Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. (24 dc, 4 ch-2 sps, 4 ch-1 sps)\nRnd 3: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, 3 dc in next ch-1 sp, *(3 dc, ch 2, 3 dc) in next ch-2 sp, 3 dc in next ch-1 sp* x3, join. (36 dc, 4 ch-2 sps)\n');
const verdicts = (rep: ReturnType<typeof judge>) => rep.rounds.map((r) => [r.shape, r.class, +r.eMin.toFixed(6), +r.eMax.toFixed(6)]);
describe('audit §4.1 c — a corner split at the start / join seam (v0.4.4)', () => {
  it('v0.4.3: the split square reads differently from the same square unsplit (the finding)', () => {
    const a = judge(granny(true)), b = judge(granny(false));
    expect(a.polygon?.from).not.toBe(b.polygon?.from);
    expect(verdicts(a)).not.toEqual(verdicts(b));
  });
  it('v0.4.4: both read the same — same polygon, same corners, same verdicts', () => {
    const a = judge(granny(true), 'v0.4.4'), b = judge(granny(false), 'v0.4.4');
    expect(a.polygon?.from).toBe(b.polygon?.from);
    expect([...a.polygon!.groups.keys()]).toEqual([...b.polygon!.groups.keys()]);
    expect(verdicts(a)).toEqual(verdicts(b));
    expect(a.rounds.map((r) => r.message)).toEqual(b.rounds.map((r) => r.message));
  });
});

describe('audit §4.1 d — labels and shape agree with the rule (v0.4.4)', () => {
  it('a packed polygon round reads "flat (packed)" under v0.4.4 (v0.4.3: "flat", the finding)', () => {
    const p = fixture('ridged_square');
    const old = analyzeFlatness(p.graph, paramsFor(p)).rounds[1], now = analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.4.4' }).rounds[1];
    expect(old.message).toMatch(/pushed together/);
    expect(verdictLabel(old)).toBe('flat');
    expect(now.polygon?.packed).toBe(true);
    expect(verdictLabel(now)).toBe('flat (packed)');
  });
  it('shapeVerdict({ stars: true }) names the circle the rule judges an undeclared star as', () => {
    const p = fixture('lady_star');
    const rule = analyzeFlatness(p.graph, paramsFor(p)).rule;
    expect(rule.shape).toBe('circle');
    expect(shapeVerdict(p.graph).shape).toBe('polygon'); // the finding: without the option it contradicts the rule
    expect(shapeVerdict(p.graph, { stars: true })).toMatchObject({ shape: 'circle', source: 'default' });
    expect(shapeVerdict(p.graph, { stars: true }).suggest).toBeUndefined();
  });
});

const FAM: Record<string, { pre: string; shape?: string; round: Record<'base' | 'x2' | 'half', string> }> = {
  solid: { pre: 'Rnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)\nRnd 2: ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (24)\n',
    round: { base: 'Rnd 3: ch 3 (counts as dc), 2 dc in next st, *dc in next st, 2 dc in next st* x11, join. (36)',
      x2: 'Rnd 3: ch 3 (counts as dc), 2 dc in same st, 3 dc in each st around, join. (72)',
      half: 'Rnd 3: ch 3 (counts as dc), dc in next st, *sk next st, dc in next st* x11, join. (13)' } },
  mesh: { pre: 'Rnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, *sc in next st, ch 3, sk next st* x6, join. (6, 6 ch-3 sps)\n',
    round: { base: 'Rnd 3: sl st in next ch-3 sp, ch 1, sc in same sp, ch 6, *sc in next ch-3 sp, ch 6* x5, join. (6, 6 ch-6 sps)',
      x2: 'Rnd 3: sl st in next ch-3 sp, ch 1, (sc, ch 6, sc, ch 6) in same sp, *(sc, ch 6, sc, ch 6) in next ch-3 sp* x5, join. (12, 12 ch-6 sps)',
      half: 'Rnd 3: sl st in next ch-3 sp, ch 1, sc in same sp, ch 6, sk next ch-3 sp, *sc in next ch-3 sp, ch 6, sk next ch-3 sp* x2, join. (3, 3 ch-6 sps)' } },
  loops: { pre: 'Rnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, sc in each st around, join. (12)\n',
    round: { base: 'Rnd 3: ch 1, *sc in next st, ch 7, sk next st* x6, join. (6, 6 ch-7 sps)',
      x2: 'Rnd 3: ch 1, *sc in next st, ch 7* x12, join. (12, 12 ch-7 sps)',
      half: 'Rnd 3: ch 1, *sc in next st, ch 7, sk next 3 sts* x3, join. (3, 3 ch-7 sps)' } },
  shells: { pre: 'Rnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, 2 sc in each st around, join. (24)\n',
    round: { base: 'Rnd 3: ch 1, *sc in next st, sk next st, 5 dc in next st, sk next st* x6, join. (36)',
      x2: 'Rnd 3: ch 1, *sc in next st, 5 dc in next st, sc in next st, 5 dc in next st* x6, join. (72)',
      half: 'Rnd 3: ch 1, *sc in next st, sk next 3 sts, 5 dc in next st, sk next 3 sts* x3, join. (18)' } },
  points: { pre: 'Rnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, *2 sc in next st, sc in next st* x6, join. (18)\n',
    round: { base: 'Rnd 3: ch 1, *sc in next 3 sts, ch 4, sl st in 2nd ch from hook, sc in next 2 ch* x6, join. (30)',
      x2: 'Rnd 3: ch 1, *2 sc in each of next 3 sts, ch 4, sl st in 2nd ch from hook, sc in next 2 ch* x6, join. (48)',
      half: 'Rnd 3: ch 1, *sc in next st, sk next 2 sts, ch 4, sl st in 2nd ch from hook, sc in next 2 ch* x6, join. (18)' } },
  polygon: { pre: 'Rnd 1: mr, ch 1, 8 sc in ring, join. (8)\nRnd 2: ch 1, *3 sc in next st, sc in next st* x4, join. (16)\n', shape: 'square',
    round: { base: 'Rnd 3: ch 1, *sc in next st, 3 sc in next st, sc in next 2 sts* x4, join. (24)',
      x2: 'Rnd 3: ch 1, *2 sc in next st, 3 sc in next st, 2 sc in each of next 2 sts* x4, join. (36)',
      half: 'Rnd 3: ch 1, *sk next st, 3 sc in next st, sc in next st, sk next st* x4, join. (16)' } },
  oval: { pre: 'Foundation: ch 19.\nRnd 1: sc in 2nd ch from hook, sc in next 16 chs, 3 sc in next ch, working along the other side of the chain, sc in next 16 chs, 2 sc in next ch, join. (38)\nRnd 2: ch 1, 2 sc in same st, sc in next 16 sts, 2 sc in each of next 3 sts, sc in next 16 sts, 2 sc in each of next 2 sts, join. (44)\n',
    round: { base: 'Rnd 3: ch 1, sc in same st, 2 sc in next st, sc in next 17 sts, 2 sc in next st, sc in next st, 2 sc in next st, sc in next st, 2 sc in next st, sc in next 17 sts, 2 sc in next st, sc in next st, 2 sc in next st, join.', x2: 'Rnd 3: ch 1, sc in same st, 2 sc in next st, 2 sc in each of next 17 sts, 2 sc in next st, sc in next st, 2 sc in next st, sc in next st, 2 sc in next st, 2 sc in each of next 17 sts, 2 sc in next st, sc in next st, 2 sc in next st, join.', half: 'Rnd 3: ch 1, sc in same st, 2 sc in next st, sk next st, *sc in next st, sk next st* x8, 2 sc in next st, sc in next st, 2 sc in next st, sc in next st, 2 sc in next st, sk next st, *sc in next st, sk next st* x8, 2 sc in next st, sc in next st, 2 sc in next st, join.' } },
  ring: { pre: '', round: { base: 'Rnd 1: ch 6, join to form ring, ch 1, 18 sc in ring, join. (18)', x2: 'Rnd 1: ch 6, join to form ring, ch 1, 36 sc in ring, join. (36)', half: 'Rnd 1: ch 6, join to form ring, ch 1, 9 sc in ring, join. (9)' } },
};

// What doubling / halving a round's count must read as (spec/flatness.md v0.4.4 "Monotone checks").
// Exemptions, with the reason the spec gives: chain loops (mesh, loops) put extra chain into arcs that
// stand off the course (R3) — doubled they read 'flat (loose loops)', never 'ruffle'; a round of
// points is judged one-sided (never 'cup'); a round in a chain ring can pull the ring closed
// (to chain_slack_min of its length), so half its stitches still lie flat — far fewer cup.
const EXPECT: Record<string, { x2: string; half: string }> = {
  solid: { x2: 'ruffle', half: 'cup' }, shells: { x2: 'ruffle', half: 'cup' }, polygon: { x2: 'ruffle', half: 'cup' },
  oval: { x2: 'ruffle', half: 'cup' }, ring: { x2: 'ruffle', half: 'flat' }, points: { x2: 'ruffle', half: 'flat' },
  mesh: { x2: 'flat (loose loops)', half: 'cup' }, loops: { x2: 'flat (loose loops)', half: 'cup' },
};
describe('monotone checks per round family (v0.4.4)', () => {
  const text = (fam: string, v: 'base' | 'x2' | 'half') => H + (FAM[fam].shape ? `shape: ${FAM[fam].shape}\n` : '') + '\n' + FAM[fam].pre + FAM[fam].round[v] + '\n';
  for (const fam of Object.keys(FAM)) {
    it(fam, () => {
      const base = last(judge(text(fam, 'base'), 'v0.4.4'));
      expect(base.class, `${fam} base`).toBe('flat');
      expect(verdictLabel(last(judge(text(fam, 'x2'), 'v0.4.4'))), `${fam} doubled`).toBe(EXPECT[fam].x2);
      expect(verdictLabel(last(judge(text(fam, 'half'), 'v0.4.4'))), `${fam} halved`).toBe(EXPECT[fam].half);
    });
  }
  it('ring: far fewer stitches than the closed ring holds cup', () => {
    expect(last(judge(ring(3, 20), 'v0.4.4')).class).toBe('cup');
  });
  it('mesh and loops: once the stitches between the loops alone are too many, the round ruffles', () => {
    expect(last(judge(`${H}\nRnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, 2 sc in each st around, join. (24)\nRnd 3: ch 1, *2 sc in next st, ch 7* x24, join. (48, 24 ch-7 sps)\n`, 'v0.4.4')).class).toBe('ruffle');
  });
});
