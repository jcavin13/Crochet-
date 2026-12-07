/**
 * Multi-piece patterns (spec/project.md): notation, compiler, join rules, sides, queries.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { validateGraph } from '../graph/validate';
import { entryAnchor, anchorId } from '../graph/targets';
import type { Graph, Pattern } from '../graph/types';
import { designMotif, MOTIF_PRESETS } from '../motif';
import { paramsFor } from '../params';
import { estimateYarn } from '../yarn';
import { buildSteps } from '../counter';
import { analyzeFlatness } from '../flatness';
import {
  facing, isJoin, jaygCount, joinsOf, pieceGraph, pieceOfNode, piecesOf, seamCount, sidesOf, yarnPrev, assemblyPerimeter, describeJoin,
} from '.';

const DIR = new URL('../../../../spec/fixtures/extra/projects/', import.meta.url);
const fixture = (name: string) => readFileSync(new URL(`${name}.cro`, DIR), 'utf8');
const compile = (text: string): Pattern => {
  const r = compilePattern(text);
  const errs = r.diagnostics.filter((d) => d.severity === 'error');
  if (errs.length || !r.pattern) throw new Error(errs.map((d) => `${d.line}:${d.col} ${d.code} ${d.message}`).join('\n'));
  return r.pattern;
};
const errorsOf = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error');
/** structural errors a project can introduce (a preset's own pre-existing issues, e.g. G_CLUSTER, are not ours) */
const projectErrors = (g: Graph) => validateGraph(g).filter((i) => i.severity === 'error' && ['G_PIECE', 'G_JOIN', 'G_ANCHOR_FORWARD', 'G_ANCHOR_RANGE', 'G_ID', 'G_ROUND_RANGE', 'G_NODE_ROUND', 'G_STITCH_COUNT', 'G_SPACE'].includes(i.code));
const stripSrc = (x: unknown) => JSON.stringify(x, (k, v) => (k === 'src' ? undefined : v));

const GRANNY = `piece Square:
shape: square
Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)
Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. (24 dc)
Rnd 3: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, 3 dc in next ch-1 sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1, 3 dc in next ch-1 sp, ch 1* x3, join. Fasten off. (36 dc)
`;
const project = (body: string, head = 'title: Test\n') => `${head}\n${GRANNY}\n${body}\n`;

/* ------------------------------------------------------------------ fixtures */

describe('project fixtures', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.cro'));
  it('there are the eight project fixtures', () => {
    expect(files.sort()).toEqual([
      'project_granny_2x2_border.cro', 'project_granny_2x2_jayg.cro', 'project_granny_2x2_sc_seam.cro',
      'project_granny_pair_explicit.cro', 'project_hex_3_jayg.cro', 'project_hex_halves.cro',
      'project_picot_flowers.cro', 'project_picot_squares.cro',
    ]);
  });
  for (const f of files) {
    describe(f, () => {
      const text = readFileSync(new URL(f, DIR), 'utf8');
      const p = compile(text);
      it('compiles, validates and matches its .graph.json', () => {
        expect(validateGraph(p.graph).filter((i) => i.severity === 'error')).toEqual([]);
        const ref = readFileSync(new URL(f.replace(/\.cro$/, '.graph.json'), DIR), 'utf8');
        expect(JSON.stringify(p, null, 1) + '\n').toBe(ref);
      });
      it('print → parse compiles to the same graph (US and UK)', () => {
        for (const terms of ['US', 'UK'] as const) {
          const again = compile(print(parse(text).ast, { terms }));
          expect(stripSrc(again.graph)).toBe(stripSrc(p.graph));
        }
      });
      it('counter, yarn and flatness run', () => {
        const P = paramsFor(p);
        const steps = buildSteps(p);
        expect(steps.pieces!.length).toBe(p.graph.pieces!.length);
        const y = estimateYarn(p, P);
        const sum = Object.values(y.byPiece!).reduce((a, b) => a + b, 0);
        expect(sum).toBeCloseTo(y.net.meters, 6);
        const f = analyzeFlatness(p.graph, P);
        expect(f.pieces!.length).toBe(p.graph.pieces!.filter((q) => q.role === 'piece').length);
      });
    });
  }
});

