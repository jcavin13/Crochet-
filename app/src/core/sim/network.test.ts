// Network parity with the lab reference builder (crolab.network, metric variant): the anti-drift
// contract. L and k are compared within 1e-6 relative (plus the 5e-7 rounding of the file). Reference files: spec/fixtures/<name>.network.json (python -m crolab.export_network).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Pattern } from '../graph';
import { paramsFor, simConfig } from '../params';
import { Placer } from './solve';
import { buildNetwork, KIND_NAMES, seamSlipStitches, springsOf, type Network } from './network';
import { armBases, findLeaves } from './spine';

const spec = fileURLToPath(new URL('../../../../spec/', import.meta.url));
const fixtures = spec + 'fixtures/';

type Row = [number, number, number, number, number, number];
interface RefFile {
  name: string; params: string; n_nodes: number; n_particles: number; n_springs: number;
  counts: Record<string, number>; n_slack: number; springs?: Row[];
  summary?: { sum_L: number; sum_k: number; sum_iL: number; sum_jk: number; pairs_hash: number; checksum: number };
  placement?: { round: number; before: ([number, number, number] | null)[]; after: Record<string, [number, number, number]> };
}

const r6 = (x: number) => { const v = Math.round(x * 1e6) / 1e6; return v === 0 ? 0 : v; };

