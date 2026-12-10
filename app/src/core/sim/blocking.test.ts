// Blocking from the reference embedding (spec/physics.md §7): parity with the lab, fold-free starts,
// and the blocking verdict on the evidence (vintage doilies that were blocked flat; pieces that cannot be).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import type { Pattern } from '../graph';
import { buildNetwork } from './network';
import { embeddingIssues, frontReach, GEODESIC_MAX_NODES, pinRound, referenceEmbedding, selectPins } from './embedding';
import { roundLayers } from './layers';
import { blockFlat, fanStitches, loopRounds, NO_LAYOUT } from './blockflat';
import { createSim, referenceUsable } from './sim';

const SPEC = new URL('../../../../spec/fixtures/', import.meta.url).pathname;
const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;
const BLOCKING = `${SPEC}extra/blocking/`;

const load = (p: string): Pattern => JSON.parse(readFileSync(p, 'utf8'));
function sourceOf(name: string): string | null {
  for (const p of [`${SPEC}${name}.graph.json`, `${SPEC}extra/${name}.graph.json`, `${BLOCKING}${name}.graph.json`]) if (existsSync(p)) return p;
  return null;
}
const refs = readdirSync(BLOCKING).filter((f) => f.endsWith('.blocking.json')).sort();
const corpus = readdirSync(CORPUS).filter((f) => f.endsWith('.cro')).sort();
// (audit 2 §2) a corpus pattern that does not compile fails the test that uses it, never skips it
const compile = (f: string) => {
  const c = compilePattern(readFileSync(CORPUS + f, 'utf8'));
  if (!c.pattern) throw new Error(`${f} does not compile: ${JSON.stringify(c.diagnostics ?? c).slice(0, 400)}`);
  return c.pattern;
};
// (audit 2 §2) a piece made and blocked flat must be judged and must block: 'not judged' fails
const BLOCKS = ['blocks flat', 'firm pinning'];

describe('reference embedding and pins: TypeScript = lab (spec/fixtures/extra/blocking)', () => {
  it('has references for the fixtures, the single-piece extras and eight vintage doilies (two layered, two with leaves)', () => {
    expect(refs.length).toBeGreaterThanOrEqual(20);
    expect(refs.filter((f) => f.startsWith('vintage_'))).toHaveLength(8);
  });
  for (const f of refs) {
    it(f, () => {
      const ref = JSON.parse(readFileSync(BLOCKING + f, 'utf8'));
      const src = sourceOf(ref.name);
      expect(src, `${ref.name}: no graph`).not.toBeNull();
      const pat = load(src!);
      const net = buildNetwork(pat, paramsFor(pat));
      const emb = referenceEmbedding(net);
      expect(emb.kind).toBe(ref.kind);
      let dmax = 0;
      ref.positions.forEach((xy: (number | null)[], i: number) => {
        expect(xy[0] === null, `particle ${i}`).toBe(Number.isNaN(emb.P[2 * i]));
        if (xy[0] !== null) dmax = Math.max(dmax, Math.abs(emb.P[2 * i] - xy[0]!), Math.abs(emb.P[2 * i + 1] - xy[1]!));
      });
      expect(dmax).toBeLessThan(1e-6);
      expect(emb.filled).toEqual(ref.filled);
      expect(embeddingIssues(net, emb)).toEqual(ref.issues);
      const pins = selectPins(net, emb);
      expect(pins.nodes).toEqual(ref.pins.nodes);
      expect({ repeats: pins.repeats, symmetric: pins.symmetric, valleys: pins.valleys }).toEqual({ repeats: ref.pins.repeats, symmetric: ref.pins.symmetric, valleys: ref.pins.valleys });
      ref.pins.targets.forEach((t: number[], k: number) => {
        expect(Math.abs(pins.targets[2 * k] - t[0])).toBeLessThan(1e-6);
        expect(Math.abs(pins.targets[2 * k + 1] - t[1])).toBeLessThan(1e-6);
      });
      // the relaxed blocked state differs between solvers and CPUs: compare the verdict, and the
      // needed stretch tolerantly
      const b = blockFlat(net);
      expect(b.verdict).toBe(ref.verdict);
      expect(Math.abs(b.needed - ref.needed)).toBeLessThan(0.05 + 0.1 * Math.abs(ref.needed));
    }, 60_000);
  }
});

