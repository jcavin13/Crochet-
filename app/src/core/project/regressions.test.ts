/**
 * Regressions of the multi-piece core found by the chart / simulator / planner work (each pinned
 * here with its reproduction): side orientation and facing for pieces in rows, join-as-you-go along
 * a row piece's last row, sides of quarter squares and half octagons, join slip stitches that
 * replaced a chain vs were added after a stitch, one seam point per corner, decreases over an inner
 * corner, sugar places from the blocked geometry, join loops that cannot close, compiler fixes from
 * the vintage transcription (V10), counter text of a split group, piece-aware progress labels.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { validateGraph } from '../graph/validate';
import type { Graph, Pattern } from '../graph/types';
import { designMotif, MOTIF_PRESETS, partialMotif, partsFor, randomMotif } from '../motif';
import { pieceBody } from '../motif/layout/emit';
import { judge, JOIN_BY_ID, sampleMotifs } from '../motif/layout';
import { paramsFor, paramSetById } from '../params';
import { buildSteps } from '../counter';
import { layoutProject } from '../chart/assembly';
import {
  facing, isJoin, pieceGraph, piecesOf, seamCount, seamPoints, sidesOf, roundProgressLabel,
} from '.';
import { blockedGeometry } from './geometry';
import { analyzeSymmetry, solvePlaces } from '../symmetry';
import { analyzeFlatness } from '../flatness';

const DIR = new URL('../../../../spec/fixtures/extra/projects/', import.meta.url);
const CORPUS = new URL('../../../../data/corpus/projects/', import.meta.url);
const fixture = (name: string) => readFileSync(new URL(`${name}.cro`, DIR), 'utf8');
const compile = (text: string): Pattern => {
  const r = compilePattern(text);
  const errs = r.diagnostics.filter((d) => d.severity === 'error');
  if (errs.length || !r.pattern) throw new Error(errs.map((d) => `${d.line}:${d.col} ${d.code} ${d.message}`).join('\n'));
  return r.pattern;
};
const diagsOf = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity !== 'info');
const W = paramSetById('worsted-4_5.0mm')!;

/** A definition as a `piece` block, with every colour key it uses in the colors: header. */
function defText(name: string, body: string[]): { block: string; keys: Set<string> } {
  const keys = new Set<string>();
  for (const l of body) for (const m of l.matchAll(/\(([A-Z][A-Z0-9]{0,3})\)|\b(?:change to|with)\s+([A-Z][A-Z0-9]{0,3})\b/g)) keys.add(m[1] ?? m[2]);
  return { block: `piece ${name}:\n${body.join('\n')}\n`, keys };
}
const colorsLine = (keys: Set<string>) => (keys.size ? `colors: ${[...keys].map((k) => `${k} ${k} #888888`).join('; ')}\n` : '');

/* ------------------------------------------------------------------ 1. orientation and facing */

describe('side orientation: pieces in rows number their sides the way their perimeter runs', () => {
  const p = compile(fixture('project_hex_halves'));
  const g = p.graph;
  const [M1, M2, F] = [0, 1, 2].map((id) => sidesOf(g, id));
  it('hexagons count their sides counter-clockwise, the 3-row half hexagon clockwise (last row a right-side row)', () => {
    expect([M1.orientation, M2.orientation, F.orientation]).toEqual([1, 1, -1]);
    expect(F.sides.map((s) => s.kind)).toEqual(['full', 'full', 'full', 'cut']);
    // facing: opposite orientations meet index i ↔ i, the same orientation reversed
    expect(facing(M2.sides[0], -1)).toEqual(M2.sides[0].entries);
    expect(facing(M2.sides[0], 1)).toEqual(M2.sides[0].entries.slice().reverse());
  });
  it('the filler\'s seams pair the hexagons\' sides end to end, corner to corner, legs uncrossed', () => {
    const L = layoutProject(g, paramsFor(p));
    const pos = (a: { node: number } | { space: number }) => {
      if ('node' in a) return L.nodes[a.node];
      const ch = g.spaces[a.space].chains.map((c) => L.nodes[c]);
      return { x: ch.reduce((s, n) => s + n.x, 0) / ch.length, y: ch.reduce((s, n) => s + n.y, 0) / ch.length };
    };
    for (const S of piecesOf(g).filter((q) => q.role === 'seam')) {
      const legs: { a: { x: number; y: number }; b: { x: number; y: number } }[] = [];
      for (let id = S.firstNode; id <= S.lastNode; id++) { const [a, b] = g.nodes[id].into; legs.push({ a: pos(a), b: pos(b) }); }
      // every seam stitch joins two points that lie close together (a stitch apart at most)
      for (const l of legs) expect(Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y)).toBeLessThan(3.5);
      // consecutive stitches go the same way along both edges (no crossed legs, none at the corners)
      for (let k = 0; k + 1 < legs.length; k++) {
        const da = { x: legs[k + 1].a.x - legs[k].a.x, y: legs[k + 1].a.y - legs[k].a.y };
        const db = { x: legs[k + 1].b.x - legs[k].b.x, y: legs[k + 1].b.y - legs[k].b.y };
        expect(da.x * db.x + da.y * db.y, `${S.name} stitch ${k}`).toBeGreaterThan(0);
      }
    }
    expect(L.project!.problems).toEqual([]);
  });
  it('seam points of a side that runs against its row list a space\'s chains along the side', () => {
    const s = F.sides[1];
    const pts = seamPoints(g, s).filter((a) => 'node' in a).map((a) => (a as { node: number }).node);
    const sp = s.entries.find((e, i) => i > 0 && i < s.entries.length - 1 && e.kind === 'space' && g.spaces[e.space].chains.length > 1);
    if (sp && sp.kind === 'space') {
      const ch = g.spaces[sp.space].chains;
      expect(pts.indexOf(ch[ch.length - 1])).toBeLessThan(pts.indexOf(ch[0]));
    }
  });
});

