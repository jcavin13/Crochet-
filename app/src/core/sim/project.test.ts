// Multi-piece patterns in the sim (lab/SPEC_NOTES.md N11–N16, P10–P11): parity with the lab's
// project references (spec/fixtures/extra/projects/*.network.json, python -m crolab.export_network),
// the network rules on every project fixture and corpus project, the shape report (pieces, joins,
// border) and its cross-check with the analytic join fit, determinism.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { analyzeFlatness } from '../flatness';
import { paramsFor, simConfig } from '../params';
import { pieceGraph, pieceOfNode, sidesOf } from '../project';
import { buildNetwork, springsOf, BEND_COURSE, COURSE, WALE } from './network';
import { Placer, simulate } from './solve';
import { blockFlat, standingSeams } from './blockflat';
import { pieceTransform, placePiece } from './projectGrow';
import { joinReport, projectReport } from './projectReport';
import { restOnTable } from './rest';

const spec = fileURLToPath(new URL('../../../../spec/', import.meta.url));
const projDir = spec + 'fixtures/extra/projects/';
const corpusDir = fileURLToPath(new URL('../../../../data/corpus/projects/', import.meta.url));
const names = readdirSync(projDir).filter((f) => f.endsWith('.network.json')).map((f) => f.slice(0, -'.network.json'.length)).sort();
const load = (name: string) => JSON.parse(readFileSync(projDir + name + '.graph.json', 'utf8')) as Pattern;
const FAST = { gtolRound: 1e-4, gtolFinal: 1e-5 };

type Row = [number, number, number, number, number, number];
type Rows3 = ([number, number, number] | null)[];
interface Ref {
  n_nodes: number; n_particles: number; n_springs: number; counts: Record<string, number>; springs: Row[];
  project_placement: {
    piece?: { piece: number; before: Rows3; local: Rows3; after: Record<string, [number, number, number]> };
    round?: { round: number; before: Rows3; after: Record<string, [number, number, number]> };
  };
}
const toX = (rows: Rows3, n: number) => {
  const X = new Float64Array(3 * n).fill(NaN);
  rows.forEach((r, p) => { if (r) X.set(r, 3 * p); });
  return X;
};

const corpusProjects = existsSync(corpusDir) ? readdirSync(corpusDir).filter((f) => f.endsWith('.cro')).sort() : [];

describe('project network parity with the lab (crolab.project)', () => {
  it('has the project references', () => {
    for (const n of ['project_granny_2x2_jayg', 'project_granny_2x2_sc_seam', 'project_hex_3_jayg', 'project_granny_2x2_border', 'project_hex_halves']) expect(names).toContain(n);
  });
  for (const name of names) {
    it(`${name}: springs`, () => {
      const ref = JSON.parse(readFileSync(projDir + name + '.network.json', 'utf8')) as Ref;
      const pat = load(name);
      const net = buildNetwork(pat, paramsFor(pat));
      expect(net.nNodes).toBe(ref.n_nodes);
      expect(net.nParticles).toBe(ref.n_particles);
      const got = springsOf(net).map((s) => [s.i, s.j, s.L, s.k, s.kind, s.slack ? 1 : 0] as Row).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      expect(got.length).toBe(ref.springs.length);
      const bad: string[] = [];
      got.forEach((r, q) => {
        const e = ref.springs[q];
        const same = r[0] === e[0] && r[1] === e[1] && r[4] === e[4] && r[5] === e[5]
          && Math.abs(r[2] - e[2]) <= 1e-6 * Math.abs(e[2]) + 5.01e-7 && Math.abs(r[3] - e[3]) <= 1e-6 * Math.abs(e[3]) + 5.01e-7;
        if (!same && bad.length < 10) bad.push(`ts ${JSON.stringify(r)} lab ${JSON.stringify(e)}`);
      });
      expect(bad).toEqual([]);
    });
    it(`${name}: placement (P10–P11) matches the lab`, () => {
      const ref = JSON.parse(readFileSync(projDir + name + '.network.json', 'utf8')) as Ref;
      const pat = load(name);
      const net = buildNetwork(pat, paramsFor(pat));
      const pp = ref.project_placement;
      expect(pp.piece ?? pp.round).toBeDefined();
      let worst = 0;
      if (pp.piece) {
        const pn = net.project!.nets[pp.piece.piece]!;
        const X = toX(pp.piece.before, net.nParticles);
        const Y = toX(pp.piece.local, pn.net.nParticles);
        const T = pieceTransform(net, pn, Y, X);
        const placed = placePiece(net, pn, Y, X, T);
        expect(placed.map(String).sort()).toEqual(Object.keys(pp.piece.after).sort());
        for (const [id, v] of Object.entries(pp.piece.after)) for (let d = 0; d < 3; d++) worst = Math.max(worst, Math.abs(X[3 * Number(id) + d] - v[d]));
      }
      if (pp.round) {
        const placer = new Placer(net, simConfig);
        placer.X.set(toX(pp.round.before, net.nParticles));
        const added = placer.placeRound(pp.round.round);
        expect(added.length).toBe(Object.keys(pp.round.after).length);
        for (const [id, v] of Object.entries(pp.round.after)) for (let d = 0; d < 3; d++) worst = Math.max(worst, Math.abs(placer.X[3 * Number(id) + d] - v[d]));
      }
      expect(worst).toBeLessThan(1e-6);
    });
  }
});

