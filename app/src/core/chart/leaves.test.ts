/**
 * Leaves and stacked tiers, drawn as in a hand-drawn chart: a leaf's chain spine points outward with
 * stitches standing on both sides of it (those worked into its other side mirrored across it), its
 * tip fanned; rounds worked round leaves follow the leaf outline, not a circle; tiers of points
 * stacked over each other stand apart and the ones behind are drawn as a layer behind.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { withinBudget } from './timing';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import type { Pattern } from '../graph';
import { layoutChart } from './index';
import type { ChartArm, ChartLayout, ChartNode } from './types';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const load = (path: string): Pattern => {
  const r = compilePattern(readFileSync(`${ROOT}${path}`, 'utf8'));
  expect(r.pattern, path).toBeTruthy();
  return r.pattern!;
};
const lay = (p: Pattern) => layoutChart(p.graph, paramsFor(p));
const roundNodes = (L: ChartLayout, k: number) => L.nodes.slice(L.rounds[k].first, L.rounds[k].last + 1);
const cross = (u: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) =>
  u.x * (b.y - a.y) - u.y * (b.x - a.x);
const TAU = Math.PI * 2;
/** angular distance between two directions, in [0, π] */
const angDist = (a: number, b: number) => {
  const d = (((a - b) % TAU) + TAU) % TAU;
  return Math.min(d, TAU - d);
};

/** the way a leaf's spine points: from its first chain to its tip */
const spineDir = (L: ChartLayout, a: ChartArm) => {
  const b = L.nodes[a.spine[0]], t = L.nodes[a.tip[0] ?? a.spine[a.spine.length - 1]];
  const l = Math.hypot(t.x - b.x, t.y - b.y) || 1;
  return { x: (t.x - b.x) / l, y: (t.y - b.y) / l };
};
const dirAngle = (u: { x: number; y: number }) => Math.atan2(u.y, u.x);

const POINTED = 'spec/fixtures/extra/earlier/pointed_leaves.cro';
const KERZMAN = 'data/corpus/vintage-kerzman-leaf-rosette-8.cro';
const POINT_STAR = 'data/corpus/vintage-beeton-doyley-point-star-6.cro';
const STAR_PETALS = 'data/corpus/vintage-beeton-doyley-star-petals-8.cro';
const LAYERED_ROSE = 'data/corpus/vintage-beeton-doyley-layered-rose-6.cro';
const MAT_LEAVES = 'data/corpus/vintage-white-mat-leaves-8.cro';

/**
 * Stitches of round `k + 1` worked into the other side of a leaf's spine chain (round `k`) stand on
 * the other side of the spine from those worked into the chain itself.
 */
function expectMirrored(p: Pattern, L: ChartLayout, k: number) {
  const g = p.graph;
  const arms = L.rounds[k].arms!;
  expect(arms.length).toBeGreaterThan(0);
  const armOf = (id: number) => arms.find((a) => a.first <= id && id <= a.last);
  let checked = 0;
  for (const n of roundNodes(L, k + 1)) {
    if (n.arm !== 'side') continue;
    const a0 = g.nodes[n.id].into[0];
    if (!a0 || !('node' in a0) || a0.part !== 'base') continue;
    const c = a0.node, arm = armOf(c);
    if (!arm || L.nodes[c].arm !== 'spine') continue;
    const u = spineDir(L, arm);
    // the first side: stitches of the leaf's own round worked into the same chain
    const first = L.nodes.slice(arm.first, arm.last + 1).filter((m) => {
      const b = g.nodes[m.id].into[0];
      return m.kind !== 'chain' && b && 'node' in b && b.node === c && !b.part;
    });
    if (!first.length) continue;
    const C = L.nodes[c];
    const mine = cross(u, C, n), theirs = cross(u, C, first[0]);
    expect(Math.sign(mine), `${L.rounds[k + 1].label} st ${n.id} on the other side of spine ch ${c}`).toBe(-Math.sign(theirs));
    expect(Math.abs(mine)).toBeGreaterThan(0.2);
    checked++;
  }
  expect(checked).toBeGreaterThan(arms.length * 3);
}