describe('the reference embedding is a fold-free start', () => {
  // known exceptions: the granny square's and the hexagon's Rnd 1 into a chain ring — its turning chain
  // crosses the first course segment in the harmonic fill (E5); the polygon rounds above are exact
  const KNOWN: Record<string, string[]> = {
    'granny-square-motif.cro': ['Rnd 1: 1 crossing course segment pairs'],
    'hexagon-motif-6.cro': ['Rnd 1: 1 crossing course segment pairs'],
  };
  for (const f of corpus) {
    it(f, () => {
      const pat = compile(f);
      const net = buildNetwork(pat, paramsFor(pat));
      expect(embeddingIssues(net, referenceEmbedding(net))).toEqual(KNOWN[f] ?? []);
    });
  }
  for (const name of ['flat_sc_circle', 'flat_dc_circle', 'simple_doily', 'chain_space_motif', 'hyperbolic_plane', 'sc_cone', 'sc_sphere']) {
    it(name, () => {
      const pat = load(`${SPEC}${name}.graph.json`);
      const net = buildNetwork(pat, paramsFor(pat));
      expect(embeddingIssues(net, referenceEmbedding(net))).toEqual([]);
    });
  }
});

describe('blocking verdict on the evidence (spec/physics.md §7.3, thresholds in sim_config.json)', () => {
  const vintage = corpus.filter((f) => f.startsWith('vintage-'));
  it('there are vintage doilies to check', () => expect(vintage.length).toBeGreaterThanOrEqual(13));
  // the 13 original vintage doilies were made and blocked flat (1847–1915): flat or firm pinning
  const ORIGINAL_VINTAGE = [
    'vintage-beeton-doyley-rosette-11', 'vintage-beeton-doyley-rosette-4', 'vintage-beeton-doyley-rosette-6', 'vintage-beeton-doyley-rosette-8',
    'vintage-beeton-doyley-star-16', 'vintage-beeton-doyley-trefoil-3', 'vintage-beeton-doyley-wheel-10', 'vintage-dillmont-coloured-star-6',
    'vintage-kerzman-rosette-8', 'vintage-lambert-star-bottom-7', 'vintage-priscilla-irish-doily-16', 'vintage-priscilla-plate-doily-15',
    'vintage-priscilla-star-medallion-8',
  ];
  for (const name of ORIGINAL_VINTAGE) {
    it(`${name} blocks flat (or with firm pinning)`, () => {
      const pat = compile(`${name}.cro`);
      expect(pat).toBeTruthy();
      const b = blockFlat(buildNetwork(pat!, paramsFor(pat!)));
      expect(BLOCKS, b.message).toContain(b.verdict);
    }, 120_000);
  }
  // layered and lace doilies added 2026-12 (Irish-rose tiers worked behind, notation.md 3.13): made and
  // blocked flat in 1870–1888; all block flat from the layered reference (physics.md §7.1 E2L), needed
  // ≤ 5 %, no round near the fold line (docs/blocking_research.md §8)
  const LAYERED_VINTAGE = [
    'vintage-beeton-doyley-star-petals-8', 'vintage-beeton-doyley-loop-rose-5', 'vintage-beeton-doyley-layered-rose-6',
    'vintage-beeton-doyley-mesh-wheel-8', 'vintage-beeton-antimacassar-circle-8', 'vintage-clark-coaster-doily-11',
    'vintage-white-wheel-12',
  ];
  for (const name of LAYERED_VINTAGE) {
    it(`${name} blocks flat (or with firm pinning)`, () => {
      const pat = compile(`${name}.cro`);
      expect(pat).toBeTruthy();
      const b = blockFlat(buildNetwork(pat!, paramsFor(pat!)));
      expect(BLOCKS, b.message).toContain(b.verdict);
    }, 120_000);
  }
  // leaves worked up the other side of their chain (notation.md 3.13, physics.md §7.1 E4b) and a wheel
  // whose first round is 24 sc in a ch-8 ring (a ring round is not judged, folds included): made and
  // blocked flat in 1870–1888 (docs/blocking_research.md §9)
  const LEAF_VINTAGE = [
    'vintage-beeton-doyley-cone-star-7', 'vintage-beeton-doyley-point-star-6', 'vintage-kerzman-leaf-rosette-8',
    'vintage-white-mat-leaves-8', 'vintage-white-fringe-wheel-20',
  ];
  for (const name of LEAF_VINTAGE) {
    it(`${name} blocks flat (or with firm pinning)`, () => {
      const pat = compile(`${name}.cro`);
      expect(pat).toBeTruthy();
      const b = blockFlat(buildNetwork(pat!, paramsFor(pat!)));
      expect(BLOCKS, b.message).toContain(b.verdict);
    }, 120_000);
  }
  for (const name of ['teaching-ruffle-shell-doily', 'teaching-cup-basket']) {
    it(`${name} will not block flat`, () => {
      const pat = compile(`${name}.cro`)!;
      expect(blockFlat(buildNetwork(pat, paramsFor(pat))).verdict).toBe('will not block flat');
    });
  }
  for (const [name, want] of [['hyperbolic_plane', 'will not block flat'], ['sc_cone', 'will not block flat'], ['sc_sphere', 'will not block flat'],
    ['flat_sc_circle', 'blocks flat'], ['flat_dc_circle', 'blocks flat'], ['simple_doily', 'blocks flat'], ['chain_space_motif', 'blocks flat']] as const) {
    it(`${name}: ${want}`, () => {
      const pat = load(`${SPEC}${name}.graph.json`);
      expect(blockFlat(buildNetwork(pat, paramsFor(pat))).verdict).toBe(want);
    });
  }
  it('the blocked doily is symmetric: its points sit at exact multiples of 2π/n and every pin is held', () => {
    const pat = load(`${BLOCKING}vintage_rosette_8.graph.json`);
    const net = buildNetwork(pat, paramsFor(pat));
    const b = blockFlat(net);
    expect(b.repeats).toBe(8);
    const c = b.embedding.centre;
    const pts = b.pins.slice(0, 8).map((p) => Math.atan2(p.y - c[1], p.x - c[0]));
    for (let q = 1; q < 8; q++) {
      const d = ((pts[q] - pts[0]) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const k = Math.round(d / (Math.PI / 4));
      expect(Math.abs(d - k * (Math.PI / 4))).toBeLessThan(1e-9);
    }
    for (const p of b.pins) {
      expect(Math.abs(b.positions[3 * p.node] - p.x)).toBeLessThan(1e-9);
      expect(Math.abs(b.positions[3 * p.node + 1] - p.y)).toBeLessThan(1e-9);
    }
    // fabric courses barely cross themselves in the blocked state (the full fans overlap a few
    // stitches: 7/111 = 6.3 % in Rnd 10 at s 1.03 before 2026-12-05; pinned at its natural size since
    // (Rnd 3's fullness absorbed, physics.md §7.3) 6/71 = 8.5 %; docs/blocking_research.md §11) —
    // well below the fold threshold
    for (const [, [k, m]] of b.crossings) expect(k / m).toBeLessThan(0.6 * simConfig.blocking.fold_tol);
  });
});

describe('natural size (spec/physics.md §7.3): solid fabric is pinned at its drawn size', () => {
  for (const name of ['flat_sc_circle', 'flat_dc_circle']) {
    it(`${name}: pinned out within a few per cent of the reference`, () => {
      const pat = load(`${SPEC}${name}.graph.json`);
      const b = blockFlat(buildNetwork(pat, paramsFor(pat)));
      expect(b.verdict).toBe('blocks flat');
      expect(Math.abs(b.s! - 1)).toBeLessThan(0.05);
      expect(b.natural).toBeGreaterThan(0.9);
    });
  }
});

describe('projects block from the reference embedding (spec/physics.md §7.1 E6b)', () => {
  for (const name of ['circle-trio-coasters', 'vintage-priscilla-square-medallion-strip']) {
    it(`${name}: every piece is laid out, the verdict is flat`, () => {
      const pat = compilePattern(readFileSync(`${CORPUS}projects/${name}.cro`, 'utf8')).pattern!;
      const net = buildNetwork(pat, paramsFor(pat));
      expect(referenceUsable(net)).toBe(true);
      const emb = referenceEmbedding(net);
      // known: a square's Rnd 1 into a chain ring (as the granny square above)
      for (const m of embeddingIssues(net, emb)) expect(m).toBe('Rnd 1: 1 crossing course segment pairs');
      for (let i = 0; i < net.nNodes; i++) if (pat.graph.nodes[i].type !== 'ch') expect(Number.isNaN(emb.P[2 * i]), `node ${i}`).toBe(false);
      { const b = blockFlat(net); expect(BLOCKS, b.message).toContain(b.verdict); }
    }, 120_000);
  }
});

describe('White tidy: lace rounds past the polygon outline (spec/physics.md §7.1 E6c)', () => {
  it('the squares face their places, Rnd 8–9 are drawn, the seams close; §7 is used and it blocks', () => {
    const pat = compilePattern(readFileSync(`${CORPUS}projects/vintage-white-tidy-four-squares.cro`, 'utf8')).pattern!;
    const net = buildNetwork(pat, paramsFor(pat));
    const pr = net.project!;
    let has = 0;
    for (let i = 0; i < net.nNodes; i++) has += pr.hasQ[i];
    expect(has / net.nNodes).toBeGreaterThan(0.95);   // was 55 %: Rnd 8–9 and the seams had no position
    expect(referenceUsable(net)).toBe(true);
    for (const pn of pr.nets) {
      if (!pn) continue;
      expect(pn.outer?.from).toBe(7);
      // side k's outward normal faces 90° − (k − 1)·90° on the page (y down): −90°, 0°, 90°, 180° here (y up)
      const V = pn.orient!.map((c) => [pn.ref!.c * c.vertex![0] - pn.ref!.s * c.vertex![1], pn.ref!.s * c.vertex![0] + pn.ref!.c * c.vertex![1]]);
      const cx = V.reduce((a, v) => a + v[0], 0) / 4, cy = V.reduce((a, v) => a + v[1], 0) / 4;
      [-90, 0, 90, 180].forEach((want, k) => {
        const m = [(V[k][0] + V[(k + 1) % 4][0]) / 2 - cx, (V[k][1] + V[(k + 1) % 4][1]) / 2 - cy];
        const d = ((Math.atan2(m[1], m[0]) * 180) / Math.PI - want + 540) % 360 - 180;
        expect(Math.abs(d)).toBeLessThan(3);
      });
    }
    // seam stitches join anchors that the reference puts next to each other
    const gaps: number[] = [];
    for (let i = 0; i < net.nNodes; i++) {
      if (!pr.seam[i]) continue;
      const [a, b] = net.anchors[i];
      if (a < net.nNodes && b < net.nNodes && pr.hasQ[a] && pr.hasQ[b]) gaps.push(Math.hypot(pr.qx[a] - pr.qx[b], pr.qy[a] - pr.qy[b]));
    }
    gaps.sort((x, y) => x - y);
    expect(gaps.length).toBeGreaterThan(200);
    expect(gaps[Math.floor(gaps.length / 2)]).toBeLessThan(3);   // the seams close (a corner chord may stay open)
    { const b = blockFlat(net); expect(BLOCKS, b.message).toContain(b.verdict); }
  }, 120_000);
});

describe('createSim: the viewer blocks and rests from the reference embedding', () => {
  it('blocked: no growth, the blocking verdict, pins drawn', () => {
    const pat = load(`${BLOCKING}vintage_star_16.graph.json`);
    const sim = createSim(pat, paramsFor(pat), { blocked: true });
    for (let k = 0; k < 2000 && !sim.step(50).done; k++);
    const b = sim.block()!;
    expect(BLOCKS, b.flat?.message).toContain(b.flat?.verdict);
    expect(b.pinNodes?.length).toBe(b.flat!.pins.length);
    expect(sim.metric()).toBeUndefined();   // the free state was never grown
    // flat: every particle in one plane
    for (let p = 0; p < sim.network.nParticles; p++) if (Number.isFinite(sim.positions[3 * p])) expect(Math.abs(sim.positions[3 * p + 2])).toBeLessThan(1e-9);
  });
  it('blocked, an earlier round: pins on that round', () => {
    const pat = load(`${SPEC}simple_doily.graph.json`);
    const sim = createSim(pat, paramsFor(pat), { blocked: true, uptoRound: 2 });
    for (let k = 0; k < 2000 && !sim.step(50).done; k++);
    const b = sim.block()!;
    for (const p of b.flat!.pins) expect(pat.graph.nodes[p.node].round).toBe(2);
  });
  it('on a table: a flat doily lies flat, the hyperbolic plane lifts off it', () => {
    const run = (p: Pattern) => {
      const sim = createSim(p, paramsFor(p), { table: true });
      for (let k = 0; k < 4000 && !sim.step(50).done; k++);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < sim.network.nNodes; i++) { lo = Math.min(lo, sim.positions[3 * i + 2]); hi = Math.max(hi, sim.positions[3 * i + 2]); }
      return { m: sim.metric()!, z: hi - lo };
    };
    const d = run(load(`${SPEC}simple_doily.graph.json`));
    expect(d.m.class).toBe('flat');
    expect(d.z).toBeLessThan(2);
    expect(run(load(`${SPEC}hyperbolic_plane.graph.json`)).z).toBeGreaterThan(10);
  });
  it('the legacy paths stay available (fromReference: false)', () => {
    const pat = load(`${SPEC}flat_sc_circle.graph.json`);
    const sim = createSim(pat, paramsFor(pat), { blocked: true, fromReference: false });
    for (let k = 0; k < 4000 && !sim.step(50).done; k++);
    expect(sim.block()?.flat).toBeUndefined();
    expect(sim.block()?.verdict).toBe('easy');
  });
});