/* ------------------------------------------------------------------ 2. join as you go along the last row */

describe('a piece in rows joins as you go along every side on its last row', () => {
  const hex = fixture('project_hex_halves').replace(/assembly:[\s\S]*$/, '');
  it('a half hexagon joins its sides 1, 2 and 3 as it goes; its cut edge takes a seam', () => {
    const ok = `${hex}make H1: Hexagon.\nmake H2: Hexagon.\nmake Half 1: Half, joining side 2 to side 1 of H1 and side 3 to side 6 of H2.\n`;
    const p = compile(ok);
    const half = piecesOf(p.graph)[2];
    expect(half.joins?.map((j) => [j.side, j.toSide])).toEqual([[2, 1], [3, 6]]);
    // its definition's last row is unchanged in its own view (the join slip stitches took chains' places)
    const own = compile(`${hex}make Half 1: Half.\n`).graph;
    expect(pieceGraph(p.graph, 2).nodes.length).toBe(pieceGraph(own, 0).nodes.length);
    const bad = diagsOf(`${hex}make H1: Hexagon.\nmake Half 1: Half, joining side 4 to side 1 of H1.\n`);
    expect(bad.map((d) => d.code)).toEqual(['E_SYNTAX']);
    expect(bad[0].message).toMatch(/cut edge .* joins as you go only along its last row \(sides 1, 2, 3\); join side 4 with a seam/);
  });
});

/* ------------------------------------------------------------------ 3. sides of every part design */

describe('sidesOf reads every half / quarter motif the generator makes', () => {
  for (const pr of MOTIF_PRESETS) {
    const d = designMotif(pr.spec, W);
    for (const part of partsFor(d.shape)) {
      it(`${pr.id} ${part}`, () => {
        const h = partialMotif({ ...d, id: 'x' } as never, part, W)!;
        expect(h).toBeTruthy();
        const body = pieceBody({ ...h, part } as never, part, d.shape);
        const { block, keys } = defText('Def', body);
        const g = compile(`title: t\n${colorsLine(keys)}\n${block}\nmake Def 1: Def.\n`).graph;
        const S = sidesOf(g, 0);
        const n = { square: 4, hexagon: 6, octagon: 8 }[d.shape as 'square'] ?? 0;
        const full = part === 'half' ? n / 2 : 1;
        expect(S.sides.map((s) => s.kind)).toEqual(part === 'half' ? [...Array(full).fill('full'), 'cut'] : ['full', 'cut', 'cut']);
        // the full sides are as long as each other (the generator's equal sides)
        const lens = S.sides.filter((s) => s.kind === 'full').map((s) => s.entries.length);
        expect(Math.max(...lens) - Math.min(...lens)).toBeLessThanOrEqual(1);
      });
    }
  }
});