/** Stitches worked into the far side of a leaf's tip chain fan out round the tip. */
function expectTipFan(p: Pattern, L: ChartLayout, k: number) {
  const g = p.graph;
  const fans = new Map<number, ChartNode[]>();
  for (const n of roundNodes(L, k + 1)) {
    const a0 = g.nodes[n.id].into[0];
    if (n.kind === 'chain' || !a0 || !('node' in a0) || L.nodes[a0.node]?.arm !== 'tip') continue;
    fans.set(a0.node, [...(fans.get(a0.node) ?? []), n]);
  }
  const arms = L.rounds[k].arms!;
  const many = [...fans.values()].filter((f) => f.length >= 3);
  expect(many.length).toBe(arms.length);
  for (const [tip, f] of fans) {
    if (f.length < 3) continue;
    const T = L.nodes[tip];
    const arm = arms.find((a) => a.first <= tip && tip <= a.last)!;
    const dirs = f.map((n) => Math.atan2(n.y - T.y, n.x - T.x));
    const spread = Math.max(...dirs.map((d) => angDist(d, dirs[0])));
    expect(spread, `fan at tip ${tip}`).toBeGreaterThan(0.8);
    // the middle of the fan points on out along the leaf
    const mid = f[(f.length - 1) >> 1];
    expect(angDist(Math.atan2(mid.y - T.y, mid.x - T.x), dirAngle(spineDir(L, arm)))).toBeLessThan(0.6);
  }
}

/** Each stitch worked into a chain loop of round `k − 1` stands on that loop, not on a ring of its own. */
function expectOnLoops(p: Pattern, L: ChartLayout, k: number, near = 0.6) {
  const g = p.graph;
  let n = 0;
  for (const m of roundNodes(L, k)) {
    const a0 = g.nodes[m.id].into[0];
    if (m.kind === 'chain' || !a0 || 'node' in a0) continue;
    const sp = g.spaces[a0.space];
    if (!sp || sp.kind === 'ring' || !sp.chains.length) continue;
    const leg = m.legs[0] ?? { x: m.x, y: m.y };
    const d = Math.min(...sp.chains.map((c) => Math.hypot(L.nodes[c].x - leg.x, L.nodes[c].y - leg.y)));
    expect(d, `${L.rounds[k].label} st ${m.id} on its loop`).toBeLessThan(near);
    // and stands its own height off the loop (not pulled out to a ring of its own)
    const top = Math.min(...sp.chains.map((c) => Math.hypot(L.nodes[c].x - m.x, L.nodes[c].y - m.y)));
    expect(top, `${L.rounds[k].label} st ${m.id} stands by its loop`).toBeLessThan(2.2);
    n++;
  }
  expect(n).toBeGreaterThan(0);
}

describe('pointed leaves: a chain spine with stitches on both sides', () => {
  const p = load(POINTED);
  const L = lay(p);
  it('the leaf round has one outward arm per leaf', () => {
    expect(L.rounds[1].arms!.length).toBe(6);
    for (const a of L.rounds[1].arms!) expect(a.r1 - a.r0).toBeGreaterThan(3);
  });
  it('stitches up the other side of the chain are mirrored across the spine', () => expectMirrored(p, L, 1));
  it('the stitches round the tip fan out', () => expectTipFan(p, L, 1));
  it('the round worked round the leaves follows their outline', () => {
    expect(L.rounds[2].pointed).toBe(true);
    const r = roundNodes(L, 2).map((n) => Math.hypot(n.x, n.y));
    expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(3);
  });
});

describe('Kerzman leaf rosette: leaves front and back', () => {
  const p = load(KERZMAN);
  const L = lay(p);
  it('Rnd 4 and Rnd 6 make eight leaves each, the back ones between the front ones', () => {
    const f = L.rounds[3].arms!, b = L.rounds[5].arms!;
    expect(f.length).toBe(8);
    expect(b.length).toBe(8);
    const sp = TAU / 8;
    for (const a of b) {
      const d = Math.min(...f.map((c) => angDist(dirAngle(spineDir(L, a)), dirAngle(spineDir(L, c)))));
      expect(d).toBeGreaterThan(sp * 0.35);
    }
  });
  it('the second side of each leaf is mirrored across its spine (front and back)', () => {
    expectMirrored(p, L, 3);
    expectMirrored(p, L, 5);
  });
  it('the leaves worked behind are drawn behind, the front ones are not', () => {
    for (const k of [3, 4]) expect(roundNodes(L, k).some((n) => n.behind)).toBe(false);
    for (const k of [5, 6]) expect(roundNodes(L, k).every((n) => n.behind)).toBe(true);
  });
  it('the leaves are not radial spikes: each leaf is wide', () => {
    for (const a of L.rounds[3].arms!) {
      const u = spineDir(L, a);
      const o = { x: 0, y: 0 };
      const w = L.nodes.slice(a.first, a.last + 1).map((n) => cross(u, o, n));
      const side = roundNodes(L, 4).filter((n) => n.arm === 'side' && angDist(Math.atan2(n.y, n.x), dirAngle(u)) < 0.3);
      const all = [...w, ...side.map((n) => cross(u, o, n))];
      expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(1.5);
    }
  });
});