describe('layered pieces (spec/physics.md §7.1 E2L, §7.2)', () => {
  it('rounds worked behind start tiers; each stands on what it is worked into; the outer tier is pinned at its points', () => {
    const pat = load(`${BLOCKING}vintage_star_petals_8.graph.json`);
    const lay = roundLayers(pat.graph);
    expect(lay.behind.flatMap((b, r) => (b ? [r] : []))).toEqual([2, 4, 6, 8]);
    expect(lay.layer).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    const net = buildNetwork(pat, paramsFor(pat));
    const emb = referenceEmbedding(net);
    expect(embeddingIssues(net, emb)).toEqual([]);
    expect(pinRound(net, emb)).toBe(9);
    const pins = selectPins(net, emb);
    expect(pins.repeats).toBe(8);
    expect(pins.valleys).toBe(false);   // the valleys of the outer tier lie under the tier in front
    expect(frontReach(net, emb)).toBeGreaterThan(0);
    const g = pat.graph;
    const rad = (r: number) => {
      const ids = [];
      for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) if (!['ch', 'slst', 'picot'].includes(g.nodes[i].type)) ids.push(i);
      return ids.reduce((a, i) => a + Math.hypot(emb.P[2 * i], emb.P[2 * i + 1]), 0) / ids.length;
    };
    for (const r of [2, 4, 6, 8]) expect(rad(r)).toBeLessThan(rad(r - 1));
    // the first petal of a spiral round opens the round (its base is the round before): drawn as a petal
    const r9 = g.rounds[9].first;
    expect(Math.hypot(emb.P[2 * (r9 + 2)] - emb.P[2 * (r9 + 6)], emb.P[2 * (r9 + 2) + 1] - emb.P[2 * (r9 + 6) + 1])).toBeGreaterThan(1);
  });
  it('a piece with no round worked behind is one tier (pins unchanged)', () => {
    const pat = load(`${BLOCKING}vintage_rosette_8.graph.json`);
    expect(roundLayers(pat.graph).count).toBe(1);
  });
});