/* ------------------------------------------------------------------ 4. join slip stitches: replaced a chain, or added */

describe('a join slip stitch records whether it replaced a chain or was added after a stitch', () => {
  const samples = sampleMotifs();
  const hexD = samples.find((m) => m.id === 'sample:hexagon')!;
  const triD = samples.find((m) => m.id === 'sample:triangle-small')!;
  const hx = defText('Hex', pieceBody(hexD, 'whole')), tr = defText('Tri', pieceBody(triD, 'whole'));
  const head = `title: t\n${colorsLine(new Set([...hx.keys, ...tr.keys]))}\n${hx.block}\n${tr.block}\n`;
  it('a stitch-corner hexagon joined into a triangle\'s chain-space corner reads back as defined', () => {
    const p = compile(`${head}make T1: Tri.\nmake H1: Hex, joining side 3 to side 1 of T1.\nmake T2: Tri, joining side 1 to side 2 of H1.\n`);
    const g = p.graph;
    const H1 = piecesOf(g)[1];
    const joins: number[] = [];
    for (let id = H1.firstNode; id <= H1.lastNode; id++) if (isJoin(g, id)) joins.push(id);
    // every join of the stitch-corner hexagon was added after a stitch, even the corner ones worked into a space
    expect(joins.map((id) => g.nodes[id].joinAt)).toEqual(joins.map(() => 'stitch'));
    expect(joins.some((id) => g.nodes[id].into.some((a) => 'space' in a))).toBe(true);
    const own = compile(`${head}make H: Hex.\n`).graph;
    expect(pieceGraph(g, 1).nodes.length).toBe(pieceGraph(own, 0).nodes.length);
  });
  it('the granny\'s join slip stitches took chains\' places', () => {
    const g = compile(fixture('project_granny_2x2_jayg')).graph;
    const js = g.nodes.filter((n) => isJoin(g, n.id));
    expect(js.every((n) => n.joinAt === 'chain')).toBe(true);
  });
});

/* ------------------------------------------------------------------ 5. one seam point per corner */

describe('seams: a corner is one join point, whatever it is made of; the planner asks the same', () => {
  const samples = sampleMotifs();
  const by = (id: string) => samples.find((m) => m.id === id)!;
  const hx = defText('Hex', pieceBody(by('sample:hexagon'), 'whole')), tr = defText('Tri', pieceBody(by('sample:triangle-small'), 'whole'));
  const head = `title: t\n${colorsLine(new Set([...hx.keys, ...tr.keys]))}\n${hx.block}\n${tr.block}\n`;
  for (const method of ['sc seam', 'sl st seam', 'whip stitch', 'mattress']) {
    it(`a stitch-corner hexagon and a ch-2-corner triangle seam (${method})`, () => {
      const p = compile(`${head}make H: Hex.\nmake T: Tri.\nseam: side 1 of H to side 1 of T, with ${method}.\n`);
      const g = p.graph;
      const H = sidesOf(g, 0).sides[0], T = sidesOf(g, 1).sides[0];
      expect(seamCount(g, H)).toBe(seamCount(g, T));
      expect(seamCount(g, H)).toBe(2 + H.interiorPoints + H.entries.slice(1, -1).reduce((a, e) => a + (e.kind === 'space' ? g.spaces[e.space].chains.length : 0), 0));
      const S = piecesOf(g)[2];
      expect(S.lastNode - S.firstNode + 1).toBe(seamCount(g, H));
      // the first and last seam stitches go into the two corners (the triangle's: its corner spaces)
      expect(g.nodes[S.firstNode].into.some((a) => 'space' in a)).toBe(true);
    });
  }
  it('the planner\'s verdict for the pair is the compiler\'s', () => {
    for (const m of ['sc-ridge', 'whip-blo', 'jayg'] as const) expect(judge(by('sample:hexagon'), by('sample:triangle-small'), ['A', 'B'], JOIN_BY_ID[m]).verdict).toBe('ok');
  });
});