/* ------------------------------------------------------------------ explicit = high level */

describe('explicit low-level joins compile like the high-level form', () => {
  it('a hand-written joined last round equals "joining side 4 to side 2 of Motif 1"', () => {
    const explicit = compile(fixture('project_granny_pair_explicit'));
    const hi = compile(fixture('project_granny_pair_explicit').replace(/piece Motif 1:[\s\S]*$/, `piece Square:
shape: square
${fixture('project_granny_pair_explicit').match(/piece Motif 1:\nshape: square\n([\s\S]*?)\n\npiece Motif 2/)![1]}

make Motif 1: Square.
make Motif 2: Square, joining side 4 to side 2 of Motif 1.
`));
    const g = (x: Graph) => stripSrc({ nodes: x.nodes, spaces: x.spaces, rounds: x.rounds });
    expect(g(explicit.graph)).toBe(g(hi.graph));
    // the explicit joins are recognised as side 4 of Motif 2 to side 2 of Motif 1
    expect(explicit.graph.pieces![1].joins).toEqual([{ piece: 1, side: 4, to: 0, toSide: 2, method: 'as you go' }]);
  });
});

/* ------------------------------------------------------------------ JAYG chain arithmetic */

describe('join-as-you-go chain arithmetic', () => {
  const p = compile(fixture('project_granny_2x2_jayg'));
  const g = p.graph;
  it('a ch-2 corner with one join becomes "ch 1, sl st"; a ch-1 side space becomes the sl st alone', () => {
    const M2 = g.pieces![1];
    const R = g.rounds[M2.lastRound];
    const types: string[] = [];
    for (let i = R.first; i <= R.last; i++) types.push(isJoin(g, i) ? 'J' : g.nodes[i].type);
    const s = types.join(' ');
    // corner 1 (start of the round): 2 dc, ch, J, 3 dc
    expect(s).toContain('dc dc ch J dc dc dc');
    // the side's ch-1 spaces: 3 dc, J, 3 dc
    expect(s).toContain('dc dc dc J dc dc dc');
  });
  it('a corner between two joined sides joins once into each neighbour (sl st, sl st)', () => {
    const M4 = g.pieces![3];
    const R = g.rounds[M4.lastRound];
    const both: number[] = [];
    for (let i = R.first; i < R.last; i++) if (isJoin(g, i) && isJoin(g, i + 1)) both.push(i);
    expect(both.length).toBe(1);
    const [i] = both;
    expect(pieceOfNode(g, (g.nodes[i].into[0] as { space: number }).space !== undefined ? g.spaces[(g.nodes[i].into[0] as { space: number }).space].chains[0] : 0)).toBe(0);
    expect(describeJoin(g, i)).toBe('sl st in corner space of Motif 1');
    expect(describeJoin(g, i + 1)).toBe('sl st in corner space of Motif 3');
  });
  it('the joined last round keeps its stitch count; its chains drop by one per joined space', () => {
    const def = g.rounds[g.pieces![0].lastRound];
    for (const P of g.pieces!.slice(1)) {
      const R = g.rounds[P.lastRound];
      expect(R.stitchCount).toBe(def.stitchCount);
      const count = (r: typeof R, f: (i: number) => boolean) => { let n = 0; for (let i = r.first; i <= r.last; i++) if (f(i)) n++; return n; };
      const chains = count(R, (i) => g.nodes[i].type === 'ch');
      const joins = count(R, (i) => isJoin(g, i));
      const defChains = count(def, (i) => g.nodes[i].type === 'ch');
      // granny: every join point is a chain space; a corner shared by two joined sides (ch-2, 2 joins) drops 2
      expect(defChains - chains).toBe(joins);
    }
  });
});