describe('project network rules', () => {
  const all: [string, Pattern][] = [
    ...names.map((n) => [n, load(n)] as [string, Pattern]),
    ...corpusProjects.map((f) => [f, compilePattern(readFileSync(corpusDir + f, 'utf8')).pattern!] as [string, Pattern]),
  ];
  it('there are corpus projects', () => expect(corpusProjects.length).toBeGreaterThanOrEqual(3));
  for (const [name, pat] of all) {
    it(`${name}: no course or bend spring crosses a piece boundary (N11); only wales do`, () => {
      expect(pat, name).toBeDefined();
      const net = buildNetwork(pat, paramsFor(pat));
      const g = pat.graph;
      for (let s = 0; s < net.m; s++) {
        const a = net.I[s], b = net.J[s];
        if (a >= net.nNodes || b >= net.nNodes || pieceOfNode(g, a) === pieceOfNode(g, b)) continue;
        if (net.kind[s] === COURSE || net.kind[s] === BEND_COURSE) throw new Error(`${name}: ${a}–${b} kind ${net.kind[s]}`);
        // shear / wale bend across pieces only from a border's stitches (worked into the pieces)
        const B = net.project!.border;
        if (net.kind[s] !== WALE) expect(B >= 0 && (pieceOfNode(g, a) === B || pieceOfNode(g, b) === B), `${name} ${a}-${b}`).toBe(true);
      }
    });
    it(`${name}: every piece has the springs of the same piece alone (N12) and core's side numbering`, () => {
      const net = buildNetwork(pat, paramsFor(pat));
      const key = (a: number, b: number) => Math.min(a, b) * net.nParticles + Math.max(a, b);
      const have = new Map<number, number>();
      for (let s = 0; s < net.m; s++) have.set(key(net.I[s], net.J[s]), s);
      for (const pn of net.project!.nets) {
        if (!pn) continue;
        const alone = buildNetwork(pieceGraph(pat.graph, pn.piece), paramsFor(pat));
        for (let s = 0; s < alone.m; s++) {
          const q = have.get(key(pn.toGlobal[alone.I[s]], pn.toGlobal[alone.J[s]]));
          expect(q, `${name} piece ${pn.piece}`).toBeDefined();
          expect(net.L[q!]).toBe(alone.L[s]);
          expect(net.kind[q!]).toBe(alone.kind[s]);
        }
        const S = sidesOf(pat.graph, pn.piece);
        if (pn.corners) {
          const core = S.sides.map((sd) => { const e = sd.entries[0]; return e.kind === 'space' ? `s${e.space}` : `n${(e as { node: number }).node}`; });
          expect(pn.corners.map((c) => c.key), name).toEqual(core);
        }
      }
    });
  }
});

