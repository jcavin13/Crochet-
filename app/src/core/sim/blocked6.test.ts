// Blocked view, round 6 (SPEC_NOTES N22–N26, docs/blocking_research.md §14): side-by-side fans share
// their round's room, corner-to-corner tiles sit on a grid, spikes are drawn up to the working height,
// a snowflake's arms are not pinned inside their reach nor pulled onto a travel the pattern leaves
// unwritten, a polygon edge on a squaring round is an outline. Verdicts and structure, no timings.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork, COURSE, spikeHeights } from './network';
import { embeddingIssues, referenceEmbedding, selectPins } from './embedding';
import { blockFlat } from './blockflat';
import { c2cPlan } from './c2c';
import { onArm } from './spine';

const SPEC = new URL('../../../../spec/fixtures/', import.meta.url).pathname;
const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;
const BLOCKING = `${SPEC}extra/blocking/`;
const compile = (p: string) => compilePattern(readFileSync(p, 'utf8')).pattern!;

describe('N22: side-by-side fans share their round', () => {
  // 2026-12-10 (docs/blocking_solver_convergence_2026-12-10.md §4): this read "blocks flat" from a shown
  // solve that stopped on a failed line search (largest gradient ~2e3 f_taut). Solved to convergence it
  // needs firm pinning, for Rnd 3 (10 %, just over t1); its Rnd 5 fans still do not stretch Rnd 4.
  it('the star medallion: its Rnd 5 fans no longer stretch Rnd 4; converged, it needs firm pinning for Rnd 3', () => {
    const pat = compile(`${CORPUS}vintage-priscilla-star-medallion-8.cro`);
    const b = blockFlat(buildNetwork(pat, paramsFor(pat)));
    expect(b.convergence.converged, b.message).toBe(true);
    expect(b.verdict, b.message).toBe('firm pinning');
    expect(b.message).not.toMatch(/Rnd 4 stretches/);
  }, 120_000);
  it('the antimacassar stays flat', () => {
    const pat = compile(`${CORPUS}vintage-beeton-antimacassar-circle-8.cro`);
    const b = blockFlat(buildNetwork(pat, paramsFor(pat)));
    expect(b.verdict, b.message).toBe('blocks flat');
  }, 120_000);
});

describe('N23: corner-to-corner tiles on a grid', () => {
  for (const [file, W, H] of [[`${BLOCKING}c2c_rect_6x3.cro`, 6, 3], [`${SPEC}extra/blanket2/c2c_square_5.cro`, 5, 5]] as const) {
    const name = file.split('/').pop()!;
    it(`${name}: one tile per cell of a ${W} × ${H} grid; drawn as tiles; blocks flat without folds`, () => {
      const pat = compile(file);
      const P = paramsFor(pat);
      const plan = c2cPlan(pat.graph, P.stitches.dc.width, P.stitches.dc.height)!;
      expect(plan).toBeTruthy();
      expect(plan.tiles).toHaveLength(W * H);
      const cells = new Set(plan.cell.map(([i, j]) => `${i},${j}`));
      expect(cells.size).toBe(W * H);
      const is = plan.cell.map((c) => c[0]), js = plan.cell.map((c) => c[1]);
      const span = [Math.max(...is) - Math.min(...is) + 1, Math.max(...js) - Math.min(...js) + 1].sort();
      expect(span).toEqual([W, H].sort());
      const net = buildNetwork(pat, P);
      expect(net.c2c).toBeTruthy();
      expect(referenceEmbedding(net).kind).toBe('outline');
      const b = blockFlat(net);
      expect(b.verdict, b.message).toBe('blocks flat');
      for (const [r, [k]] of b.crossings) expect(k, `row ${r + 1}`).toBe(0);
    }, 120_000);
  }
  it('a row-by-row piece whose turning chains count as a stitch and a space is not a C2C piece', () => {
    const pat = compile(`${CORPUS}vintage-kerzman-scallop-edging.cro`);
    expect(buildNetwork(pat, paramsFor(pat)).c2c).toBeFalsy();
  });
});