/* ------------------------------------------------------------------ presets: property tests */

const P = paramsFor();
const presets = MOTIF_PRESETS.map((pr) => ({ id: pr.id, d: designMotif(pr.spec, P) })).filter((x) => x.d.shape !== 'circle');

/** A motif design as a piece definition (its own shape / colours headers kept). */
function asDef(name: string, text: string): string {
  const lines = text.split('\n');
  const out = [`piece ${name}:`];
  for (const l of lines) {
    if (/^\s*#/.test(l) || !l.trim()) continue;
    if (/^(shape|shape-from|colors)\s*:/i.test(l) || /^(Rnds?|Rows?|Round|Foundation)\b/i.test(l) || /^\s/.test(l) || /^fasten/i.test(l)) out.push(l);
  }
  return out.join('\n');
}

function pairProject(a: { id: string; d: { text: string } }, b: { id: string; d: { text: string } }, how: 'jayg' | 'seam'): string {
  const head = 'title: pair\n';
  const defs = `${asDef('A', a.d.text)}\n\n${asDef('B', b.d.text)}\n`;
  const steps = how === 'jayg'
    ? 'make M1: A.\nmake M2: B, joining side 2 to side 1 of M1.\n'
    : 'make M1: A.\nmake M2: B.\nseam: side 1 of M1 to side 2 of M2, with sc seam.\n';
  return `${head}\n${defs}\n${steps}`;
}

describe('every preset (and every pair with equal stitches per side) joins', () => {
  const pairs: [typeof presets[number], typeof presets[number]][] = [];
  for (const a of presets) for (const b of presets) if (a.id <= b.id && a.d.edge.stitchesPerSide === b.d.edge.stitchesPerSide && (a === b || a.d.edge.hasChainSpaces === b.d.edge.hasChainSpaces)) pairs.push([a, b]);
  it('has pairs', () => expect(pairs.length).toBeGreaterThanOrEqual(presets.length));
  for (const [a, b] of pairs) {
    it(`${a.id} + ${b.id}: join as you go`, () => {
      const p = compile(pairProject(a, b, 'jayg'));
      const g = p.graph;
      expect(projectErrors(g)).toEqual([]);
      const X = sidesOf(g, 1), N = sidesOf(g, 0);
      // closed form, on the definition's own side (the copy's joined side reads the same)
      const defB = compile(`title: b\n\n${asDef('B', b.d.text)}\n`).graph;
      const xs = sidesOf(defB, 0).sides[1];
      const joins = g.nodes.filter((n) => isJoin(g, n.id));
      expect(joins.length).toBe(jaygCount(xs));
      // anchors in Motif 1, on its side 1; every join in M2's last round
      const onSide = new Set(N.sides[0].entries.map((e) => anchorId(entryAnchor(e))));
      for (const n of joins) {
        expect(pieceOfNode(g, n.id)).toBe(1);
        expect(n.round).toBe(g.pieces![1].lastRound);
        expect(n.into.length).toBe(1);
        expect(onSide.has(anchorId(n.into[0]))).toBe(true);
      }
      // the last round's stitch count is unchanged
      expect(g.rounds[g.pieces![1].lastRound].stitchCount).toBe(defB.rounds[defB.rounds.length - 1].stitchCount);
      expect(X.sides.length).toBe(xs ? sidesOf(defB, 0).sides.length : 0);
    });
    it(`${a.id} + ${b.id}: sc seam`, () => {
      const p = compile(pairProject(a, b, 'seam'));
      const g = p.graph;
      expect(projectErrors(g)).toEqual([]);
      const seam = g.pieces![2];
      expect(seam.role).toBe('seam');
      expect(seam.lastNode - seam.firstNode + 1).toBe(seamCount(g, sidesOf(g, 0).sides[0]));
      for (let i = seam.firstNode; i <= seam.lastNode; i++) {
        const n = g.nodes[i];
        expect(n.type).toBe('sc');
        expect(n.into.map((x) => pieceOfNode(g, 'node' in x ? x.node : g.spaces[x.space].chains[0])).sort()).toEqual([0, 1]);
      }
    });
  }
});

/* ------------------------------------------------------------------ assemblies */

describe('assemblies', () => {
  const classic = presets.find((x) => x.id === 'classic-granny')!;
  const hex = presets.find((x) => x.id === 'granny-hexagon')!;
  const grid = (c: number, r: number) => `title: g\n\n${asDef('Square', classic.d.text)}\n\nassembly: grid ${c} x ${r} of Square, joined as you go.\n`;
  it('3 × 3 and 2 × 5 grids of the classic granny compile', () => {
    for (const [c, r] of [[3, 3], [2, 5]]) {
      const p = compile(grid(c, r));
      expect(p.graph.pieces!.length).toBe(c * r);
      expect(validateGraph(p.graph).filter((i) => i.severity === 'error')).toEqual([]);
      // every motif but the first joins; contacts = c(r−1) + r(c−1)
      const contacts = p.graph.pieces!.reduce((a, q) => a + (q.joins?.length ?? 0), 0);
      expect(contacts).toBe(c * (r - 1) + r * (c - 1));
    }
  });
  it('the interior motif of a 3 × 3 grid has 4 joined sides; its corner between its own two joined sides joins twice', () => {
    const p = compile(grid(3, 3));
    const g = p.graph;
    const centre = g.pieces!.find((q) => q.place && Math.abs(q.place.x - g.pieces![1].place!.x) < 1e-6 && q.name !== 'Motif 2' && q.name !== 'Motif 8')!;
    expect(centre.name).toBe('Motif 5');
    const sides = new Set<number>();
    for (const q of g.pieces!) for (const j of q.joins ?? []) { if (j.piece === centre.id) sides.add(j.side); if (j.to === centre.id) sides.add(j.toSide); }
    expect([...sides].sort()).toEqual([1, 2, 3, 4]);
    // Motif 5 joins its sides 1 (to Motif 2) and 2 (to Motif 4) as you go: corner 2 between them gets two slip stitches
    expect(centre.joins!.map((j) => j.side)).toEqual([1, 2]);
    const R = g.rounds[centre.lastRound];
    let doubles = 0;
    for (let i = R.first; i < R.last; i++) if (isJoin(g, i) && isJoin(g, i + 1)) doubles++;
    expect(doubles).toBe(1);
    expect(joinsOf(g).length).toBe(12);
  });
  it('a 3 × 3 honeycomb of the granny hexagon compiles', () => {
    const p = compile(`title: h\n\n${asDef('Hexagon', hex.d.text)}\n\nassembly: honeycomb 3 x 3 of Hexagon, joined as you go.\n`);
    expect(p.graph.pieces!.length).toBe(9);
    expect(validateGraph(p.graph).filter((i) => i.severity === 'error')).toEqual([]);
    // contacts of a 3 × 3 flat-top honeycomb: vertical 3·2, diagonal (2 column pairs): each 2·3 − 1 … counted from the graph
    const contacts = p.graph.pieces!.reduce((a, q) => a + (q.joins?.length ?? 0), 0);
    expect(contacts).toBe(16);
  });
  it('seams: horizontal first, then vertical, with the colour', () => {
    const p = compile(fixture('project_granny_2x2_sc_seam'));
    const seams = p.graph.pieces!.filter((q) => q.role === 'seam');
    expect(seams.map((s) => [s.joins![0].side, s.joins![0].toSide])).toEqual([[3, 1], [3, 1], [2, 4], [2, 4]]);
    expect(p.graph.nodes[seams[0].firstNode].color).toBe('C');
  });
  it('a border round works the perimeter: 4 outward corners, the joins between motifs', () => {
    const p = compile(fixture('project_granny_2x2_border'));
    const per = assemblyPerimeter(p.graph);
    expect(per.entries.filter((e) => e.corner).length).toBe(4);
    expect(per.entries.filter((e) => e.kind === 'join').length).toBe(4);
    expect(per.vertices.filter((v) => v.kind === 'straight').length).toBe(4);
  });
  it('a honeycomb outline has inner corners', () => {
    const p = compile(`title: h\n\n${asDef('Hexagon', hex.d.text)}\n\nassembly: honeycomb 2 x 2 of Hexagon, joined as you go.\n`);
    const per = assemblyPerimeter(p.graph);
    expect(per.entries.some((e) => e.inner)).toBe(true);
    expect(per.entries.filter((e) => e.corner && !e.inner).length).toBeGreaterThan(per.entries.filter((e) => e.inner).length);
  });
});

/* ------------------------------------------------------------------ diagnostics */

describe('project diagnostics', () => {
  it('E_JOIN_MISMATCH carries both counts and a fix', () => {
    const text = `title: m

${GRANNY}
piece Big:
shape: square
Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join.
Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join.

make Motif 1: Square.
make Motif 2: Big, joining side 4 to side 2 of Motif 1.
`;
    const e = errorsOf(text);
    expect(e.map((d) => d.code)).toEqual(['E_JOIN_MISMATCH']);
    expect(e[0].message).toMatch(/has 1 chain spaces?, side 2 of Motif 1 has 2/);
    expect(e[0].message).toMatch(/re-solve Big to 2 chain spaces per side/);
    expect(e[0].piece).toBe('Motif 2');
    expect(e[0].line).toBe(15);
  });
  it('unknown pieces and sides, a side joined twice, joining a piece made later', () => {
    expect(errorsOf(project('make Motif 1: Squar.')).map((d) => d.code)).toEqual(['E_UNKNOWN_PIECE']);
    expect(errorsOf(project('make Motif 1: Square.\nmake Motif 2: Square, joining side 5 to side 2 of Motif 1.')).map((d) => d.code)).toEqual(['E_UNKNOWN_SIDE']);
    expect(errorsOf(project('make Motif 1: Square.\nmake Motif 2: Square, joining side 4 to side 2 of Motif 9.')).map((d) => d.code)).toEqual(['E_UNKNOWN_PIECE']);
    expect(errorsOf(project('make Motif 1: Square, joining side 4 to side 2 of Motif 2.\nmake Motif 2: Square.')).map((d) => d.code)).toEqual(['E_JOIN_ORDER']);
    expect(errorsOf(project('make Motif 1: Square.\nmake Motif 2: Square, joining side 4 to side 2 of Motif 1.\nmake Motif 3: Square, joining side 1 to side 2 of Motif 1.')).map((d) => d.code)).toEqual(['E_SIDE_JOINED_TWICE']);
  });
  it('W_PIECE_UNJOINED; E_NO_ASSEMBLY for a border without pieces', () => {
    const r = compilePattern(project('make Motif 1: Square.\nmake Motif 2: Square, joining side 4 to side 2 of Motif 1.\nmake Motif 3: Square.'));
    expect(r.diagnostics.filter((d) => d.code === 'W_PIECE_UNJOINED').map((d) => d.piece)).toEqual(['Motif 3']);
    expect(errorsOf('title: b\nRnd 1: mr, 6 sc in ring. (6)\nborder:\nRnd 1: sc in each st around.').map((d) => d.code)).toContain('E_SYNTAX');
    expect(errorsOf(`title: b\n\n${GRANNY}\nborder:\nRnd 1: sc in each st and sp around, join.`).length).toBe(0);
  });
  it('errors inside a definition are reported once, named after it, with exact positions', () => {
    const text = project('make 3 Motif: Square.').replace('(36 dc)', '(35 dc)');
    const e = errorsOf(text);
    expect(e.length).toBe(1);
    expect(e[0].code).toBe('E_COUNT_MISMATCH');
    expect(e[0].message.startsWith('Square, Rnd 3:')).toBe(true);
    expect(e[0].piece).toBe('Square');
    expect(e[0].line).toBe(7);
  });
  it('the node cap applies to the whole project and suggests a patch', () => {
    const e = errorsOf(project('assembly: grid 20 x 20 of Square, joined as you go.'));
    expect(e.some((d) => d.code === 'E_SYNTAX' && /representative patch/.test(d.message))).toBe(true);
  });
  it('single-piece joins: "along" without pieces is E_NO_ASSEMBLY', () => {
    expect(errorsOf('title: x\nRnd 1: mr, 6 sc in ring, along side 1 of Motif 1, sl st in next st of it.').map((d) => d.code)).toContain('E_NO_ASSEMBLY');
  });
});

/* ------------------------------------------------------------------ notation forms */

describe('notation forms', () => {
  it('make N name: Def makes name 1 … name N; colourways remap colours', () => {
    const text = `title: c\ncolors: A Cream #ffffff; B Sage #a3b18a; C Clay #c97b5a\n\n${GRANNY.replace('Rnd 2:', 'Rnd 2 (B):')}\nmake 2 Corner: Square.\nmake Odd: Square, colours B=C.\n`;
    const p = compile(text);
    expect(p.graph.pieces!.map((q) => q.name)).toEqual(['Corner 1', 'Corner 2', 'Odd']);
    expect(p.graph.pieces![2].colors).toEqual({ B: 'C' });
    const R = p.graph.rounds[p.graph.pieces![2].firstRound + 1];
    expect(p.graph.nodes[R.first].color).toBe('C');
    const y = estimateYarn(p, P);
    expect(Object.keys(y.byColor!).sort()).toEqual(['B', 'C', 'main']);
    expect(y.byDef!.Square).toBeCloseTo(y.net.meters, 6);
  });
  it('a file of pieces with no make line makes each once, in order', () => {
    const p = compile(fixture('project_granny_pair_explicit'));
    expect(p.graph.pieces!.map((q) => q.name)).toEqual(['Motif 1', 'Motif 2']);
  });
  it('assembly: place sets layout hints', () => {
    const p = compile(project('make Motif 1: Square.\nmake Motif 2: Square, joining side 4 to side 2 of Motif 1.\nassembly: place Motif 1 at 0,0; Motif 2 at 80.5,0,90.'));
    expect(p.graph.pieces![1].place).toEqual({ x: 80.5, y: 0, rot: 90 });
  });
  it('circles join at touch points', () => {
    const text = `title: c

piece Circle:
shape: circle
Rnd 1: mr, 12 dc in ring, join. (12)
Rnd 2: ch 1, 2 sc in each st around, join. (24)

make Circle 1: Circle.
make Circle 2: Circle, joining point 7 to point 1 of Circle 1.
`;
    const p = compile(text);
    const joins = p.graph.nodes.filter((n) => isJoin(p.graph, n.id));
    expect(joins.length).toBe(1);
    expect(p.graph.pieces![1].joins![0]).toMatchObject({ point: 7, toPoint: 1 });
  });
  it('a sewn seam is slst nodes tagged sewn, with a length-based yarn rule', () => {
    const p = compile(project('make Motif 1: Square.\nmake Motif 2: Square.\nseam: side 2 of Motif 1 to side 4 of Motif 2, with whip stitch.'));
    const s = p.graph.pieces![2];
    for (let i = s.firstNode; i <= s.lastNode; i++) expect(p.graph.nodes[i]).toMatchObject({ type: 'slst', tag: 'sewn' });
    const y = estimateYarn(p, P);
    expect(y.seams).toBeCloseTo(((s.lastNode - s.firstNode + 1) * 3 * P.stitches.sc.width) / 1000, 6);
  });
  it('easing allows up to 10 %', () => {
    const rect = (name: string, n: number) => `piece ${name}:\nFoundation: ch ${n + 1}.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (${n})\nRow 2: ch 1, sc in each st across. (${n})\n`;
    const text = (flag: string) => `title: e\n\n${rect('A', 20)}\n${rect('B', 21)}\nmake A1: A.\nmake B1: B.\nseam: side 1 of A1 to side 1 of B1, with sc seam${flag}.\n`;
    expect(errorsOf(text('')).map((d) => d.code)).toEqual(['E_JOIN_MISMATCH']);
    expect(errorsOf(text(', easing'))).toEqual([]);
    expect(errorsOf(text(', easing').replace(/ch 22/, 'ch 26').replace(/\(21\)/g, '(25)')).map((d) => d.code)).toEqual(['E_JOIN_MISMATCH']);
  });
});

/* ------------------------------------------------------------------ queries */

describe('piece queries', () => {
  const p = compile(fixture('project_granny_2x2_jayg'));
  const g = p.graph;
  it('yarnPrev stops at a piece start; single-piece graphs are one implicit piece', () => {
    expect(yarnPrev(g, g.pieces![1].firstNode)).toBeUndefined();
    expect(yarnPrev(g, g.pieces![1].firstNode + 1)).toBe(g.pieces![1].firstNode);
    const single = compile('title: s\nRnd 1: mr, 6 sc in ring. (6)').graph;
    expect(piecesOf(single).length).toBe(1);
    expect(yarnPrev(single, 3)).toBe(2);
  });
  it('pieceGraph cuts out a standalone, valid piece whose last round reads as the definition', () => {
    const one = pieceGraph(g, 3);
    expect(validateGraph(one).filter((i) => i.severity === 'error')).toEqual([]);
    const def = pieceGraph(g, 0);
    expect(one.nodes.length).toBe(def.nodes.length);
    const R = one.rounds[2], D = def.rounds[2];
    const spaces = (x: Graph, r: number) => x.spaces.filter((s) => s.round === r).map((s) => s.chains.length).sort().join(',');
    expect(spaces(one, 2)).toBe(spaces(def, 2));
    expect(R.stitchCount).toBe(D.stitchCount);
  });
  it('sides: a square has 4, numbered from the first corner; facing reverses', () => {
    const S = sidesOf(g, 0);
    expect(S.shape).toBe('polygon');
    expect(S.sides.map((s) => s.entries.length)).toEqual([13, 13, 13, 13]);
    expect(facing(S.sides[0])[0]).toEqual(S.sides[0].entries[12]);
  });
  it('rows: a rectangle has top, row ends, foundation, row ends', () => {
    const r = compile(`title: r\n\npiece Panel:\nFoundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (5)\nRows 2-4: ch 1, sc in each st across. (5)\n\nmake Panel 1: Panel.\nmake Panel 2: Panel.\nseam: side 2 of Panel 1 to side 4 of Panel 2, with mattress.\n`);
    const S = sidesOf(r.graph, 0);
    expect(S.shape).toBe('rows');
    expect(S.sides.map((s) => s.kind)).toEqual(['top', 'rowEnds', 'foundation', 'rowEnds']);
    expect(S.sides.map((s) => s.entries.length)).toEqual([5, 6, 5, 6]);
  });
});

/* ------------------------------------------------------------------ corpus projects */

describe('data/corpus/projects', () => {
  const dir = new URL('../../../../data/corpus/projects/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.cro'));
  // properties of whatever the folder holds (its count grows with every transcription batch)
  it('every file is a multi-piece project whose declared shapes are its pieces\' shapes', () => {
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const r = compilePattern(readFileSync(new URL(f, dir), 'utf8'));
      expect(r.ast!.project, f).toBeDefined();
      const g = r.pattern!.graph;
      const made = g.pieces!.filter((P) => P.role === 'piece');
      expect(made.length, f).toBeGreaterThanOrEqual(2);
      expect(new Set(made.map((P) => P.name)).size, f).toBe(made.length);
      for (const P of made) {
        // a declared polygon is never read as a circle (or another polygon) without a W_SHAPE —
        // and the files compile without warnings (below), so it is that polygon
        if (P.shape && P.shape.n >= 3 && !P.shape.part) expect(sidesOf(g, P.id), `${f}: ${P.name}`).toMatchObject({ shape: 'polygon', n: P.shape.n });
      }
    }
  });
  for (const f of files) {
    it(`${f} compiles with no errors or warnings, validates and round-trips`, () => {
      const text = readFileSync(new URL(f, dir), 'utf8');
      const r = compilePattern(text);
      expect(r.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message)).toEqual([]);
      expect(validateGraph(r.pattern!.graph).filter((i) => i.severity === 'error')).toEqual([]);
      const again = compile(print(r.ast!, { terms: 'UK' }));
      expect(stripSrc(again.graph)).toBe(stripSrc(r.pattern!.graph));
    });
  }
  it('a 12-motif project compiles in well under 100 ms; 80 motifs stay under the node cap', () => {
    const t = fixture('project_granny_2x2_jayg').replace('grid 2 x 2', 'grid 3 x 4');
    compilePattern(t);
    // best of five: the claim is about the algorithm, not one wall-clock sample on a busy runner
    let best = Infinity;
    let p = compile(t);
    for (let i = 0; i < 5; i++) { const t0 = performance.now(); p = compile(t); best = Math.min(best, performance.now() - t0); }
    console.log(`[project] 12-motif compile: best ${best.toFixed(1)} ms`);
    expect(best).toBeLessThan(100);
    expect(p.graph.pieces!.length).toBe(12);
    const big = compile(fixture('project_granny_2x2_jayg').replace('grid 2 x 2', 'grid 8 x 10'));
    expect(big.graph.pieces!.length).toBe(80);
  });
});