describe('leaves (spec/physics.md §7.1 E4b): the second side mirrors the first, the tips are pinned', () => {
  it('cone star: stitches up the other side of a point stand on the far side of its chain from the stitches down it', () => {
    const pat = load(`${BLOCKING}vintage_cone_star_7.graph.json`);
    const g = pat.graph;
    const net = buildNetwork(pat, paramsFor(pat));
    const emb = referenceEmbedding(net);
    expect(embeddingIssues(net, emb)).toEqual([]);
    const P = emb.P;
    const side = (sp: (typeof net.spines)[number], i: number) => {
      // signed distance from the midrib (base → last stem chain)
      const o = sp.base, q = sp.stem[sp.stem.length - 1];
      const ux = P[2 * q] - P[2 * o], uy = P[2 * q + 1] - P[2 * o + 1];
      return (ux * (P[2 * i + 1] - P[2 * o + 1]) - uy * (P[2 * i] - P[2 * o])) / Math.hypot(ux, uy);
    };
    let checked = 0;
    for (const sp of net.spines) {
      const stem = new Set(sp.stem), ret = new Set(sp.ret);
      for (const nd of g.nodes) {
        if (nd.round <= g.nodes[sp.stem[0]].round || !nd.into.length) continue;
        const a = nd.into[0];
        if (!('node' in a)) continue;
        if (a.part === 'base' && stem.has(a.node)) { expect(side(sp, nd.id)).toBeLessThan(-1); checked++; }
        else if (ret.has(a.node)) { expect(side(sp, nd.id)).toBeGreaterThan(1); checked++; }
      }
    }
    expect(checked).toBe(7 * 4);   // per point: 2 up the other side of the chain, 2 down its stitches (the tip apart)
    // the edge is pinned at the seven points: one pin by each point's tip (the loop over it)
    const pins = selectPins(net, emb);
    expect(pins.repeats).toBe(7);
    const points = pins.groups[0][0];
    expect(points).toHaveLength(7);
    const near = new Set<number>();
    for (const i of points) {
      net.spines.forEach((sp, k) => {
        const t = sp.tip[0];
        if (Math.hypot(P[2 * i] - P[2 * t], P[2 * i + 1] - P[2 * t + 1]) < 6) near.add(k);
      });
    }
    expect(near.size).toBe(7);
  });
  it('point star: the fans round the points repeat six times (not 36), the points are pinned', () => {
    const pat = compile('vintage-beeton-doyley-point-star-6.cro')!;
    const net = buildNetwork(pat, paramsFor(pat));
    const emb = referenceEmbedding(net);
    expect(selectPins(net, emb).repeats).toBe(6);
  });
  it('a round of leaves standing on round r − 3 is behind (Kerzman Rnd 6: the second tier)', () => {
    const pat = compile('vintage-kerzman-leaf-rosette-8.cro')!;
    expect(roundLayers(pat.graph).behind.flatMap((b, r) => (b ? [r] : []))).toEqual([5]);
  });
  it('a piece without leaves keeps its pins and layers (no part: base into a spine)', () => {
    const pat = load(`${BLOCKING}vintage_rosette_8.graph.json`);
    expect(roundLayers(pat.graph).count).toBe(1);
  });
});