// a pair of granny squares, the second with a tr last round (sides 12.8 % longer: the analytic join
// fit says "pucker"), joined as you go or with an sc seam, with ", easing"; and the matched pair
const head = 'title: Pair\nterms: US\nparams: worsted-4_5.0mm\ncolors: A Cream #f2ead8; B Sage #a3b18a\njoin: as you go\n';
const square = (name: string, st: string, ch: number) => `
piece ${name}:
shape: square
Rnd 1 (A): ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)
Rnd 2 (B): sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. (24 dc, 4 ch-2 sps, 4 ch-1 sps)
Rnd 3 (A): sl st in next 2 sts, sl st in next ch-2 sp, ch ${ch} (counts as ${st}), (2 ${st}, ch 2, 3 ${st}) in same sp, ch 1, 3 ${st} in next ch-1 sp, ch 1, *(3 ${st}, ch 2, 3 ${st}) in next ch-2 sp, ch 1, 3 ${st} in next ch-1 sp, ch 1* x3, join. Fasten off.
`;
export function pairPattern(big: 'dc' | 'tr' | 'hdc', how: 'jayg' | 'seam'): Pattern {
  const ch = big === 'tr' ? 4 : big === 'hdc' ? 2 : 3;
  const mk = how === 'seam'
    ? '\nmake Motif 1: Small.\nmake Motif 2: Big.\nseam: side 2 of Motif 1 to side 4 of Motif 2, with sc seam, easing.\nassembly: place Motif 1 at 0,0; Motif 2 at 80,0\n'
    : '\nmake Motif 1: Small.\nmake Motif 2: Big, joining side 4 to side 2 of Motif 1, easing.\n';
  const res = compilePattern(head + square('Small', 'dc', 3) + square('Big', big, ch) + mk);
  if (!res.pattern) throw new Error('pair does not compile');
  return res.pattern;
}

function report(pat: Pattern, opts = FAST) {
  const params = paramsFor(pat);
  const net = buildNetwork(pat, params);
  const r = simulate(pat, params, { network: net, ...opts });
  // P12: its pieces are judged resting on a table (lab fixtures.project_record does the same)
  return { net, r, rep: projectReport(net, r.positions, simConfig, restOnTable(net, r.positions, { gtol: opts.gtolFinal }))! };
}

describe('projects lie flat (fast tolerances)', () => {
  for (const name of ['project_granny_2x2_jayg', 'project_granny_2x2_sc_seam', 'project_hex_3_jayg']) {
    it(`${name}: every piece flat, every join flat`, () => {
      const { rep } = report(load(name));
      expect(rep.pieces.map((p) => p.metric.class).every((c) => c === 'flat'), JSON.stringify(rep.pieces.map((p) => p.metric.class))).toBe(true);
      expect(rep.joins.map((j) => j.message)).toEqual(rep.joins.map((j) => j.message.replace(/: .*$/, ': lies flat')));
      expect(rep.overall).toBe('flat');
      expect(rep.assembly.class).toBe('flat');
    }, 60_000);
  }
  it('project_hex_halves: hexagons and the half-hexagon filler lie flat, and so does every join and seam', () => {
    const { rep } = report(load('project_hex_halves'));
    expect(rep.pieces.every((p) => p.metric.class === 'flat'), JSON.stringify(rep.pieces.map((p) => p.metric.class))).toBe(true);
    // the filler numbers its sides clockwise (its last row is a right-side row): its seams pair the
    // hexagons' sides end to end the same way along the edge, so they neither pucker nor pull the
    // hexagons into each other (core/project sides.ts orientation)
    expect(rep.joins.filter((j) => j.seam >= 0).length).toBe(2);
    expect(rep.joins.map((j) => j.verdict)).toEqual(['flat', 'flat', 'flat']);
    expect(rep.overall).toBe('flat');
  }, 60_000);
  it('project_granny_2x2_border: pieces, joins and the border\'s sides and corners flat', () => {
    const { rep, net } = report(load('project_granny_2x2_border'));
    expect(net.outline?.K).toBe(4);
    expect(rep.pieces.every((p) => p.metric.class === 'flat')).toBe(true);
    expect(rep.joins.every((j) => j.verdict === 'flat')).toBe(true);
    expect(rep.border!.sides.map((s) => s.class)).toEqual(['flat', 'flat', 'flat', 'flat']);
    expect(rep.border!.corners.map((c) => c.class)).toEqual(['flat', 'flat', 'flat', 'flat']);
  }, 120_000);
  it('an over-full border waves', () => {
    const pat0 = load('project_granny_2x2_border');
    const text = readFileSync(projDir + 'project_granny_2x2_border.cro', 'utf8')
      .replace(/Rnd 2: .*\n/, 'Rnd 2: ch 1, 2 sc in same st, *3 sc in corner, 2 sc in each st across to corner* x4, join. Fasten off.\n');
    const res = compilePattern(text);
    expect(res.pattern, JSON.stringify(res.diagnostics?.slice(0, 2))).toBeDefined();
    expect(res.pattern!.graph.nodes.length).toBeGreaterThan(pat0.graph.nodes.length + 80);
    const { rep } = report(res.pattern!);
    expect(rep.border).not.toBeNull();
    expect(rep.border!.sides.some((s) => s.class === 'waves') || rep.border!.overall === 'not flat').toBe(true);
    expect(rep.border!.sides.filter((s) => s.excess > 0.1).length).toBeGreaterThanOrEqual(2);
  }, 120_000);
});

