/**
 * The finished chart against the stitch graph (check.ts): deliberately wrong layouts of real
 * patterns are caught, correct charts are not flagged, and the charts whose stitches used to be
 * drawn one on the other stay apart.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { analyzeFlatness } from '../flatness';
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { chartFaults, chartVerdict, layoutChart } from './index';
import type { ChartLayout, ChartNode } from './types';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const compile = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.pattern, r.diagnostics.map((d) => d.message).join('; ')).toBeTruthy();
  return r.pattern!;
};
const load = (rel: string) => compile(readFileSync(ROOT + rel, 'utf8'));
const lay = (p: Pattern) => layoutChart(p.graph, paramsFor(p));
const gapOf = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

// --- wrong layouts (audit 2026-12-22, Question 6)
let seed = 1;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const byRound = (L: ChartLayout, f: (ns: ChartNode[]) => void) => { for (const r of L.rounds) if (r.first >= 0) f(L.nodes.slice(r.first, r.last + 1).filter(Boolean)); };
const turn = (p: { x: number; y: number }, a: number) => { const x = p.x * Math.cos(a) - p.y * Math.sin(a), y = p.x * Math.sin(a) + p.y * Math.cos(a); p.x = x; p.y = y; };
const reach = (L: ChartLayout) => Math.max(...L.nodes.map((n) => Math.hypot(n.x, n.y)));
const shiftLegs = (by: number) => (L: ChartLayout) => byRound(L, (ns) => {
  const s = ns.filter((n) => n.legs.length), l = s.map((n) => n.legs);
  s.forEach((n, i) => { n.legs = l[(i + by) % s.length]; });
});
const WRONG: Record<string, (L: ChartLayout) => void> = {
  'every stitch at the centre': (L) => { for (const n of L.nodes) { n.x = n.y = 0; n.legs = n.legs.map(() => ({ x: 0, y: 0 })); } },
  'coordinates not numbers': (L) => { for (const n of L.nodes) n.x = NaN; },
  'last round missing': (L) => { const r = L.rounds[L.rounds.length - 1]; for (let i = r.first; i <= r.last; i++) L.nodes[i] = undefined as never; },
  'every second stitch missing': (L) => { L.nodes.forEach((_, i) => { if (i % 2) L.nodes[i] = undefined as never; }); },
  'each round shuffled': (L) => byRound(L, (ns) => {
    const p = ns.map((n) => ({ x: n.x, y: n.y, legs: n.legs, rot: n.rot }));
    for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    ns.forEach((n, i) => Object.assign(n, p[i]));
  }),
  'each round spun off its base': (L) => { let k = 0; byRound(L, (ns) => { const a = 0.9 * ++k; for (const n of ns) { turn(n, a); n.legs = n.legs.map((q) => ({ ...q })); n.legs.forEach((q) => turn(q, a)); } }); },
  'rounds inside out': (L) => {
    const m = reach(L), f = (p: { x: number; y: number }) => { const h = Math.hypot(p.x, p.y) || 1e-9, k = (m - h) / h; return { x: p.x * k, y: p.y * k }; };
    for (const n of L.nodes) { Object.assign(n, f(n)); n.legs = n.legs.map(f); }
  },
  'every stem one stitch along': shiftLegs(1),
  'every stem three stitches along': shiftLegs(3),
  'every stem to the centre': (L) => { for (const n of L.nodes) n.legs = n.legs.map(() => ({ x: 0, y: 0 })); },
  'every symbol a treble': (L) => { for (const n of L.nodes) if (n.kind === 'stitch') { n.type = 'tr'; n.symbol = { ...n.symbol, key: 'tr', base: 'tr', hatches: 2, legs: 1 }; } },
  'tops at random': (L) => { const m = reach(L); for (const n of L.nodes) { n.x = (rnd() * 2 - 1) * m; n.y = (rnd() * 2 - 1) * m; } },
};

const FIXTURES = readdirSync(`${ROOT}spec/fixtures`).filter((f) => f.endsWith('.cro')).map((f) => `spec/fixtures/${f}`);
const CORPUS = readdirSync(`${ROOT}data/corpus`).filter((f) => f.endsWith('.cro')).map((f) => `data/corpus/${f}`);

describe('chartFaults: a wrong layout is caught, whatever is wrong with it', () => {
  const files = [...FIXTURES, ...CORPUS.filter((_, i) => i % 6 === 0)];
  it.each(Object.keys(WRONG))('%s', (what) => {
    for (const f of files) {
      const p = load(f), L = lay(p);
      if (p.graph.nodes.length > 1500) continue;
      expect(chartFaults(L, p.graph), `${f} as drawn`).toEqual([]);
      const W = structuredClone(L);
      WRONG[what](W);
      const v = chartVerdict(W, p.graph);
      expect(v.faithful, `${f}: ${what}`).toBe(false);
      expect(v.unusable.length, `${f}: ${what}`).toBeGreaterThan(0);
    }
  });

  it('one stitch wrong is found, and named', () => {
    const p = load('spec/fixtures/flat_dc_circle.cro'), base = lay(p);
    const R = base.rounds[base.rounds.length - 1];
    const id = base.nodes.slice(R.first, R.last + 1).filter((n) => n.kind === 'stitch')[5].id;
    const cases: [string, (n: ChartNode, L: ChartLayout) => void][] = [
      ['foot', (n, L) => { n.legs = L.nodes[id + 1].legs; }],
      ['symbol', (n) => { n.type = 'hdc'; }],
      ['place', (n) => { n.legs = [{ x: NaN, y: 0 }]; }],
      ['missing', (n, L) => { L.nodes[id] = undefined as never; }],
      ['missing', (n) => { n.round--; }],
      ['overlap', (n, L) => { const m = L.nodes[id + 1]; n.x = m.x; n.y = m.y; }],
    ];
    for (const [kind, f] of cases) {
      const L = structuredClone(base);
      f(L.nodes[id], L);
      const got = chartFaults(L, p.graph).filter((x) => x.kind === kind);
      expect(got, kind).toHaveLength(1);
      expect(got[0].round).toBe(R.index);
      expect(got[0].nodes.length === 1 && Math.abs(got[0].nodes[0] - id) <= 1, kind).toBe(true);
    }
  });

  it('a stitch between two stitches must start at the gap, not at the first of them', () => {
    const p = load('data/corpus/vintage-beeton-doyley-gap-wheel-28.cro'), L = lay(p);
    expect(chartFaults(L, p.graph)).toEqual([]);
    let n = 0;
    for (const nd of p.graph.nodes) {
      const a = nd.into[0];
      if (!a || !('node' in a) || a.between === undefined) continue;
      L.nodes[nd.id].legs = [{ x: L.nodes[a.node].x, y: L.nodes[a.node].y }];
      n++;
    }
    expect(n).toBe(56);
    const f = chartFaults(L, p.graph).find((x) => x.kind === 'foot');
    expect(f?.nodes).toHaveLength(56);
  });

  it('without the graph the verdict is what it was: the tangle test alone', () => {
    const p = load('spec/fixtures/flat_dc_circle.cro'), L = lay(p);
    WRONG['every stem three stitches along'](L);
    expect(chartVerdict(L).faults).toEqual([]);
  });
});

describe('chartFaults: correct charts are not flagged', () => {
  it('no chart of the corpus has a fault', () => {
    const bad = CORPUS.flatMap((f) => { const p = load(f); return chartFaults(lay(p), p.graph).map((x) => `${f}: round ${x.round + 1} ${x.kind} ${x.nodes.length}/${x.of}`); });
    expect(bad).toEqual([]);
  }, 60_000);

  it('the two leaf doilies whose outer rounds cross each other are too crowded to show', () => {
    for (const [f, round] of [['white-mat-leaves-8', 8], ['kerzman-leaf-rosette-8', 10]] as const) {
      const p = load(`data/presets/doily/after-vintage-${f}.cro`), v = chartVerdict(lay(p), p.graph);
      expect(v.failing).toEqual([]);
      expect(new Set(v.faults.map((x) => x.kind))).toEqual(new Set(['crowded']));
      expect(v.unusable[0]).toBe(round - 1);
    }
  });

  it('a few crosses touching at the open corner of a frame: noted, the chart still shown', () => {
    // (as it was drawn until mitre.ts kept a corner's increases apart: the two crosses of "2 sc in
    // next st" at the start of Rows 2 and 4 put back one on the other)
    const p = load('data/presets/edging/frame-crab.cro'), L = lay(p);
    expect(chartVerdict(L, p.graph).faults).toEqual([]);
    for (const k of [1, 3]) {
      const [a, b] = L.nodes.slice(L.rounds[k].first).filter((n) => n.kind === 'stitch');
      expect(p.graph.nodes[a.id].into).toEqual(p.graph.nodes[b.id].into);
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, cx: (a.cx + b.cx) / 2, cy: (a.cy + b.cy) / 2 };
      Object.assign(a, m); Object.assign(b, { ...m, x: m.x + 0.05, cx: m.cx + 0.05 });
    }
    const v = chartVerdict(L, p.graph);
    expect(v.faults.map((x) => x.kind)).toEqual(['overlap', 'overlap']);
    expect(v.faithful).toBe(false);
    expect(v.unusable).toEqual([]);
  });
});

describe('stitches in one place are drawn apart', () => {
  /** every pair of a round's stitches worked into the same single stitch or chain */
  const pairs = (p: Pattern) => {
    const by = new Map<string, number[]>();
    for (const nd of p.graph.nodes) if (nd.into.length === 1 && nd.type !== 'slst' && nd.type !== 'ch') { const k = `${nd.round}|${JSON.stringify(nd.into[0])}`; by.set(k, [...(by.get(k) ?? []), nd.id]); }
    return [...by.values()].filter((l) => l.length > 1);
  };

  it('Vs on a leaf worked round both sides of its chain (C6)', () => {
    for (const f of ['white-mat-leaves-8', 'kerzman-leaf-rosette-8']) {
      const p = load(`data/presets/doily/after-vintage-${f}.cro`), L = lay(p);
      const vs = pairs(p).filter((l) => l[1] - l[0] > 1);
      expect(vs.length).toBeGreaterThan(20);
      for (const l of vs) for (let i = 1; i < l.length; i++) expect(gapOf(L.nodes[l[i - 1]], L.nodes[l[i]]), `${f}: ${l[i - 1]} and ${l[i]}`).toBeGreaterThan(0.25);
    }
  });

  it('a V in a stitch of a fan of the row below', () => {
    const p = compile(['title: fans', 'params: worsted-4_5.0mm',
      'Row 1: ch 27, dc in 4th ch from hook (skipped ch count as dc), dc in each ch across. (25)',
      'Row 2: ch 1, sc in next st, *sk next 3 sts, 7 dc in next st, sk next 3 sts, sc in next st* x3. (25)',
      'Row 3: ch 4 (counts as tr), *sk next st, (tr, ch 1, tr) in next st, sk next st, tr in next st* x6. (19, 6 ch-1 sps)'].join('\n'));
    const L = lay(p), vs = pairs(p).filter((l) => l.length === 2 && p.graph.nodes[l[0]].round === p.graph.rounds.length - 1);
    expect(vs).toHaveLength(6);
    for (const [a, b] of vs) expect(gapOf(L.nodes[a], L.nodes[b])).toBeGreaterThan(0.5);
    expect(chartFaults(L, p.graph)).toEqual([]);
  });

  it('stitches of two rounds in one place, and the filled meshes of a frame', () => {
    for (const f of ['data/corpus/vintage-beeton-doyley-star-petals-8.cro', 'data/presets/edging/frame-filet.cro', 'data/presets/edging/frame-filet-2.cro']) {
      const p = load(f), S = lay(p).nodes.filter((n) => n.kind === 'stitch');
      for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) if (gapOf(S[i], S[j]) < 0.05) throw new Error(`${f}: ${S[i].id} on ${S[j].id}`);
    }
  });

  it("a piece's round worked into another piece's round is drawn as its own stitches", () => {
    const p = load('spec/fixtures/extra/n10/skirt_free_loops.cro'), L = lay(p);
    const R = p.graph.rounds[5];
    for (let id = R.first; id <= R.last; id++) expect([L.nodes[id].kind, L.nodes[id].symbol.base]).toEqual(['stitch', 'sc']);
    expect(chartFaults(L, p.graph)).toEqual([]);
  });
});

describe('the flatness band is judged by the rule the list beside it shows (v0.4.4)', () => {
  it.each(['ring_overcrowded', 'points_crowded'])('%s', (f) => {
    const p = load(`spec/fixtures/extra/flatness/${f}.cro`), pr = paramsFor(p);
    const list = analyzeFlatness(p.graph, pr, { rule: 'v0.4.4' }).rounds.map((r) => r.class);
    expect(list).toContain('ruffle');
    expect(layoutChart(p.graph, pr).rounds.map((r) => r.flat?.class)).toEqual(list);
  });
});