describe('N24: a spike is drawn up past the rounds it skips', () => {
  it('doily_spikes_8: "2 rnds below" doubles, "3 rnds below" triples the wale height; nothing else changes', () => {
    const pat = compile(`${BLOCKING}doily_spikes_8.cro`);
    const net = buildNetwork(pat, paramsFor(pat));
    const g = pat.graph;
    const h = net.height ?? null;
    const hh = Float64Array.from(g.nodes, (nd) => paramsFor(pat).stitches[nd.type]?.height ?? 1);
    const hw = spikeHeights(g, net.anchors.slice(0, g.nodes.length), h ?? hh, g.nodes.length);
    const base = h ?? hh;
    const ratio = new Map<string, Set<string>>();
    g.nodes.forEach((nd, i) => {
      const k = g.rounds[nd.round].label;
      if (!ratio.has(k)) ratio.set(k, new Set());
      ratio.get(k)!.add((hw[i] / base[i]).toFixed(2));
    });
    // Rnd 4: hdc into the sc of Rnd 2 through the hdc of Rnd 3 (hdc heights); Rnd 7: sc through two sc
    expect([...ratio.get('Rnd 4')!].sort()).toEqual(['1.00', '2.00']);
    expect([...ratio.get('Rnd 7')!].sort()).toEqual(['1.00', '3.00']);
    for (const r of ['Rnd 1', 'Rnd 2', 'Rnd 3', 'Rnd 5', 'Rnd 6']) expect([...ratio.get(r)!]).toEqual(['1.00']);
  });
  it('a leg into the other side of a chain or into a ring is no spike', () => {
    const pat = compile(`${BLOCKING}motif_leaf_square.cro`);
    const net = buildNetwork(pat, paramsFor(pat));
    const g = pat.graph;
    const h = Float64Array.from(g.nodes, () => 1);
    const hw = spikeHeights(g, net.anchors.slice(0, g.nodes.length), h, g.nodes.length);
    expect(hw.every((x) => x === 1)).toBe(true);
  });
});

describe('N25/N26: a framed snowflake blocks with straight arms', () => {
  const pat = compile(`${BLOCKING}snowflake_framed_6.cro`);
  const net = buildNetwork(pat, paramsFor(pat));
  it('the step from the last arm\'s base to the frame on the first tip is a slack travel, not a course', () => {
    const g = pat.graph;
    const R = g.rounds[3];
    const first = R.first;
    let found = false;
    for (let q = 0; q < net.m; q++) {
      if (net.kind[q] !== COURSE || net.J[q] !== first || net.I[q] !== first - 1) continue;
      found = true;
      expect(net.slack[q]).toBe(1);
      expect(net.L[q]).toBeGreaterThan(10);
    }
    expect(found).toBe(true);
    expect(net.spines.some((sp) => onArm(sp, net.anchors[first][0]))).toBe(true);
  });
  it('blocks flat; every arm stem straight (chord ≥ 0.97 of its path) and within 12° of radial', () => {
    const b = blockFlat(net);
    expect(b.verdict, b.message).toBe('blocks flat');
    const X = b.positions;
    const pins = b.pins;
    let cx = 0, cy = 0;
    for (const p of pins) { cx += p.x; cy += p.y; }
    cx /= pins.length; cy /= pins.length;
    let arms = 0;
    for (const sp of net.spines) {
      if (sp.stem.length < 8) continue;
      arms++;
      const a = sp.stem[0], c = sp.stem[sp.stem.length - 1];
      const dx = X[3 * c] - X[3 * a], dy = X[3 * c + 1] - X[3 * a + 1];
      let path = 0;
      for (let i = 1; i < sp.stem.length; i++) path += Math.hypot(X[3 * sp.stem[i]] - X[3 * sp.stem[i - 1]], X[3 * sp.stem[i] + 1] - X[3 * sp.stem[i - 1] + 1]);
      expect(Math.hypot(dx, dy) / path).toBeGreaterThan(0.97);
      const rx = X[3 * a] - cx, ry = X[3 * a + 1] - cy;
      const ang = Math.abs(Math.atan2(dx * ry - dy * rx, dx * rx + dy * ry)) * 180 / Math.PI;
      expect(ang).toBeLessThan(12);
    }
    expect(arms).toBe(6);
  }, 120_000);
});