function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let q = 0; q < text.length; q++) { h ^= text.charCodeAt(q); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

function rows(net: Network): Row[] {
  return springsOf(net).map((s) => [s.i, s.j, s.L, s.k, s.kind, s.slack ? 1 : 0] as Row)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

const extra = fixtures + 'extra/';
const extraNames = existsSync(extra) ? readdirSync(extra).filter((f) => f.endsWith('.network.json')).map((f) => f.slice(0, -'.network.json'.length)) : [];
// leaf references (SPEC_NOTES N17): vintage pieces with leaves among the blocking references
const leafDir = extra + 'blocking/';
const leafNames = existsSync(leafDir) ? readdirSync(leafDir).filter((f) => f.endsWith('.network.json')).map((f) => f.slice(0, -'.network.json'.length)) : [];
const names = [...readdirSync(fixtures).filter((f) => f.endsWith('.network.json')).map((f) => f.slice(0, -'.network.json'.length)), ...extraNames, ...leafNames];
const dirOf = (name: string) => (extraNames.includes(name) ? extra : leafNames.includes(name) ? leafDir : fixtures);

function loadGraph(name: string): Pattern {
  const p = name === 'tiny' ? spec + 'examples/tiny.graph.json' : dirOf(name) + name + '.graph.json';
  return JSON.parse(readFileSync(p, 'utf8')) as Pattern;
}

describe('network parity with crolab.network (metric)', () => {
  it('has reference files for tiny and every fixture with a compiled graph', () => {
    expect(names).toContain('tiny');
    for (const f of readdirSync(fixtures).filter((x) => x.endsWith('.graph.json'))) {
      expect(existsSync(fixtures + f.replace('.graph.json', '.network.json')), f).toBe(true);
    }
  });
  for (const name of names) {
    it(name, () => {
      const ref = JSON.parse(readFileSync(dirOf(name) + name + '.network.json', 'utf8')) as RefFile;
      const pat = loadGraph(name);
      const params = paramsFor(pat);
      expect(params.id).toBe(ref.params);
      const net = buildNetwork(pat, params);
      expect(net.nNodes).toBe(ref.n_nodes);
      expect(net.nParticles).toBe(ref.n_particles);
      expect(net.m).toBe(ref.n_springs);
      const counts: Record<string, number> = {};
      KIND_NAMES.forEach((k) => (counts[k] = 0));
      for (let s = 0; s < net.m; s++) counts[KIND_NAMES[net.kind[s]]]++;
      expect(counts).toEqual(ref.counts);
      const got = rows(net);
      expect(got.filter((r) => r[5]).length).toBe(ref.n_slack);
      if (ref.springs) {
        expect(got.length).toBe(ref.springs.length);
        const bad: string[] = [];
        got.forEach((r, q) => {
          const e = ref.springs![q];
          const same = r[0] === e[0] && r[1] === e[1] && r[4] === e[4] && r[5] === e[5]
            && Math.abs(r[2] - e[2]) <= 1e-6 * Math.abs(e[2]) + 5.01e-7
            && Math.abs(r[3] - e[3]) <= 1e-6 * Math.abs(e[3]) + 5.01e-7;
          if (!same && bad.length < 10) bad.push(`ts ${JSON.stringify(r)} lab ${JSON.stringify(e)}`);
        });
        expect(bad).toEqual([]);
      } else {
        const s = ref.summary!;
        const rr = got.map((r) => [r[0], r[1], r6(r[2]), r6(r[3]), r[4], r[5]] as Row);
        expect(fnv1a(rr.map((r) => `${r[0]},${r[1]},${r[4]},${r[5]};`).join(''))).toBe(s.pairs_hash);
        const sum = (f: (r: Row) => number) => rr.reduce((a, r) => a + f(r), 0);
        expect(sum((r) => r[2])).toBeCloseTo(s.sum_L, 4);
        expect(sum((r) => r[3])).toBeCloseTo(s.sum_k, 4);
        expect(sum((r) => r[0] * r[2])).toBeCloseTo(s.sum_iL, 2);
        expect(sum((r) => r[1] * r[3])).toBeCloseTo(s.sum_jk, 2);
      }
    });
  }
});

describe('spines, pointed loops and arm seams (SPEC_NOTES N5–N7, P7–P8)', () => {
  it('the snowflake references are covered, and no canonical fixture has a spine, a pointed loop or an arm seam', () => {
    expect(extraNames).toContain('snowflake_fern');
    expect(extraNames).toContain('snowflake_lacy');
    for (const n of names.filter((x) => !extraNames.includes(x) && !leafNames.includes(x))) {
      const pat = loadGraph(n);
      const net = buildNetwork(pat, paramsFor(pat));
      expect(net.spines, n).toEqual([]);
      expect(net.pointedLoops, n).toEqual([]);
      expect(seamSlipStitches(pat.graph, armBases(pat.graph, net.pointedLoops)).size, n).toBe(0);
    }
    const lacy = loadGraph('snowflake_lacy');
    expect(buildNetwork(lacy, paramsFor(lacy)).pointedLoops.length).toBe(6);
  });
  for (const name of extraNames) {
    it(`${name}: growth placement of the last round (P0–P9) matches the lab`, () => {
      const ref = JSON.parse(readFileSync(extra + name + '.network.json', 'utf8')) as RefFile;
      const pl = ref.placement!;
      const pat = loadGraph(name);
      const net = buildNetwork(pat, paramsFor(pat));
      expect(net.spines.length + net.pointedLoops.length + (net.outline ? 1 : 0)).toBeGreaterThan(0);
      const placer = new Placer(net, simConfig);
      pl.before.forEach((row, p) => { if (row) placer.X.set(row, 3 * p); });
      placer.placeRound(pl.round);
      let worst = 0;
      for (const [id, v] of Object.entries(pl.after)) {
        const i = Number(id);
        for (let d = 0; d < 3; d++) worst = Math.max(worst, Math.abs(placer.X[3 * i + d] - v[d]));
      }
      expect(Object.keys(pl.after).length).toBe(pat.graph.rounds[pl.round].last - pat.graph.rounds[pl.round].first + 1);
      expect(worst).toBeLessThan(1e-6);
    });
  }
});

describe('rows, borders and polygons (SPEC_NOTES N8–N10, P9)', () => {
  it('no canonical fixture or snowflake reference has an outline layout, so their networks are what they were', () => {
    for (const n of names.filter((x) => x !== 'blanket_border')) {
      const pat = loadGraph(n);
      // the declared-shape references (notation.md 3.11) are laid out as their polygons
      if (pat.graph.shape) { expect(buildNetwork(pat, paramsFor(pat)).outline?.K, n).toBe(pat.graph.shape.n); continue; }
      expect(buildNetwork(pat, paramsFor(pat)).outline, n).toBeNull();
    }
  });
  it('blanket_border: rows, a foundation span and three border rounds with four corners', () => {
    expect(extraNames).toContain('blanket_border');
    const pat = loadGraph('blanket_border');
    const o = buildNetwork(pat, paramsFor(pat)).outline!;
    expect(o.roundKind).toEqual(['foundation', 'row', 'row', 'row', 'row', 'row', 'border', 'border', 'border']);
    expect(o.K).toBe(4);
    expect([...o.courses.keys()]).toEqual([6, 7, 8]);
    expect(o.body).not.toBeNull();
  });
});

describe('leaves: spines worked on both sides (SPEC_NOTES N17)', () => {
  it('the leaf references are covered; no canonical fixture or snowflake reference has a leaf', () => {
    expect(leafNames).toEqual(expect.arrayContaining(['vintage_cone_star_7', 'vintage_mat_leaves_8']));
    for (const n of names.filter((x) => !leafNames.includes(x))) {
      const pat = loadGraph(n);
      const net = buildNetwork(pat, paramsFor(pat));
      expect(findLeaves(pat.graph, net.spines, net.width, net.height).leaves, n).toEqual([]);
    }
  });
  for (const name of leafNames) {
    it(`${name}: a stitch on a leaf stands its height on it, and the leaf takes no room on the round's circle`, () => {
      const pat = loadGraph(name);
      const net = buildNetwork(pat, paramsFor(pat));
      const g = pat.graph;
      const lv = findLeaves(g, net.spines, net.width, net.height);
      expect(lv.leaves.length).toBeGreaterThan(0);
      const pair = new Map<string, number>();
      for (let q = 0; q < net.m; q++) pair.set(`${net.I[q]},${net.J[q]},${net.kind[q]}`, net.L[q]);
      let n = 0;
      for (const [i, legs] of lv.leafLegs) {
        for (const p of legs) {
          if (net.anchors[i].length !== 1) continue;           // several legs: the mean of the layout
          const L = pair.get(`${Math.min(i, p)},${Math.max(i, p)},1`);
          expect(L, `${i}→${p}`).toBeCloseTo(net.height[i], 12);
          n++;
        }
      }
      expect(n).toBeGreaterThan(10);
      // the second side mirrors the first: a stitch on the other side of a stem chain sits at (s, −h)
      let tips = 0;
      for (const lf of lv.leaves) {
        const sp = net.spines[lf.spine];
        for (const x of lf.stitches) {
          const into = g.nodes[x].into;
          if (into.length === 1 && 'node' in into[0] && into[0].part === 'base' && sp.stem.includes(into[0].node)) {
            const [s, t] = lf.pos.get(x)!;
            if (x > 0 && into[0].node === (g.nodes[x - 1].into[0] as { node?: number })?.node) continue;   // a fan
            const c = into[0].node, sc = sp.pos.get(c)![0];
            if (sp.lean && c === sp.stem[sp.stem.length - 1]) {
              // the tip rule: at the point it leans in, mirroring the first side's return stitch there
              const [rs, rt] = sp.pos.get(sp.lean.r)!;
              expect(s).toBeCloseTo(sc + net.height[x] * sp.lean.sin, 12);
              expect(t).toBeCloseTo(-net.height[x] * sp.lean.cos, 12);
              expect(rs).toBeCloseTo(sc + net.height[sp.lean.r] * sp.lean.sin, 12);
              expect(rt).toBeCloseTo(net.height[sp.lean.r] * sp.lean.cos, 12);
              tips++;
              continue;
            }
            expect(s).toBeCloseTo(sc, 12);
            expect(t).toBeCloseTo(-net.height[x], 12);
          }
        }
        for (const v of sp.pos.keys()) expect(net.course!.c[v]).toBe(0);
      }
      // the 1888 mat's leaves have a ch-1 point nothing is worked into: every one leans (cos φ = w_ch / 2h)
      if (name === 'vintage_mat_leaves_8') expect(tips).toBe(16);
    });
  }
});