describe('join verdicts against the analytic join fit', () => {
  const cases: ['dc' | 'tr', 'jayg' | 'seam'][] = [['dc', 'jayg'], ['dc', 'seam'], ['tr', 'jayg'], ['tr', 'seam']];
  for (const [big, how] of cases) {
    it(`${big} square ${how === 'jayg' ? 'joined as you go' : 'sc seam'}: the sim agrees with the join fit`, () => {
      const pat = pairPattern(big, how);
      const fit = analyzeFlatness(pat.graph, paramsFor(pat)).joinFit!;
      expect(fit.length).toBe(1);
      const { rep } = report(pat);
      expect(rep.joins.length).toBe(1);
      const j = rep.joins[0];
      if (fit[0].diff >= 0.1) {
        expect(['puckers', 'gapes']).toContain(j.verdict);
        expect(j.message).toMatch(/Motif 2's side is 1[0-9] % longer/);
      } else if (fit[0].verdict === 'fit') expect(j.verdict).toBe('flat');
      expect(rep.pieces.every((p) => p.metric.class === 'flat')).toBe(true);
    }, 60_000);
  }
});

describe('motifs joined at their corner loops (audit P2 2026-12-22, B2)', () => {
  // the two join points are a side apart: their reference distance is the one in the piece's own flat
  // layout, not half the two stitches' widths (which read every such join as 40 % too long)
  const piece = (name: string, dc: number, ch: number) => `piece ${name}:\nshape: square\nRnd 1: mr, ch 3 (counts as dc), ${dc - 1} dc in ring, ch 3, *${dc} dc in ring, ch 3* x3, join.\nRnd 2: ch 1, sc in same st, picot, sc in next ${dc - 1} sts, (sc, ch ${ch}, sc) in next ch-3 sp, *sc in next st, picot, sc in next ${dc - 1} sts, (sc, ch ${ch}, sc) in next ch-3 sp* x3, join, fasten off.\n`;
  const pair = (dc: number, ch: number) => {
    const res = compilePattern(`params: thread-10_1.5mm\n${piece('One', 3, 3)}${piece('Two', dc, ch)}make Motif 1: One.\nmake Motif 2: Two, joining side 4 to side 2 of Motif 1 at loops.\n`);
    if (!res.pattern) throw new Error('pair does not compile');
    const pat = res.pattern, params = paramsFor(pat), net = buildNetwork(pat, params);
    return projectReport(net, simulate(pat, params, { network: net, ...FAST }).positions)!.joins;
  };
  it.each([[3, 3, 'flat'], [4, 3, 'flat'], [5, 3, 'puckers'], [7, 3, 'puckers'], [9, 3, 'puckers'], [3, 6, 'puckers'], [3, 9, 'puckers']] as const)('3 dc and ch 3 a side to %i dc and ch %i: %s', (dc, ch, want) => {
    const [j, ...rest] = pair(dc, ch);
    expect(rest).toEqual([]);
    expect(j.edgeA.length).toBe(2);
    expect(j.verdict).toBe(want);
    if (want === 'puckers') expect(j.message).toMatch(/^Join Motif 1 – Motif 2: puckers: Motif 2's side is \d+ % longer$/);
  }, 60_000);
  it('project_picot_squares: both joins and the whole lie flat, as in the lab', () => {
    const { rep } = report(load('project_picot_squares'));
    const lab = JSON.parse(readFileSync(projDir + 'project_picot_squares.lab.json', 'utf8'));
    expect(rep.joins.map((j) => j.verdict)).toEqual(['flat', 'flat']);
    expect(lab.joins.map((j: { verdict: string }) => j.verdict)).toEqual(['flat', 'flat']);
    expect(Math.abs(rep.joins[1].mismatch - lab.joins[1].mismatch)).toBeLessThan(1e-3);
    expect(Math.abs(rep.joins[1].strain - lab.joins[1].strain)).toBeLessThan(simConfig.agree_abs);
    expect(rep.overall).toBe('flat');
  }, 60_000);
});

describe('a skirt in the free loops of a tube (2026-12-22)', () => {
  it('12 sc into 12 stitches: the join is flat, since a tube has no true flat layout to measure its round by', () => {
    const pat = compilePattern(readFileSync(projDir + '../n10/skirt_free_loops.cro', 'utf8')).pattern!;
    const { rep } = report(pat);
    expect(rep.joins.length).toBe(1);
    expect(rep.joins[0].mismatch).toBeCloseTo(0, 6);   // the flat layout made the body's round 49 % longer
    expect(rep.joins[0].verdict).toBe('flat');
  }, 60_000);
});

describe('a waving seam whose sides agree in length', () => {
  it('is not blamed on one side (vintage White tidy: four identical motifs, layout paths within 3 %)', () => {
    const pat = compilePattern(readFileSync(corpusDir + 'vintage-white-tidy-four-squares.cro', 'utf8')).pattern!, params = paramsFor(pat), net = buildNetwork(pat, params);
    // a coarse solve: which seams wave past the limit depends on the tolerance, the words do not
    const X = simulate(pat, params, { network: net, gtolRound: 1e-2, gtolFinal: 1e-2 }).positions;
    const joins = net.project!.joins.map((J) => joinReport(net, X, J));
    expect(joins.length).toBe(4);
    expect(joins.filter((j) => j.verdict === 'puckers').length).toBeGreaterThan(0);
    for (const j of joins) { expect(Math.abs(j.mismatch)).toBeLessThan(0.05); expect(j.strain).toBeLessThan(0.08); expect(j.message).toMatch(/: (puckers along the join|lies flat)$/); }
  }, 60_000);
});

describe('N53: a blocked sc seam stands as a ridge', () => {
  it('each stitch over the join, midway between the two touching edges, as high as it is; the pieces flat in the plane', () => {
    const net = buildNetwork(load('project_granny_2x2_sc_seam'), paramsFor(load('project_granny_2x2_sc_seam')));
    const b = blockFlat(net), X = b.positions, n = net.nNodes, none = new Uint8Array(net.nParticles), st = standingSeams(net, none.map(() => 1), none);
    expect(st.length / 3).toBe(net.project!.seam.reduce((a, v) => a + v, 0));
    expect(b.converged).toBe(true);
    for (let k = 0; k < st.length; k += 3) {
      const [i, p, q] = st.slice(k, k + 3), d = Math.hypot(X[3 * p] - X[3 * q], X[3 * p + 1] - X[3 * q + 1]);
      expect(d).toBeLessThan(2 * net.params.stitches.slst.height);
      for (const e of [p, q]) expect(Math.hypot(X[3 * i] - X[3 * e], X[3 * i + 1] - X[3 * e + 1], X[3 * i + 2] - X[3 * e + 2])).toBeCloseTo(net.height[i], 6);
    }
    for (let i = 0; i < n; i++) if (!net.project!.seam[i]) expect(X[3 * i + 2]).toBe(0);
    // a slip stitch has no post: its seam lies on the join
    const sl = { ...net, graph: { ...net.graph, nodes: net.graph.nodes.map((q, i) => (net.project!.seam[i] ? { ...q, type: 'slst' as const } : q)) } };
    expect(standingSeams(sl, none.map(() => 1), none).length).toBe(0);
  }, 60_000);
});

describe('determinism', () => {
  it('two runs give the same positions', () => {
    const pat = load('project_hex_3_jayg');
    const a = simulate(pat, paramsFor(pat), FAST).positions, b = simulate(pat, paramsFor(pat), FAST).positions;
    expect(Array.from(a)).toEqual(Array.from(b));
  }, 60_000);
});

describe('agreement with the lab record (reference tolerances)', () => {
  for (const name of ['project_granny_2x2_jayg', 'project_hex_3_jayg', 'project_granny_2x2_sc_seam', 'project_hex_halves', 'project_granny_2x2_border']) {
    it(name, () => {
      const lab = JSON.parse(readFileSync(projDir + name + '.lab.json', 'utf8'));
      const { rep } = report(load(name), { gtolRound: 1e-6, gtolFinal: 1e-8 });
      expect(rep.pieces.map((p) => p.metric.class)).toEqual(lab.pieces.map((p: { class: string }) => p.class));
      expect(rep.joins.map((j) => j.verdict)).toEqual(lab.joins.map((j: { verdict: string }) => j.verdict));
      expect(rep.assembly.class).toBe(lab.class);
      expect(Math.abs(rep.assembly.Rg - lab.Rg) / lab.Rg).toBeLessThan(simConfig.agree_rg_rel);
      expect(Math.abs(rep.assembly.A - lab.A)).toBeLessThan(simConfig.agree_abs);
      expect(Math.abs(rep.assembly.W - lab.W)).toBeLessThan(simConfig.agree_abs);
    }, 120_000);
  }
});