describe('N10: polygons', () => {
  it('a polygon edge round on a squaring round is an outline, pinned along its edge', () => {
    const pat = compile(`${BLOCKING}motif_leaf_square.cro`);
    const net = buildNetwork(pat, paramsFor(pat));
    const o = net.outline!;
    expect(o).toBeTruthy();
    expect(o.K).toBe(4);
    expect(o.roundKind[6]).toBe('polybase');
    expect(o.roundKind[7]).toBe('polygon');
    const emb = referenceEmbedding(net);
    expect(emb.kind).toBe('outline');
    expect(selectPins(net, emb).nodes.length).toBeGreaterThan(8);
    const b = blockFlat(net);
    expect(b.verdict, b.message).toBe('blocks flat');
  }, 120_000);
  it('a square stands on a side: its base n-gon has a horizontal top edge', () => {
    const pat = compile(`${BLOCKING}motif_leaf_square.cro`);
    const V = buildNetwork(pat, paramsFor(pat)).outline!.base!.V;
    const ys = V.map((v) => v[1]).sort((a, b) => b - a);
    expect(Math.abs(ys[0] - ys[1])).toBeLessThan(1e-9 * Math.abs(ys[0]));
  });
  it('a hexagon in turned rounds (vintage-dillmont-hexagon-6) is a hexagon outline', () => {
    const pat = compile(`${CORPUS}vintage-dillmont-hexagon-6.cro`);
    expect(buildNetwork(pat, paramsFor(pat)).outline?.K).toBe(6);
  });
});

// Notation forms of batch 5 (spec/notation.md §3.4–3.6, 3.14, 4a; NOTATION_FEEDBACK M3–M7): a first row
// begun on its own chains is laid out as rows on them (N8a), a row worked only into chain spaces has
// its fans drawn as arcs over them (N8b), turned rounds and split legs keep their layouts.
describe('N8a/N8b: rows begun on their own chains, hook-end loops, unturned rows', () => {
  const EARLIER = `${SPEC}extra/earlier/`;
  for (const [file, K] of [
    [`${EARLIER}filet_band.cro`, 0], [`${EARLIER}hook_loop_edging.cro`, 0], [`${EARLIER}unturned_rows.cro`, 4],
    [`${CORPUS}vintage-kirchmaier-filet-insertion.cro`, 0], [`${CORPUS}vintage-kerzman-scallop-edging.cro`, 0],
  ] as const) {
    const name = file.split('/').pop()!;
    it(`${name}: rows on its own base chains, a fold-free reference, blocks flat`, () => {
      const pat = compile(file);
      const net = buildNetwork(pat, paramsFor(pat));
      const o = net.outline!;
      expect(o, 'outline').toBeTruthy();
      expect(o.K).toBe(K);
      expect(o.roundKind[0]).toBe('row');
      // the foundation: Row 1's own chains up to the last one worked into, under the row
      expect(o.span.length).toBeGreaterThan(0);
      for (const c of o.span) expect(pat.graph.nodes[c].round).toBe(0);
      const rows = pat.graph.rounds.filter((r) => r.kind === 'row').length;
      expect(o.roundKind.slice(0, rows).every((k) => k === 'row')).toBe(true);
      if (K) expect(o.roundKind[rows]).toBe('border');
      const emb = referenceEmbedding(net);
      expect(emb.kind).toBe('outline');
      expect(embeddingIssues(net, emb)).toEqual([]);
      const b = blockFlat(net);
      expect(b.verdict, b.message).toBe('blocks flat');
      for (const [r, [k, m]] of b.crossings) expect(k / m, `row ${r + 1}`).toBeLessThan(simConfig.blocking.fold_tol);
    }, 120_000);
  }
  it('unturned rows (M7) keep the direction of the row below', () => {
    const pat = compile(`${EARLIER}unturned_rows.cro`);
    const o = buildNetwork(pat, paramsFor(pat)).outline!;
    const g = pat.graph;
    const dir = (r: number) => {
      const st = [];
      for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) if (g.nodes[i].type !== 'ch' && g.nodes[i].type !== 'slst') st.push(i);
      return Math.sign(o.qx[st[st.length - 1]] - o.qx[st[0]]);
    };
    for (const r of [1, 2, 3]) expect(dir(r), `Row ${r + 1}`).toBe(dir(0));
  });
  it('N27: the step from an unturned row\'s predecessor to its start (fastened off, begun again) is tension-only', () => {
    const pat = compile(`${EARLIER}unturned_rows.cro`);
    const net = buildNetwork(pat, paramsFor(pat));
    const g = pat.graph;
    for (const r of [1, 2, 3]) {
      const t = g.rounds[r].first;
      let found = false;
      for (let q = 0; q < net.m; q++) if (net.kind[q] === COURSE && net.I[q] === t - 1 && net.J[q] === t) { found = true; expect(net.slack[q], `Row ${r + 1}`).toBe(1); }
      expect(found).toBe(true);
    }
    // a turned row's step stays a course (filet_band Row 2)
    const p2 = compile(`${EARLIER}filet_band.cro`);
    const n2 = buildNetwork(p2, paramsFor(p2));
    const t2 = p2.graph.rounds[1].first;
    for (let q = 0; q < n2.m; q++) if (n2.kind[q] === COURSE && n2.I[q] === t2 - 1 && n2.J[q] === t2) expect(n2.slack[q]).toBe(0);
  });
  it('a fan worked into a hook-end chain space is an arc over it, not a straight row (kerzman-scallop-edging)', () => {
    const pat = compile(`${CORPUS}vintage-kerzman-scallop-edging.cro`);
    const o = buildNetwork(pat, paramsFor(pat)).outline!;
    const g = pat.graph;
    const R = g.rounds[1];
    const fan: number[] = [];
    for (let i = R.first; i <= R.last; i++) if (g.nodes[i].type === 'sc') fan.push(i);
    expect(fan).toHaveLength(11);
    const ys = fan.map((i) => o.qy[i]);
    const mid = ys[5];
    expect(mid).toBeGreaterThan(ys[0]);
    expect(mid).toBeGreaterThan(ys[10]);
  });
  it('the shell stitch (spike clusters, rows on own chains) blocks flat: no row has to stretch', () => {
    const pat = compile(`${CORPUS}vintage-kerzman-shell-stitch.cro`);
    const b = blockFlat(buildNetwork(pat, paramsFor(pat)));
    expect(b.verdict, b.message).toBe('blocks flat');
  }, 120_000);
  it('corner-to-corner tiles stay tiles (no rows outline)', () => {
    const pat = compile(`${BLOCKING}c2c_rect_6x3.cro`);
    const net = buildNetwork(pat, paramsFor(pat));
    expect(net.outline).toBeFalsy();
    expect(net.c2c).toBeTruthy();
  });
});