/* ------------------------------------------------------------------ counter */

describe('counter through a project', () => {
  const p = compile(fixture('project_granny_2x2_jayg'));
  it('piece headers, join steps naming the neighbour, identical copies collapsed', () => {
    const L = buildSteps(p);
    expect(L.pieces!.map((x) => x.header)).toEqual([
      'Motif 1 (1 of 4) — Square',
      'Motif 2 (2 of 4) — Square, joined on side 4 (to Motif 1 side 2)',
      'Motif 3 (3 of 4) — Square, joined on side 1 (to Motif 2 side 3)',
      'Motif 4 (4 of 4) — Square, joined on sides 1 and 2 (to Motif 1 side 3, Motif 3 side 4)',
    ]);
    expect(L.pieces![3].sameAsText).toBe('Same as Motif 1, but joined as you go on its last round: side 1 to side 3 of Motif 1 and side 2 to side 4 of Motif 3.');
    const js = L.pieces![1].joinSteps.map((k) => L.steps[k]);
    expect(js.length).toBe(4);
    expect(js[0].text).toBe('sl st in corner space of Motif 1');
    expect(js.every((s) => s.join?.[0] === 'Motif 1' && s.piece === 1)).toBe(true);
    // steps never span two pieces
    for (const s of L.steps) expect(p.graph.rounds[p.graph.nodes[s.first].round].piece).toBe(p.graph.rounds[p.graph.nodes[s.last].round].piece);
  });
  it('progress is remembered by piece', async () => {
    const { newProgress, next, reconcile, pieceProgress } = await import('../counter');
    const L = buildSteps(p);
    let pr = newProgress('x', p, 0);
    for (let k = 0; k < L.pieces![1].firstStep + 3; k++) pr = next(pr, L, p.graph, k);
    expect(pr.anchor.piece).toBe('Motif 2');
    expect(pr.pieceTimes!['Motif 1'].end).toBeDefined();
    expect(pieceProgress(p.graph, pr.nodeIndex)[0].finished).toBe(true);
    // the pattern changes before Motif 2 (Motif 1 gets a comment line): the place is kept by piece
    const edited = compile(fixture('project_granny_2x2_jayg').replace('assembly:', '# a note\nassembly:'));
    const r = reconcile(pr, edited, 99);
    expect(r.progress.anchor.piece).toBe('Motif 2');
  });
});