describe('point star: Rnd 5 fans sit on the loops round the points', () => {
  const p = load(POINT_STAR);
  const L = lay(p);
  it('each stitch stands on the loop it is worked into', () => expectOnLoops(p, L, 4));
  it('Rnd 5 is not one wide ring', () => {
    const r = roundNodes(L, 4).filter((n) => n.kind !== 'chain').map((n) => Math.hypot(n.x, n.y));
    expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(4);
  });
});

describe('star petals: stacked tiers of points stand apart', () => {
  const p = load(STAR_PETALS);
  const L = lay(p);
  const tiers = L.rounds.filter((r) => r.arms?.length);
  it('has five tiers of eight points', () => {
    expect(tiers.length).toBe(5);
    for (const t of tiers) expect(t.arms!.length).toBe(8);
  });
  it('no two tiers that overlap point along the same spoke', () => {
    const sp = TAU / 8;
    let pairs = 0;
    for (let i = 0; i < tiers.length; i++)
      for (let j = i + 1; j < tiers.length; j++) {
        const A = tiers[i].arms!, B = tiers[j].arms!;
        // (a tier wholly outside another, past its tips, may stand on its spokes)
        if (Math.min(...B.map((b) => b.r0)) > Math.max(...A.map((a) => a.r1)) - 1) continue;
        pairs++;
        const d = Math.min(...tiers[i].arms!.flatMap((a) => tiers[j].arms!.map((b) => angDist(a.s, b.s))));
        expect(d, `${tiers[i].label} vs ${tiers[j].label}`).toBeGreaterThan(sp * 0.15);
      }
    expect(pairs).toBeGreaterThanOrEqual(6);
  });
  it('each tier is turned by the same amount at every point (the star stays symmetric)', () => {
    for (const t of tiers) {
      const a = t.arms!.map((x) => x.s);
      for (let i = 1; i < a.length; i++) expect(angDist(a[i] - a[i - 1], TAU / 8)).toBeLessThan(0.02);
    }
  });
  it('tiers stacked on earlier ones are drawn behind', () => {
    const behindTiers = tiers.filter((t) => L.nodes.slice(t.first, t.last + 1).filter((n) => n.behind).length > (t.last - t.first) / 2);
    expect(behindTiers.length).toBeGreaterThanOrEqual(2);
    // the first tier is in front
    expect(L.nodes.slice(tiers[0].first, tiers[0].last + 1).some((n) => n.behind)).toBe(false);
  });
});

describe('layered rose and white mat: stitches worked round loops follow the loops', () => {
  it('layered rose: each tier of petals stands on the loops behind it', () => {
    const p = load(LAYERED_ROSE);
    const L = lay(p);
    for (const k of [3, 5, 7]) expectOnLoops(p, L, k, 0.7);
  });
  it('white mat: the loops round the leaves run from leaf to leaf, outside the leaves', () => {
    const p = load(MAT_LEAVES);
    const L = lay(p);
    const leafR = Math.max(...L.rounds.filter((r) => r.arms?.length).flatMap((r) => r.arms!.map((a) => a.r1)));
    const next = L.rounds.find((r) => r.index > L.rounds.findIndex((q) => q.arms?.length) && !r.arms?.length && r.pointed);
    expect(next).toBeTruthy();
    const ns = L.nodes.slice(next!.first, next!.last + 1);
    const r = ns.map((n) => Math.hypot(n.x, n.y));
    // not a ring cutting through the leaves
    expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(2);
    expect(Math.max(...r)).toBeGreaterThan(leafR * 0.9);
  });
});

describe('leaves and tiers: deterministic and fast', () => {
  for (const f of [KERZMAN, POINT_STAR, STAR_PETALS, LAYERED_ROSE, MAT_LEAVES, POINTED]) {
    it(`${f.split('/').pop()} lays out the same each time, well under 100 ms`, () => {
      const p = load(f);
      const P = paramsFor(p);
      const a = JSON.stringify(layoutChart(p.graph, P));
      // (best of several runs against a reference workload timed alongside: timing.ts)
      const r = withinBudget(() => layoutChart(p.graph, P), 100, 7, (L, i) => { if (i === 0) expect(JSON.stringify(L)).toBe(a); });
      expect(r.ok, r.seen).toBe(true);
    });
  }
});
