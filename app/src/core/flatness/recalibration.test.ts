// The recalibrated circle rule (spec/flatness.md v0.4, decision D2): verdicts and structure only
// (no float diagnostics asserted exactly). The calibration table itself is
// `npx tsx scripts/flatness-calibration.ts` (docs/flatness_recalibration.md).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeFlatness, loopRise, roundTypeOf, verdictLabel, type FlatnessReport } from './index';
import { paramSetById, paramsFor, simConfig, stitchParam } from '../params';
import { designMotif, type MotifSpec } from '../motif';
import { compilePattern } from '../notation';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const compile = (text: string) => {
  const r = compilePattern(text);
  if (!r.pattern) throw new Error(r.diagnostics.map((d) => d.message).join('\n'));
  return r.pattern;
};
const both = (text: string): [FlatnessReport, FlatnessReport] => {
  const p = compile(text);
  return [analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.3' }), analyzeFlatness(p.graph, paramsFor(p))];
};
/** A textbook sc circle (+6 a round) to `rounds` rounds, then `last` as the next round. */
const sc = (rounds: number, last = '') => {
  const out = ['Rnd 1: mr, 6 sc in ring, join. (6)', 'Rnd 2: ch 1, 2 sc in each st around, join. (12)'];
  for (let k = 3; k <= rounds; k++) out.push(`Rnd ${k}: ch 1, *sc in next ${k - 2} sts, 2 sc in next st* x6, join. (${6 * k})`);
  if (last) out.push(`Rnd ${rounds + 1}: ${last}`);
  return out.join('\n');
};

describe('v0.4 keeps the radii the sim reads', () => {
  it('rho, r, cMin, cMax, c and g are the v0.3 ones on every fixture', () => {
    for (const name of ['flat_sc_circle', 'flat_dc_circle', 'hyperbolic_plane', 'sc_cone', 'sc_sphere', 'chain_space_motif', 'simple_doily']) {
      const [a, b] = both(readFileSync(`${root}spec/fixtures/${name}.cro`, 'utf8'));
      b.rounds.forEach((r, i) => {
        for (const k of ['rho', 'r', 'cMin', 'cMax', 'c'] as const) expect(r[k], `${name} ${r.label} ${k}`).toBe(a.rounds[i][k]);
      });
    }
  });
});

describe('three outcomes: flat, flat after blocking, ruffle / cup', () => {
  it('a solid sc round a little too full lies flat after blocking; much too full still ruffles', () => {
    const mild = both(sc(7, 'ch 1, *sc in next 5 sts, 2 sc in next st, 2 sc in next st* x6, join. (54)'))[1].rounds[7];
    expect(mild.class).toBe('flat');
    expect(mild.afterBlocking).toBe(true);
    expect(verdictLabel(mild)).toBe('flat after blocking');
    expect(mild.message).toMatch(/lies flat after blocking/);
    const [old, strong] = both(sc(7, 'ch 1, *sc in next 4 sts, 2 sc in next st, 2 sc in next st, 2 sc in next st* x6, join. (60)'));
    expect(strong.rounds[7].class).toBe('ruffle');
    expect(strong.rounds[7].afterBlocking).toBe(false);
    expect(old.rounds[7].class).toBe('ruffle');
  });

  it('the cup side has no blocking band: a round short by more than tol still cups', () => {
    const r = both(sc(6, 'ch 1, sc in each st around, join. (36)'))[1].rounds[6];
    expect(r.class).toBe('cup');
    expect(r.afterBlocking).toBe(false);
  });

  it('the teaching ruffle and cup and the fixtures hyperbolic plane, cone and sphere are still caught', () => {
    const cases: [string, number[], 'ruffle' | 'cup'][] = [
      ['data/corpus/teaching-ruffle-shell-doily.cro', [5, 6], 'ruffle'],
      ['data/corpus/teaching-cup-basket.cro', [7, 8, 9, 10, 11, 12, 13], 'cup'],
      ['spec/fixtures/hyperbolic_plane.cro', [3, 4, 5, 6], 'ruffle'],
      ['spec/fixtures/sc_cone.cro', [2, 3, 4, 5, 6, 7, 8], 'cup'],
    ];
    for (const [file, bad, kind] of cases) {
      const f = both(readFileSync(root + file, 'utf8'))[1];
      for (const r of f.rounds) {
        const n = Number(/(\d+)/.exec(r.label)?.[1]);
        if (bad.includes(n)) expect(r.class, `${file} ${r.label}`).toBe(kind);
      }
    }
  });
});

describe('the physical corrections', () => {
  it('a round worked into a chain ring is judged against the ring it can close on, not a fixed circle', () => {
    // 12 dc into a ch-12 ring: v0.3 called it a ruffle, the stitches simply pack on the ring
    const [a, b] = both('Rnd 1: ch 12, join to form ring, ch 3 (counts as dc), 23 dc in ring, join. (24)\nRnd 2: ch 3 (counts as dc), dc in each st around, join. (24)');
    expect(roundTypeOf(compile('Rnd 1: ch 12, join to form ring, ch 3 (counts as dc), 23 dc in ring, join. (24)').graph, 0)).toBe('ring');
    expect(b.rounds[0].class).toBe('flat');
    expect(b.rounds[0].fit?.kind).toBe('ring');
    expect(a.rounds[0].rho).toBe(b.rounds[0].rho);
  });

  it('stitches spread along a loop sit lower on it than one stitch pulling it into a V', () => {
    expect(loopRise(7, 3, 1)).toBeCloseTo(0.5 * Math.sqrt(40), 9);
    expect(loopRise(7, 3, 5)).toBeLessThan(loopRise(7, 3, 1));
    expect(loopRise(3, 7, 5)).toBe(0);
  });

  it('a fan edge scallops: 5-dc shells in every 4th stitch lie flat as scallops', () => {
    const text = sc(6, 'ch 1, sc in same st, *sk 1 st, 5 dc in next st, sk 1 st, sc in next st* x8, sk 1 st, 5 dc in next st, sk 1 st, join. (54)');
    const r = both(text)[1].rounds[6];
    expect(r.class).toBe('flat');
    expect(r.fit?.kind).toBe('scallop');
  });

  it('v0.4.1 R5: a leaf finished in a later round (along the other side of its chain, on its stitches) is radial; one stitch at its tip sits out at the tip', () => {
    const at = (name: string) => both(readFileSync(`${root}data/corpus/${name}.cro`, 'utf8'))[1].rounds;
    const mat = at('vintage-white-mat-leaves-8');
    for (const k of [2, 3, 4, 5]) { expect(mat[k].fit?.kind, mat[k].label).toBe('points'); expect(mat[k].class).toBe('flat'); }
    const kz = at('vintage-kerzman-leaf-rosette-8');
    for (const k of [3, 4, 5, 6]) { expect(kz[k].fit?.kind, kz[k].label).toBe('points'); expect(kz[k].class).toBe('flat'); }
    // Rnd 8 joins the leaf tips (one sc in the slip stitch at each tip, as printed): its base is out at
    // the tips, not at the leaves' feet. Only skips (which work no stitch) come between the leaf tips.
    expect(readFileSync(`${root}data/corpus/vintage-kerzman-leaf-rosette-8.cro`, 'utf8')).toMatch(/^Rnd 8: (sk next \d+ sts of Rnd [57], )*\*sc in next sl st of Rnd 5, ch 6, sc in next sl st of Rnd 7, ch 7(, sk next \d+ sts of Rnd [57])*\* x7, sc in next sl st of Rnd 5,/m);
    expect(kz[7].fit!.base).toBeGreaterThan(kz[4].fit!.rho + 10 * 1.5);
    for (const r of kz) expect(r.class, r.message).toBe('flat');
  });

  it('v0.4.1 R5: a slip stitch at a point\'s tip is at the tip; a stitch between two stitches sits midway', () => {
    const leaf = [
      'Rnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)',
      'Rnd 2: ch 1, *sc in next st, ch 7, sc in 2nd ch from hook, hdc in next ch, dc in next 4 ch, sc in next st* x6. (48)',
      'Rnd 3: *dc in other side of next 4 ch, hdc in other side of next ch, sc in other side of next ch, sl st in other side of next ch, sk next st, sc in next 6 sts, sc in next st* x6. (78)',
    ].join('\n');
    const p = compile(`${leaf}\nRnd 4: *sc in next sl st of Rnd 3, ch 12* x6, join. (6 sc, 6 ch-12 sps)`);
    const rs = analyzeFlatness(p.graph, paramsFor(p)).rounds;
    const wch = stitchParam(paramsFor(p), 'ch').width;
    // the slip stitch is in the 7th chain of a 7-chain point (its tip): at Rnd 2's tops + 6.5 chains
    expect(rs[3].fit!.base).toBeCloseTo(rs[1].fit!.rho + 6.5 * wch, 9);
    expect(rs[3].class).toBe('flat');
    // the same round anchored in the tip chain itself reads the same
    const q = compile(`${leaf}\nRnd 4: *sk other side of next 6 ch of Rnd 2, sc in other side of next ch of Rnd 2, ch 12* x6, join. (6 sc, 6 ch-12 sps)`);
    expect(analyzeFlatness(q.graph, paramsFor(q)).rounds[3].fit!.base).toBeCloseTo(rs[3].fit!.base, 9);
    // between two stitches of a plain round: the same base as into the first of them
    const ring = 'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 15 dc in ring, join. (16)';
    const gap = compile(`${ring}\nRnd 2: *ch 5, sl st between 2nd and 3rd sts* x8. (8 ch-5 sps)\nRnd 3: *(sc, hdc, 3 dc, hdc, sc) in next ch-5 sp* x8, join. (56)\nRnd 4: *sk next 6 sts, dc between next 2 sts, ch 3* x8, join. (8 dc, 8 ch-3 sps)`);
    const into = compile(`${ring}\nRnd 2: *ch 5, sl st between 2nd and 3rd sts* x8. (8 ch-5 sps)\nRnd 3: *(sc, hdc, 3 dc, hdc, sc) in next ch-5 sp* x8, join. (56)\nRnd 4: *sk next 6 sts, dc in next st, ch 3* x8, join. (8 dc, 8 ch-3 sps)`);
    const [g4, i4] = [gap, into].map((x) => analyzeFlatness(x.graph, paramsFor(x)).rounds[3]);
    expect(g4.fit!.base).toBe(i4.fit!.base);
    expect(g4.class).toBe(i4.class);
  });

  it('v0.4.1 R5: a chain space made on a point (the ch 1 round a leaf\'s tip) is out on the point', () => {
    const leaf = [
      'Rnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)',
      'Rnd 2: ch 1, *sc in next st, ch 7, sc in 2nd ch from hook, hdc in next ch, dc in next 4 ch, sc in next st* x6. (48)',
      'Rnd 3: *dc in other side of next 4 ch, hdc in other side of next ch, sc in other side of next ch, ch 1, sk other side of next ch, sk next st, sl st in next 6 sts, sc in next st* x6. (42 sts, 6 ch-1 sps)',
      'Rnd 4: *sc in next ch-1 sp of Rnd 3, ch 12* x6, join. (6 sc, 6 ch-12 sps)',
    ].join('\n');
    const p = compile(leaf);
    const rs = analyzeFlatness(p.graph, paramsFor(p)).rounds;
    const wch = stitchParam(paramsFor(p), 'ch').width;
    expect(rs.map((r) => r.fit?.kind)).toEqual(['ring', 'points', 'points', 'plain']);
    // the ch 1 is between the sc on the 6th chain (other side) and the sl st on the sc on that chain:
    // both at Rnd 2's tops + 5.5 chains (the lab's tests/data/leaf_tip_chain.graph.json is this pattern)
    expect(rs[3].fit!.base).toBeCloseTo(rs[1].fit!.rho + 5.5 * wch, 9);
    expect(rs[3].class).toBe('flat');
    expect(Math.abs(rs[3].e)).toBeLessThan(0.1);
    // the designer's slip-stitch-finished leaves: the loops round joining the tips lie flat, not "loose"
    const d = designMotif({ v: 1, shape: 'circle', repeats: 8, layers: [{ kind: 'ring', params: { st: 'sc' } }, { kind: 'spokes' }, { kind: 'leaves', params: { finish: 'slst' } }, { kind: 'loops' }, { kind: 'edge' }] } as MotifSpec, paramSetById('worsted-4_5.0mm')!);
    expect(d.text).toMatch(/ch 1, sk other side of next ch, sl st in blo of next/);
    const m = analyzeFlatness(d.pattern!.graph, paramsFor(d.pattern)).rounds;
    const join = m.findIndex((r) => /ch-1 sp of Rnd/.test(d.text.split('\n').find((l) => l.startsWith(`${r.label} `) || l.startsWith(`${r.label}:`)) ?? ''));
    expect(join).toBeGreaterThan(0);
    expect(m[join].slackOnly, m[join].message).toBeFalsy();
    expect(m[join].class).toBe('flat');
  });

  it('v0.4.1: single chains of a ring are the ring; stitches on single chains of a loop pack; a picot sits at its round\'s tops; chains over a whole scallop span its chord', () => {
    const at = (name: string) => both(readFileSync(`${root}data/corpus/${name}.cro`, 'utf8'))[1].rounds;
    const am = at('vintage-beeton-antimacassar-circle-8');
    expect(am[0].fit?.kind).toBe('ring'); // (tr, ch 1, tr, ch 1) in each ch of a ch-4 ring
    for (const r of am) expect(r.class, r.message).toBe('flat');
    // Rnd 5 works only into the valleys between Rnd 4's fans: its loops span the scallops' chords
    expect(am[4].fit!.need).toBeLessThan(am[3].fit!.needMax);
    // Rnd 7 is worked into Rnd 6's picots: at Rnd 6's stitch tops
    expect(am[6].fit!.base).toBeCloseTo(am[5].fit!.rho, 9);
    const ww = at('vintage-white-wheel-12');
    // Rnd 5 "dc in each ch of next ch-7 sp": the stitches sit on the chains and pack
    expect(ww[4].class).toBe('flat');
    expect(ww[4].eMin).toBeLessThan(ww[4].e);
    for (const r of ww) expect(r.class, r.message).toBe('flat');
  });

  it('the blocking band is the blocking verdict\'s firm-pinning range', () => {
    expect(simConfig.flatness.block_tol).toBe(simConfig.blocking.t2);
  });
});