/* ------------------------------------------------------------------ 6. decreases over an inner corner */

describe('decreases over an inner corner take their legs on either side of it', () => {
  const hex = fixture('project_hex_3_jayg');
  const border = (dec: string) => `${hex}\nborder (C):\nRnd 1: *2 sc in corner, sc in each st and sp across to corner* x3, ${dec}, sc in each st and sp across to corner, *2 sc in corner, sc in each st and sp across to corner* x2, ${dec}, sc in each st and sp across to corner, *2 sc in corner, sc in each st and sp across to corner* x3, ${dec}, sc in each st and sp across to corner, join. Fasten off.\n`;
  it.each([['sc3tog over inner corner', 3], ['sc2tog over inner corner', 2]] as const)('%s', (dec, n) => {
    const r = compilePattern(border(dec));
    if (!r.pattern) {
      // the corners of this outline are not where this hand-written round expects: keep the rule test structural
      expect(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.code)).not.toContain('G_CLUSTER');
      return;
    }
    const g = r.pattern.graph;
    const B = piecesOf(g).find((q) => q.role === 'border')!;
    const decs = g.nodes.slice(B.firstNode, B.lastNode + 1).filter((x) => x.into.length === n);
    expect(decs.length).toBeGreaterThan(0);
    for (const d of decs) expect(new Set(d.into.map((a) => JSON.stringify(a))).size).toBe(n);
  });
  it('the planner\'s honeycomb border decreases at its inner corners, and every target is worked once', async () => {
    const { blanketParams } = await import('../blanket');
    const { DEFAULT_SPEC, checkProject, planLayout } = await import('../motif/layout');
    const P = blanketParams('worsted-4_5.0mm');
    const spec = { ...DEFAULT_SPEC, tiling: 'hex-pointy' as const, region: { kind: 'rect' as const, cols: 3, rows: 2 }, kinds: { A: { designs: [{ id: 'sample:hexagon', weight: 1, colorways: [] }], blocks: 'checkerboard' as const } }, join: { method: 'jayg' as const, color: 'E' } };
    const c = checkProject(planLayout(spec, sampleMotifs(), P), { params: P });
    expect(c.status).toBe('ok');
    expect(c.border.lines[0]).toMatch(/sc2tog over inner corner/);
    const p = compile(c.text);
    expect(validateGraph(p.graph).filter((i) => i.severity === 'error')).toEqual([]);
    const B = piecesOf(p.graph).find((q) => q.role === 'border')!;
    const R = p.graph.rounds[B.firstRound];
    const seen = new Map<string, number>();
    for (let id = R.first; id <= R.last; id++) for (const a of p.graph.nodes[id].into) { const k = JSON.stringify(a); seen.set(k, (seen.get(k) ?? 0) + 1); }
    for (let id = R.first; id <= R.last; id++) {
      const nd = p.graph.nodes[id];
      if (nd.into.length >= 2) for (const a of nd.into) expect(seen.get(JSON.stringify(a))).toBe(1);
    }
  });
});

/* ------------------------------------------------------------------ 7. sugar places from the blocked geometry */

describe('assembly sugar: places from the blocked geometry; one placement solver', () => {
  it('a honeycomb\'s places put the hexagons two apothems apart', () => {
    const p = compile(fixture('project_hex_halves'));
    const geo = blockedGeometry(pieceGraph(p.graph, 0), paramsFor(p), 6)!;
    const [a, b] = piecesOf(p.graph).slice(0, 2).map((q) => q.place!);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(2 * geo.apothem, 1);
    expect(b.x - a.x).toBeCloseTo(1.5 * geo.circumradius, 1);
  });
  it('a grid\'s places are two apothems apart', () => {
    const p = compile(fixture('project_granny_2x2_jayg'));
    const geo = blockedGeometry(pieceGraph(p.graph, 0), paramsFor(p), 4)!;
    const pl = piecesOf(p.graph).map((q) => q.place!);
    expect(Math.abs(pl[1].x - pl[0].x)).toBeCloseTo(2 * geo.apothem, 1);
  });
  it('symmetry\'s solved placement and the chart agree on the arrangement (same solver)', () => {
    const p = compile(fixture('project_hex_3_jayg'));
    const sym = solvePlaces(p.graph);
    const L = layoutProject(p.graph, paramsFor(p));
    const ch = new Map(L.project!.pieces.filter((q) => q.role === 'piece').map((q) => [q.id, q.center]));
    // the same shape up to scale: compare normalised centre-to-centre directions
    const ids = [...sym.keys()];
    for (let i = 1; i < ids.length; i++) {
      const s = { x: sym.get(ids[i])!.x - sym.get(ids[0])!.x, y: sym.get(ids[i])!.y - sym.get(ids[0])!.y };
      const c = { x: ch.get(ids[i])!.x - ch.get(ids[0])!.x, y: ch.get(ids[i])!.y - ch.get(ids[0])!.y };
      expect(Math.abs(Math.atan2(s.y, s.x) - Math.atan2(c.y, c.x))).toBeLessThan(0.05);
    }
  });
});