describe('turned rounds (M5) and split legs (M6)', () => {
  const EARLIER = `${SPEC}extra/earlier/`;
  it('turned_hexagon: a hexagon outline, a fold-free reference, not "will not block flat"', () => {
    const pat = compile(`${EARLIER}turned_hexagon.cro`);
    const net = buildNetwork(pat, paramsFor(pat));
    expect(net.outline?.K).toBe(6);
    expect(embeddingIssues(net, referenceEmbedding(net))).toEqual([]);
    const b = blockFlat(net);
    expect(b.verdict, b.message).not.toBe('will not block flat');
    // it is an answer, not "not judged": every round after the ring is judged, and where the stitch
    // count says the piece ruffles the message says so (which of the two is right needs a swatch)
    expect(b.verdict, b.message).not.toBe('not judged');
    expect(b.rounds.filter((r) => r.judged).map((r) => r.round)).toEqual([1, 2, 3]);
    expect(b.disagrees.map((d) => [d.round, d.countClass]), b.message).toEqual([[2, 'ruffle'], [3, 'ruffle']]);
  }, 120_000);
  it('vintage-dillmont-hexagon-6: seven rounds of sc with 3-sc corners (+12 a round, a flat hexagon takes about +7) are too full to block flat', () => {
    const pat = compile(`${CORPUS}vintage-dillmont-hexagon-6.cro`);
    const net = buildNetwork(pat, paramsFor(pat));
    expect(embeddingIssues(net, referenceEmbedding(net))).toEqual([]);
    const b = blockFlat(net);
    expect(b.verdict, b.message).not.toBe('blocks flat');
  }, 120_000);
  it('split_legs: legs either side of a skipped sc, blocks flat from a fold-free reference', () => {
    const pat = compile(`${EARLIER}split_legs.cro`);
    const net = buildNetwork(pat, paramsFor(pat));
    expect(embeddingIssues(net, referenceEmbedding(net))).toEqual([]);
    const b = blockFlat(net);
    expect(b.verdict, b.message).toBe('blocks flat');
  }, 120_000);
});