describe('rows with no outline (physics.md §7.1 E5) and no verdict without a layout', () => {
  const rows = (k: number) => compilePattern(`Row 1: ch ${k + 1}, sc in 2nd ch from hook, sc in each ch across. (${k})\nRows 2-${k}: ch 1, turn, sc in each st across. (${k})\n`).pattern!;
  it('corner-to-corner: every stitch drawn and pinned at its corners, a verdict from real positions', () => {
    const pat = load(`${SPEC}extra/blanket2/c2c_square_5.graph.json`);
    const net = buildNetwork(pat, paramsFor(pat));
    const emb = referenceEmbedding(net);
    expect(emb.kind).toBe('outline');
    for (let i = 0; i < net.nNodes; i++) expect(Number.isFinite(emb.P[2 * i])).toBe(true);
    const b = blockFlat(net);
    expect(b.pins.length).toBeGreaterThanOrEqual(3);
    for (const p of b.pins) expect(Number.isFinite(b.positions[3 * p.node])).toBe(true);
  });
  // (rows begun on their own chains have been laid out as rows on them since N8a, at any size: the
  // E5 size limit is checked on rows from a ring, which have no rows layout)
  const ringRows = (k: number) => compilePattern(`Row 1: mr, ${k} sc in ring. (${k})\nRows 2-${k}: ch 1, turn, sc in each st across. (${k})\n`).pattern!;
  it('a rows piece begun on its own chains is drawn as rows, small or large (N8a)', () => {
    for (const k of [8, 40]) {
      const net = buildNetwork(rows(k), paramsFor(rows(k)));
      expect(net.outline?.roundKind[0]).toBe('row');
      expect(referenceEmbedding(net).kind).toBe('outline');
      expect(() => blockFlat(net)).not.toThrow();
    }
  });
  it('a small rows piece from a ring is drawn (E5); one too large for E5 gets no verdict', () => {
    const small = buildNetwork(ringRows(8), paramsFor(ringRows(8)));
    expect(small.outline).toBeFalsy();
    expect(referenceEmbedding(small).kind).toBe('outline');
    expect(() => blockFlat(small)).not.toThrow();
    const big = buildNetwork(ringRows(40), paramsFor(ringRows(40)));
    expect(big.outline).toBeFalsy();
    expect(big.nNodes).toBeGreaterThan(GEODESIC_MAX_NODES);
    expect(() => blockFlat(big)).toThrow(NO_LAYOUT);
  });
});