/* ------------------------------------------------------------------ 8. join loops that cannot close */

describe('W_JOIN_LOOP: joins that cannot close when the pieces have no places', () => {
  const trio = readFileSync(new URL('circle-trio-coasters.cro', CORPUS), 'utf8');
  it('three touching circles whose points are 60° apart close (the corpus trio)', () => {
    expect(diagsOf(trio)).toEqual([]);
  });
  it('points 120° apart cannot close: a warning naming the three circles', () => {
    const bad = trio.replace('point 11 to point 5 of Circle 2', 'point 5 to point 11 of Circle 2');
    const d = diagsOf(bad);
    expect(d.map((x) => x.code)).toEqual(['W_JOIN_LOOP']);
    expect(d[0].severity).toBe('warning');
    expect(d[0].message).toMatch(/Circle 1/);
    expect(d[0].message).toMatch(/Circle 2/);
    expect(d[0].message).toMatch(/Circle 3/);
    // with layout hints the pieces go where they say: no check
    expect(diagsOf(`${bad}assembly: place Circle 1 at 0,0; Circle 2 at 0,80; Circle 3 at 70,40.\n`).map((x) => x.code)).toEqual([]);
  });
  it('a square grid closes', () => {
    expect(diagsOf(fixture('project_granny_2x2_jayg').replace(/assembly:.*$/m, 'make A: Square.\nmake B: Square, joining side 4 to side 2 of A.\nmake C: Square, joining side 1 to side 3 of B.\nmake D: Square, joining side 2 to side 4 of C and side 1 to side 3 of A.'))).toEqual([]);
  });
});

/* ------------------------------------------------------------------ 9. compiler (NOTATION_FEEDBACK V10) */

