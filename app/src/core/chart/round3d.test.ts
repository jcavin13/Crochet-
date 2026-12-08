/**
 * Chart follow-up (round 3d): edgings worked crosswise in short rows, filet's first mesh, rows
 * worked without turning, turned rounds, split leg lists, a round of long loops that closes on
 * itself, and graduated points.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById, paramsFor } from '../params';
import type { Graph, Pattern } from '../graph';
import { generateSnowflake, SNOWFLAKE_BRANCH_PRESETS, SNOWFLAKE_PRESETS } from '../generate/snowflake';
import { layoutChart, startMarkPath } from './index';
import { planEdging } from './edging';
import type { ChartLayout, Pt } from './types';

const CORPUS = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));
const EARLIER = fileURLToPath(new URL('../../../../spec/fixtures/extra/earlier/', import.meta.url));
const FIX = fileURLToPath(new URL('../../../../spec/fixtures/', import.meta.url));
const load = (path: string): Pattern => {
  const r = compilePattern(readFileSync(path, 'utf8'));
  expect(r.pattern, path).toBeTruthy();
  return r.pattern!;
};
const lay = (p: Pattern) => layoutChart(p.graph, paramsFor(p));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const ids = (g: Graph, k: number) => Array.from({ length: g.rounds[k].last - g.rounds[k].first + 1 }, (_, i) => g.rounds[k].first + i);
const stitches = (g: Graph, k: number) => ids(g, k).filter((id) => g.nodes[id].type !== 'ch');

describe('an edging worked crosswise in short rows', () => {
  it.each([
    [CORPUS + 'vintage-kerzman-scallop-edging.cro', 5, 11],
    [EARLIER + 'hook_loop_edging.cro', 2, 7],
  ] as const)('%s: heading stacked up the length, each scallop fan standing on its loop', (file, units, fanN) => {
    const p = load(file);
    const g = p.graph;
    const plan = planEdging(g)!;
    expect(plan).toBeTruthy();
    const L = lay(p);
    expect(L.mode).toBe('rows');
    expect(L.edging).toEqual({ units });
    const heads = plan.rows.filter((r) => r.kind === 'head');
    const fans = plan.rows.flatMap((r) => (r.kind === 'fan' ? [r] : []));
    expect(fans.length).toBe(units);
    // the heading: one upright column, rising row by row (y up the chart is −y)
    const hx = heads.map((r) => L.nodes[r.hd].x);
    expect(Math.max(...hx) - Math.min(...hx)).toBeLessThan(0.01);
    for (let i = 1; i < heads.length; i++) expect(L.nodes[heads[i].hd].y).toBeLessThan(L.nodes[heads[i - 1].hd].y - 1);
    // the scallop rows' last stitches (into the hook-end loops): a second column outside the heading
    const ex = fans.map((r) => L.nodes[r.hd].x);
    expect(Math.max(...ex) - Math.min(...ex)).toBeLessThan(0.01);
    expect(ex[0]).toBeLessThan(hx[0] - 0.5);
    for (const f of fans) {
      expect(f.fan.length).toBe(fanN);
      const head = plan.rows[f.k - 1];
      if (head.kind !== 'head') throw new Error('heading row expected');
      // the loop out: its chains' centre; every fan stitch stands on the loop, its top further out
      const ch = head.arc.map((c) => L.nodes[c]);
      const C = { x: ch.reduce((a, q) => a + q.x, 0) / ch.length, y: ch.reduce((a, q) => a + q.y, 0) / ch.length };
      // (the loop: from the heading stitch's top through its chains to the attaching stitch's top)
      const path = [L.nodes[head.hd], ...ch, L.nodes[head.at]];
      const seg = (q: Pt, a: Pt, b: Pt) => {
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2));
        return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
      };
      const near = (q: Pt) => Math.min(...path.slice(1).map((b, i) => seg(q, path[i], b)));
      for (const id of f.fan) {
        const m = L.nodes[id];
        expect(m.legs.length).toBe(1);
        expect(near(m.legs[0]), `${L.rounds[f.k].label} ${id} on its loop`).toBeLessThan(0.3);
        expect(dist(m, C)).toBeGreaterThan(dist(m.legs[0], C));
        // beyond the heading, on the scallop side
        expect(m.x).toBeGreaterThan(hx[0] - 0.25);
      }
      // the fan's tops about a stitch apart
      for (let i = 1; i < f.fan.length; i++) expect(dist(L.nodes[f.fan[i]], L.nodes[f.fan[i - 1]])).toBeGreaterThan(0.5);
    }
    // each scallop above the one before (along the length), not off to the side: no staircase
    const cy = fans.map((f) => f.fan.reduce((a, id) => a + L.nodes[id].y, 0) / f.fan.length);
    const cx = fans.map((f) => f.fan.reduce((a, id) => a + L.nodes[id].x, 0) / f.fan.length);
    for (let i = 1; i < fans.length; i++) {
      expect(cy[i]).toBeLessThan(cy[i - 1] - 1.5);
      expect(Math.abs(cx[i] - cx[i - 1])).toBeLessThan(1);
    }
    expect(L.bounds.maxX - L.bounds.minX).toBeLessThan(10);
    // each attaching stitch stands on the scallop before (its leg on that fan stitch's top)
    for (const h of heads.slice(1)) {
      const a = g.nodes[h.at].into[0];
      if (!('node' in a)) throw new Error('node anchor expected');
      expect(dist(L.nodes[h.at].legs[0], L.nodes[a.node])).toBeLessThan(1e-6);
    }
    // row numbers at each row's start: heading rows beyond the hook-end loops, scallop rows beyond their fan
    for (const r of plan.rows) {
      const R = L.rounds[r.k];
      if (r.kind === 'head') expect(R.labelAt.x).toBeLessThan(Math.min(...ex) - 0.5);
      else expect(R.labelAt.x).toBeGreaterThan(hx[0] + 0.5);
    }
  });

  it('only edgings of that make are drawn so (no other corpus piece or fixture)', () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const q = d + f; return statSync(q).isDirectory() ? walk(q + '/') : q.endsWith('.cro') ? [q] : []; });
    const found: string[] = [];
    for (const f of [...walk(CORPUS), ...walk(FIX)]) {
      const r = compilePattern(readFileSync(f, 'utf8'));
      if (r.pattern && !r.pattern.graph.pieces?.length && planEdging(r.pattern.graph)) found.push(f.split('/').pop()!);
    }
    expect(found.sort()).toEqual(['hook_loop_edging.cro', 'vintage-kerzman-scallop-edging.cro']);
  });
});

describe('filet: the first mesh (plain base chains under the counting chain)', () => {
  it.each([CORPUS + 'vintage-kirchmaier-filet-insertion.cro', EARLIER + 'filet_band.cro'])('%s: Row 1 is an upright mesh, its turning chain a column on its base chain', (file) => {
    const p = load(file);
    const g = p.graph;
    const L = lay(p);
    const R1 = L.rounds[0];
    expect(R1.foundation).toBeDefined();
    // the counting chain: its chains drawn as a column (tch) standing on the chain it names
    const top = ids(g, 0).find((id) => g.nodes[id].role === 'tch' && g.nodes[id].countsAs)!;
    const a = g.nodes[top].into[0];
    if (!a || !('node' in a)) throw new Error('the counting chain names its base chain');
    const col = ids(g, 0).filter((id) => g.nodes[id].role === 'tch');
    for (const id of col) {
      expect(L.nodes[id].kind).toBe('tch');
      expect(Math.abs(L.nodes[id].x - L.nodes[a.node].x)).toBeLessThan(0.35);
      expect(L.nodes[id].y).toBeLessThan(L.nodes[a.node].y);
    }
    // the base chain is on the foundation line, the chains after it are not
    expect(a.node).toBeLessThanOrEqual(R1.foundation!);
    expect(col[0]).toBeGreaterThan(R1.foundation!);
    // every dc of Row 1 upright on the chain it is worked into, all at one height
    const dcs = stitches(g, 0);
    const ys = dcs.map((id) => L.nodes[id].y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.01);
    for (const id of dcs) {
      const m = L.nodes[id];
      expect(Math.abs(m.x - m.legs[0].x)).toBeLessThan(0.05);
    }
    // later rows: the mesh's columns line up with Row 1's
    const xs1 = new Set(dcs.map((id) => Math.round(L.nodes[id].x * 10)));
    const dc3 = stitches(g, 2).filter((id) => g.nodes[id].type === 'dc');
    const hit = dc3.filter((id) => [...xs1].some((x) => Math.abs(x - L.nodes[id].x * 10) < 1.5)).length;
    expect(hit / dc3.length).toBeGreaterThan(0.6);
  });
});

describe('rows worked without turning', () => {
  it('every row runs the same way, its number at its start, all on one side', () => {
    const p = load(EARLIER + 'unturned_rows.cro');
    const L = lay(p);
    const rows = L.rounds.filter((R) => R.kind === 'row');
    expect(rows.length).toBe(4);
    expect(new Set(rows.map((R) => R.dir)).size).toBe(1);
    const xs = rows.map((R) => R.labelAt.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.01);
    // the start side: before the first stitch of every row
    for (const R of rows) {
      const course = L.nodes.slice(R.first, R.last + 1).filter((n) => n.course && n.kind === 'stitch');
      const first = course[0];
      expect(R.dir * (R.labelAt.x - first.x)).toBeLessThan(0);
    }
  });
});

describe('turned rounds with the rotated start', () => {
  it('turned_hexagon: alternate directions, each round starting at the join before it, six-fold', () => {
    const p = load(EARLIER + 'turned_hexagon.cro');
    const g = p.graph;
    const L = lay(p);
    expect(L.mode).toBe('radial');
    expect(L.rounds.slice(1).map((R) => R.dir)).toEqual([-1, 1, -1].map((d) => d * L.rounds[0].dir));
    const ang = (q: Pt) => Math.atan2(-q.y, q.x);
    for (let k = 1; k < g.rounds.length; k++) {
      // "dc in same st as join": the round's first stitch stands on the stitch the last round joined into
      const st = stitches(g, k)[0];
      const a = g.nodes[st].into[0];
      if (!('node' in a)) throw new Error('node anchor expected');
      const d = Math.abs(((ang(L.nodes[st]) - ang(L.nodes[a.node]) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      expect(d).toBeLessThan(0.35);
    }
    expect(L.shape?.kind).toBe('polygon');
  });
});

describe('leg lists: legs apart, or into an earlier round', () => {
  it('split_legs: each tog / cluster draws its legs converging to one top, each leg on its own anchor', () => {
    const p = load(EARLIER + 'split_legs.cro');
    const g = p.graph;
    const L = lay(p);
    const anchor = (a: Graph['nodes'][number]['into'][number]): Pt => {
      if ('node' in a) return L.nodes[a.node];
      const ch = g.spaces[a.space].chains.map((c) => L.nodes[c]);
      return { x: ch.reduce((s, q) => s + q.x, 0) / ch.length, y: ch.reduce((s, q) => s + q.y, 0) / ch.length };
    };
    let n = 0;
    for (const nd of g.nodes) {
      if (nd.into.length < 2) continue;
      const m = L.nodes[nd.id];
      expect(m.legs.length).toBe(nd.into.length);
      n++;
      const r = (q: Pt) => Math.hypot(q.x, q.y);
      // one top, beyond every leg; legs on (or beside) their anchors
      for (let l = 0; l < nd.into.length; l++) {
        expect(r(m)).toBeGreaterThan(r(m.legs[l]) + 0.5);
        expect(dist(m.legs[l], anchor(nd.into[l]))).toBeLessThan(1.6);
      }
      // the top between its outermost legs (angularly): the legs converge on it
      const ang = (q: Pt) => Math.atan2(-q.y, q.x);
      const la = m.legs.map(ang), t = ang(m);
      const rel = la.map((a) => Math.atan2(Math.sin(a - t), Math.cos(a - t)));
      expect(Math.min(...rel)).toBeLessThan(0.05);
      expect(Math.max(...rel)).toBeGreaterThan(-0.05);
      // the tr2tog over the sc: its legs two targets apart, well apart on the chart
      if (nd.into.every((a) => 'space' in a)) expect(dist(m.legs[0], m.legs[m.legs.length - 1])).toBeGreaterThan(1.5);
    }
    expect(n).toBe(12);
  });
});

describe('a round of long loops that closes on itself', () => {
  it('Irish rosette Rnd 4: level (not a spiral), six-fold, each sc on its ch-2 space', () => {
    const p = load(CORPUS + 'vintage-irish-rosette-6.cro');
    const g = p.graph;
    const L = lay(p);
    const R = L.rounds[3];
    expect(R.continuous).toBeFalsy();
    const sc = stitches(g, 3);
    expect(sc.length).toBe(6);
    const rr = sc.map((id) => Math.hypot(L.nodes[id].x, L.nodes[id].y));
    expect(Math.max(...rr) - Math.min(...rr)).toBeLessThan(1e-6);
    const ang = sc.map((id) => Math.atan2(-L.nodes[id].y, L.nodes[id].x)).sort((a, b) => a - b);
    for (let i = 1; i < 6; i++) expect(Math.abs(ang[i] - ang[i - 1] - Math.PI / 3)).toBeLessThan(0.03);
    for (const id of sc) {
      const a = g.nodes[id].into[0];
      if (!('space' in a)) throw new Error('space anchor expected');
      const ch = g.spaces[a.space].chains.map((c) => L.nodes[c]);
      const c = { x: ch.reduce((s, q) => s + q.x, 0) / ch.length, y: ch.reduce((s, q) => s + q.y, 0) / ch.length };
      expect(dist(L.nodes[id], c)).toBeLessThan(1.1);
    }
    // the loops arc out just beyond the sc, not far round the piece
    const apex = L.spaces.filter((s) => s.round === 3).map((s) => s.apex);
    expect(Math.max(...apex.slice(1))).toBeLessThan(rr[0] + 1.5);
  });

  it('spiral rounds (unjoined one after another) are level rings, n-fold, each start marked', () => {
    const text = ['title: spiral', 'terms: US', 'params: worsted-4_5.0mm', '', 'Rnd 1: mr, 6 sc in ring. (6)', 'Rnd 2: 2 sc in each st around. (12)', 'Rnd 3: *sc in next st, 2 sc in next st* x6. (18)', 'Rnd 4: *sc in next 2 sts, 2 sc in next st* x6. (24)'].join('\n') + '\n';
    const p = compilePattern(text).pattern!;
    const L = lay(p);
    for (const R of L.rounds) {
      expect(R.continuous, R.label).toBe(true);
      expect(startMarkPath(L, R), R.label).not.toBe('');
      const rr = stitches(p.graph, R.index).map((id) => Math.hypot(L.nodes[id].x, L.nodes[id].y));
      expect(Math.max(...rr) - Math.min(...rr), R.label).toBeLessThan(1e-6);
    }
  });

  it("Beeton's 28-fold wheel (unjoined rounds of tall stitches): every double long the same length, no seam step, 28-fold", () => {
    const p = load(CORPUS + 'vintage-beeton-doyley-gap-wheel-28.cro');
    const g = p.graph, L = lay(p);
    const tops = (k: number) => stitches(g, k).filter((id) => L.nodes[id].kind === 'stitch');
    const dtr = tops(0);
    expect(dtr.length).toBe(28);
    const len = dtr.map((id) => dist(L.nodes[id], L.nodes[id].legs[0]));
    expect(Math.max(...len) - Math.min(...len)).toBeLessThan(1e-6);
    for (let k = 0; k < g.rounds.length; k++) {
      const st = tops(k);
      const rr = st.map((id) => Math.hypot(L.nodes[id].x, L.nodes[id].y));
      // one radius per stitch kind and place in the repeat: a round's tops take at most 2 radii (the outer tr of a 3-tr fan), none a seam step
      const uniq = [...new Set(rr.map((r) => r.toFixed(4)))];
      expect(uniq.length, g.rounds[k].label).toBeLessThanOrEqual(2);
      // 28-fold: turning the round by 1/28 of a turn maps its tops onto its tops
      const a = (2 * Math.PI) / 28, c = Math.cos(a), s = Math.sin(a);
      for (const id of st) {
        const m = L.nodes[id], x = m.x * c + m.y * s, y = -m.x * s + m.y * c;
        expect(Math.min(...st.map((q) => Math.hypot(L.nodes[q].x - x, L.nodes[q].y - y))), g.rounds[k].label).toBeLessThan(1e-3);
      }
      // rounds 1-4 run on; the last is closed with a slip stitch
      expect(!!L.rounds[k].continuous, g.rounds[k].label).toBe(k < 4);
    }
  });
});

describe('graduated points', () => {
  it('Beeton point rosette: dc, tr, dtr, trtr worked down each point grow in length (no 1.3 cap)', () => {
    const p = load(CORPUS + 'vintage-beeton-point-rosette-11.cro');
    const L = lay(p);
    const back = L.nodes.filter((m) => m.arm === 'back' && m.kind === 'stitch');
    expect(back.length).toBe(44);
    const len = (m: (typeof back)[number]) => dist(m, m.legs[0]);
    let longest = 0;
    for (let i = 0; i + 3 < back.length; i += 4) {
      const q = back.slice(i, i + 4).map(len);
      for (let j = 1; j < 4; j++) expect(q[j]).toBeGreaterThan(q[j - 1] + 0.15);
      longest = Math.max(longest, q[3]);
    }
    expect(longest).toBeGreaterThan(1.6);
  });

  it('snowflake presets keep the cap: stitches worked back along a spine are at most 1.3 long', () => {
    const th = paramSetById('thread-10_1.5mm')!;
    for (const pr of [...SNOWFLAKE_PRESETS, ...SNOWFLAKE_BRANCH_PRESETS]) {
      const L: ChartLayout = layoutChart(generateSnowflake(pr.spec, th).pattern!.graph, th);
      for (const m of L.nodes) if ((m.arm === 'back' || m.arm === 'side') && m.kind === 'stitch') for (const l of m.legs) expect(dist(m, l), `${pr.id} ${m.id}`).toBeLessThanOrEqual(1.3 + 1e-6);
    }
  });
});