describe('fans on chain loops (N20) and spine trees (N21) in the blocked solve', () => {
  const crossFrac = (b: ReturnType<typeof blockFlat>) => Math.max(0, ...[...b.crossings.values()].map(([k, m]) => k / m));
  it('picot rosette: the fans stay in working order round their loops (no pinwheel), blocks flat', () => {
    const pat = compile('vintage-beeton-doyley-picot-rosette-6.cro')!;
    const b = blockFlat(buildNetwork(pat, paramsFor(pat)));
    expect(b.verdict).toBe('blocks flat');
    expect(crossFrac(b)).toBeLessThan(0.5 * simConfig.blocking.fold_tol);
  });
  it('a loop filled stitch for chain (`15 dc in next ch-15 sp`) is not a fan: star-16 blocks flat', () => {
    const pat = load(`${BLOCKING}vintage_star_16.graph.json`);
    const net = buildNetwork(pat, paramsFor(pat));
    const fans = fanStitches(net);
    for (const sp of pat.graph.spaces) {
      if (sp.kind !== 'chsp') continue;
      const m = pat.graph.nodes.filter((nd) => nd.into.some((a) => 'space' in a && a.space === pat.graph.spaces.indexOf(sp)));
      if (m.length <= sp.chains.length) for (const nd of m) expect(fans.has(nd.id), `node ${nd.id}`).toBe(false);
    }
    { const b = blockFlat(net); expect(BLOCKS, b.message).toContain(b.verdict); }
  });
  it('a round of scallops only (every stitch in a fan) is judged by its pins, not its pressed fullness: rosette-6 blocks flat', () => {
    const pat = compile('vintage-beeton-doyley-rosette-6.cro')!;
    const net = buildNetwork(pat, paramsFor(pat));
    expect(loopRounds(net).size).toBeGreaterThan(0);
    const b = blockFlat(net);
    expect(b.verdict).toBe('blocks flat');
    // 2026-12-10 (docs/blocking_solver_convergence_2026-12-10.md §4): until then the shown solve stopped
    // after 1 iteration on a failed line search (13.7 f_taut), next to the chart layout, and crossed
    // nothing. Converged, 4 of Rnd 5's 38 course segments cross: below the verdict's own fold
    // tolerance, not below half of it. Every other round keeps the stricter bound.
    expect(b.convergence.converged).toBe(true);
    for (const [r, [k, m]] of b.crossings) {
      expect(k / m, `round index ${r}`).toBeLessThan((r === 4 ? 1 : 0.5) * simConfig.blocking.fold_tol);
    }
    expect(crossFrac(b)).toBeLessThan(simConfig.blocking.fold_tol);
  });
});