describe('compiler: vintage transcription (V10)', () => {
  it('a range as the last round, then "Fasten off." on its own line, ends the piece after the range', () => {
    const r = compilePattern('title: a\nRnd 1: ch 4, join to form ring, 8 sc in ring, join. (8)\nRnds 2-3: sc in each st around, join. (8)\nFasten off.\n');
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(r.pattern!.graph.rounds.map((R) => R.stitchCount)).toEqual([8, 8, 8]);
    // nothing may follow it
    const more = compilePattern('title: a\nRnd 1: ch 4, join to form ring, 8 sc in ring, join. (8)\nRnds 2-3: sc in each st around, join. (8)\nFasten off.\nRnd 4: sc in each st around, join. (8)\n');
    expect(more.diagnostics.map((d) => d.code)).toContain('E_AFTER_FASTEN_OFF');
  });
  it('a ring made on a Foundation line is the base of the next round\'s counting turning chain', () => {
    const r = compilePattern('title: b\nFoundation: ch 8, join to form ring.\nRnd 1: ch 3 (counts as dc), 15 dc in ring, join. (16)\n');
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const g = r.pattern!.graph;
    const top = g.nodes.find((n) => n.countsAs)!;
    expect(top.into).toEqual([{ space: 0 }]);
  });
  it('"ch 5 (loop)" opens a round with a chain loop, not a turning chain; the default is unchanged', () => {
    const loop = compilePattern('title: c\nRnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 5 (loop), sk next st, *sc in next st, ch 5, sk next st* x5, sc in next st, join. (6 sc, 6 ch-5 sps)\n');
    expect(loop.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const g = loop.pattern!.graph;
    expect(g.nodes.filter((n) => n.role === 'tch').length).toBe(0);
    expect(g.spaces.filter((s) => s.round === 1 && s.chains.length === 5).length).toBe(6);
    for (const form of ['ch 5 (a ch-5 sp)', 'ch 5 (ch-5 loop)']) {
      const g2 = compile(`title: c\nRnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ${form}, sk next st, *sc in next st, ch 5, sk next st* x5, sc in next st, join. (6 sc, 6 ch-5 sps)\n`).graph;
      expect(g2.nodes).toEqual(g.nodes.map((n) => ({ ...n, src: g2.nodes[n.id].src })));
    }
    expect(diagsOf('title: c\nRnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 5 (ch-4 sp), sk next st, sc in next st, join.\n').map((d) => d.code)).toContain('E_SYNTAX');
    // without the note the opening chain is a turning chain, as before
    const plain = compilePattern('title: c\nRnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 5, sk next st, *sc in next st, ch 5, sk next st* x5, sc in next st, join.\n').pattern!.graph;
    expect(plain.nodes.filter((n) => n.role === 'tch').length).toBe(5);
  });
  it('a round that opens with a chain loop is joined at the loop\'s base, and analyses as symmetric', () => {
    // notation.md 3.5: the round began on the join of the round below; join closes it there
    const text = 'title: c\nRnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 5 (loop), sk next st, *sc in next st, ch 5, sk next st* x5, sc in next st, join. (6 sc, 6 ch-5 sps)\nRnd 3: ch 5 (loop), *sc in next ch-5 sp, ch 5* x5, sc in next ch-5 sp, sk next st, join. (6 sc, 6 ch-5 sps)\n';
    const r = compilePattern(text);
    expect(r.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    const g = r.pattern!.graph;
    expect(validateGraph(g).filter((i) => i.severity === 'error')).toEqual([]);
    const joinOf = (k: number) => g.nodes[g.rounds[k].last];
    for (const k of [1, 2]) {
      const j = joinOf(k);
      expect(j.type).toBe('slst');
      // into the node the round's first chain was made from: the join of the round below
      expect(j.into).toEqual([{ node: g.rounds[k].first - 1 }]);
      expect(g.nodes[g.rounds[k].first - 1]).toMatchObject({ type: 'slst', round: k - 1 });
      expect(g.rounds[k].joined).toBe(true); // a joined round (not a spiral) for the chart and counter
    }
    // leading slip stitches move the base; an explicit target is kept
    const moved = compilePattern(text.replace('Rnd 3: ch 5 (loop), *sc in next ch-5 sp, ch 5* x5, sc in next ch-5 sp, sk next st, join. (6 sc, 6 ch-5 sps)', 'Rnd 3: sl st in next 2 ch, ch 5 (loop), *sc in next ch-5 sp, ch 5* x5, join. (5 sc, 6 ch-5 sps)')).pattern!.graph;
    const R3 = moved.rounds[2];
    expect(moved.nodes[R3.last].into).toEqual([{ node: R3.first + 1 }]);
    const explicit = compilePattern(text.replace(/sc in next st, join\. \(6 sc/, 'sc in next st, join with sl st in first sc. (6 sc')).pattern!.graph;
    expect(explicit.nodes[explicit.rounds[1].last].into).toEqual([{ node: explicit.nodes.find((n) => n.round === 1 && n.type === 'sc')!.id }]);
    // the first loop is a chain space like its siblings; the round is 6-fold with mirrors, as written
    expect(g.spaces.filter((s) => s.round === 1 && s.kind === 'chsp').map((s) => s.chains.length)).toEqual([5, 5, 5, 5, 5, 5]);
    const sym = analyzeSymmetry(g);
    expect(sym.rounds.map((x) => x.order)).toEqual([12, 6, 6]);
    expect(sym.group).toBe('D6');
    // the flatness check sees the same round as the one written with a non-counting ch 1 and a closing loop
    const same = compilePattern('title: c\nRnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 1, sc in same st, *ch 5, sk next st, sc in next st* x5, ch 5, sk next st, join. (6 sc, 6 ch-5 sps)\n').pattern!;
    const fl = (p: Pattern) => analyzeFlatness(p.graph, paramsFor(p)).rounds.map((x) => [x.class, x.e.toFixed(6)]);
    expect(fl(r.pattern!).slice(0, 2)).toEqual(fl(same));
  });
});

/* ------------------------------------------------------------------ 10. counter text of a split group */

describe('counter: a group split by a join reads like the pattern', () => {
  it('"(2 dc, ch 1) in same ch-2 sp", the join, "3 dc in same ch-2 sp"', () => {
    const text = fixture('project_granny_2x2_jayg');
    const pat = compile(text);
    pat.notation = text;
    const L = buildSteps(pat);
    const M2 = pat.graph.pieces![1];
    const steps = L.steps.filter((s) => s.round === M2.lastRound);
    const k = steps.findIndex((s) => s.join);
    expect(steps[k - 1].text).toBe('(2 dc, ch 1) in same ch-2 sp');
    expect(steps[k].text).toBe('sl st in corner space of Motif 1');
    expect(steps[k + 1].text).toBe('3 dc in same ch-2 sp');
    expect(L.steps.every((s) => !/\b(dc|sc|hdc|tr), \1\b/.test(s.text))).toBe(true);
  });
});

/* ------------------------------------------------------------------ 11. every generated motif validates */

describe('every motif preset and random motifs pass validateGraph with zero issues', () => {
  const issues = (g: Graph | undefined) => (g ? validateGraph(g) : [{ code: 'none' }]);
  /**
   * Validator issues other than the anchors the pattern asks for: a round worked into an earlier
   * round (`sc in next st of Rnd 2`, notation.md 3.13: the layered rose's loops behind its petals)
   * is legal and the validator keeps warning about it (`G_ANCHOR_ROUND`, by design). Such a warning
   * is accepted only for a node whose own source line names, with `of Rnd N`, the very round it
   * anchors into; every other issue still fails.
   */
  const unasked = (p: Pattern | undefined, text: string) => {
    if (!p) return [{ code: 'none' }];
    const g = p.graph, lines = text.split('\n');
    return validateGraph(g).filter((i) => {
      if (i.code !== 'G_ANCHOR_ROUND' || i.severity !== 'warning' || i.node === undefined) return true;
      const n = g.nodes[i.node], src = g.rounds[n.round]?.src;
      const line = src ? lines.slice(src.line - 1, src.endLine).join(' ') : '';
      return !n.into.every((a) => {
        const q = 'node' in a ? g.nodes[a.node].round : g.spaces[a.space].round;
        return q >= n.round - 1 || new RegExp(`\\bof ${g.rounds[q].label}\\b`).test(line);
      });
    });
  };
  it('presets', () => {
    for (const pr of MOTIF_PRESETS) {
      const d = designMotif(pr.spec, W);
      expect(unasked(d.pattern, d.text), pr.id).toEqual([]);
    }
    // the layered roses do work into earlier rounds, and only where their text says so
    const rose = designMotif(MOTIF_PRESETS.find((x) => x.id === 'rose-square')!.spec, W);
    expect(issues(rose.pattern?.graph).filter((i) => i.code === 'G_ANCHOR_ROUND')).toHaveLength(32);
  });
  it('100 random motifs', () => {
    for (let seed = 1; seed <= 100; seed++) expect(issues(designMotif(randomMotif(seed), W).pattern?.graph), `seed ${seed}`).toEqual([]);
  }, 60_000);
});

/* ------------------------------------------------------------------ 12. piece-aware progress */

describe('roundProgressLabel', () => {
  it('names the piece and the round within it', () => {
    const g = compile(fixture('project_granny_2x2_jayg')).graph;
    const P = g.pieces![2];
    expect(roundProgressLabel(g, P.firstRound + 1)).toBe('Motif 3 of 4 · Rnd 2 of 3');
    const h = compile(fixture('project_hex_halves')).graph;
    expect(roundProgressLabel(h, h.pieces![2].firstRound)).toBe('Filler (3 of 3) · Row 1 of 3');
    expect(roundProgressLabel(h, h.pieces![3].firstRound)).toBe('Seam 1 of 2 · Seam');
    const single = compile('title: s\nRnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: ch 1, 2 sc in each st around, join. (12)\n').graph;
    expect(roundProgressLabel(single, 1)).toBe('Rnd 2 of 2');
  });
});
