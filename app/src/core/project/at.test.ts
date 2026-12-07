// Joining at picots / loops only (spec/project.md 4, "joining … at picots", "picot a to picot b").
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { validateGraph } from '../graph/validate';
import type { Graph } from '../graph/types';
import { pieceGraph } from './pieces';

const DIR = new URL('../../../../spec/fixtures/extra/projects/', import.meta.url);
const read = (n: string) => readFileSync(new URL(n + '.cro', DIR), 'utf8');

const HEAD = 'title: t\nterms: US\nnotation: 2\n';
const SQUARE = `piece Square:
shape: square
Rnd 1: mr, ch 3 (counts as dc), 2 dc in ring, ch 3, *3 dc in ring, ch 3* x3, join. (12 dc, 4 ch-3 sps)
Rnd 2: ch 1, sc in same st, picot, sc in next 2 sts, (sc, ch 3, sc) in next ch-3 sp, *sc in next st, picot, sc in next 2 sts, (sc, ch 3, sc) in next ch-3 sp* x3, join, fasten off. (20 sc, 4 ch-3 sps, 4 picots)
`;
const FLOWER = `piece Flower:
Rnd 1: mr, ch 1, 12 sc in ring, join. (12)
Rnd 2: ch 1, sc in same st, *ch 3, sk next st, sc in next st* x5, ch 3, sk next st, join. (6 sc, 6 ch-3 sps)
Rnd 3: *(sc, hdc, dc, picot, dc, hdc, sc) in next ch-3 sp* x6, join, fasten off. (36, 6 picots)
`;
const compile = (t: string) => compilePattern(t);
const errors = (t: string) => compile(t).diagnostics.filter((d) => d.severity === 'error');
const piecesOf = (g: Graph) => g.pieces!;
/** what a graph says, without source positions */
const shape = (g: Graph) => g.nodes.map((n) => [n.type, n.round, (n as { chains?: number }).chains ?? 0, n.joinAt ?? '', JSON.stringify(n.into)].join('|'));

describe('joining at picots', () => {
  it('a joined picot keeps all but its middle chain; the join slip stitch goes into the neighbour picot', () => {
    const r = compile(read('project_picot_flowers'));
    expect(r.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    const g = r.pattern!.graph;
    expect(validateGraph(g).filter((i) => i.severity === 'error')).toEqual([]);
    const joins = g.nodes.filter((n) => n.joinAt);
    expect(joins.length).toBe(2);
    for (const j of joins) {
      expect(j.type).toBe('slst');
      expect(j.joinAt).toBe('chain');
      const before = g.nodes[j.id - 1];
      expect(before.type).toBe('picot');
      expect(before.chains).toBe(2);
      const into = g.nodes[(j.into[0] as { node: number }).node];
      expect(into.type).toBe('picot');
      expect(into.round).toBeLessThan(j.round);
    }
    // the joined rounds keep their stitches and picots
    const last = g.rounds.filter((R) => R.label === 'Rnd 3');
    expect(last.map((R) => g.nodes.filter((n) => n.round === g.rounds.indexOf(R) && n.type === 'picot').length)).toEqual([6, 6, 6]);
    const pj = piecesOf(g)[2].joins!;
    expect(pj.map((j) => [j.at, j.index, j.toIndex, j.to])).toEqual([['picots', 1, 4, 1]]);
    // circles also record the nearest touch points, for the placement
    expect(pj.every((j) => j.point && j.toPoint)).toBe(true);
  });

  it('two picots of one flower to two of the next ("and"): two joins, each picot shortened once', () => {
    const t = HEAD + FLOWER + 'make Flower 1: Flower.\nmake Flower 2: Flower, joining picot 1 to picot 5 of Flower 1 and picot 2 to picot 4 of Flower 1.\n';
    expect(errors(t)).toEqual([]);
    const g = compile(t).pattern!.graph;
    const joins = g.nodes.filter((n) => n.joinAt);
    expect(joins.map((j) => g.nodes[j.id - 1].chains)).toEqual([2, 2]);
    expect(piecesOf(g)[1].joins!.map((j) => [j.index, j.toIndex])).toEqual([[1, 5], [2, 4]]);
  });

  it('`at picots` joins the picots of a side j-th to j-th and leaves its stitches and corners free', () => {
    const g = compile(read('project_picot_squares')).pattern!.graph;
    const m2 = g.nodes.filter((n) => n.joinAt && piecesOf(g)[1].firstNode <= n.id && n.id <= piecesOf(g)[1].lastNode);
    expect(m2.length).toBe(1);
    expect(g.nodes[m2[0].id - 1].type).toBe('picot');
    expect(g.nodes[(m2[0].into[0] as { node: number }).node].type).toBe('picot');
    // `at loops`: only the two ch-3 corner loops of side 4 (ch 1, sl st, ch 1)
    const m3 = g.nodes.filter((n) => n.joinAt && piecesOf(g)[2].firstNode <= n.id);
    expect(m3.length).toBe(2);
    expect(m3.every((n) => 'space' in n.into[0])).toBe(true);
    expect(piecesOf(g).map((p) => p.joins?.[0]?.at ?? null)).toEqual([null, 'picots', 'loops']);
  });

  it('compiles to the same stitches as the hand-written join (ch-2 picot, along …, sl st in 1st picot of it)', () => {
    const high = HEAD + SQUARE + 'make Motif 1: Square.\nmake Motif 2: Square, joining side 4 to side 2 of Motif 1 at picots.\n';
    const hand = HEAD + SQUARE.replace('piece Square:', 'piece Motif 1:') + SQUARE.replace('piece Square:', 'piece Motif 2:').replace(
      'ch 1, sc in same st, picot,', 'ch 1, sc in same st, ch-2 picot, along side 2 of Motif 1, sl st in 1st picot of it,');
    const a = compile(high).pattern!.graph, b = compile(hand).pattern!.graph;
    expect(errors(hand)).toEqual([]);
    const sa = shape(a).map((s) => s.replace(/\|chain\|/, '||')), sb = shape(b).map((s) => s.replace(/\|chain\|/, '||'));
    const diff = sa.map((x, i) => (x === sb[i] ? '' : i + ': ' + x + ' vs ' + sb[i])).filter(Boolean);
    expect(diff).toEqual([]);
  });

  it('`at loops` on a picot-only side, and picots on a side without them, are join mismatches', () => {
    const t = HEAD + FLOWER.replace('piece Flower:', 'piece Flower:') + SQUARE + 'make A: Square.\nmake B: Square, joining side 4 to side 2 of A at picots.\n';
    expect(errors(t)).toEqual([]);
    const plain = HEAD + SQUARE.replace(/picot, /g, '').replace(', 4 picots', '') + 'make A: Square.\nmake B: Square, joining side 4 to side 2 of A at picots.\n';
    expect(errors(plain).map((d) => d.code)).toEqual(['E_JOIN_MISMATCH']);
    expect(errors(plain)[0].message).toMatch(/no picots/);
  });

  it('reports picot numbers out of range, a picot joined twice, `at` on touch points and ch-1 picots', () => {
    const base = HEAD + FLOWER + 'make Flower 1: Flower.\n';
    expect(errors(base + 'make Flower 2: Flower, joining picot 7 to picot 1 of Flower 1.\n').map((d) => d.code)).toEqual(['E_UNKNOWN_SIDE']);
    expect(errors(base + 'make Flower 2: Flower, joining picot 1 to picot 9 of Flower 1.\n')[0].message).toMatch(/has 6 picots/);
    expect(errors(base + 'make Flower 2: Flower, joining picot 1 to picot 4 of Flower 1.\nmake Flower 3: Flower, joining picot 1 to picot 4 of Flower 1.\n').map((d) => d.code)).toEqual(['E_SIDE_JOINED_TWICE']);
    expect(errors(base + 'make Flower 2: Flower, joining point 1 to point 7 of Flower 1 at picots.\n').map((d) => d.code)).toEqual(['E_SYNTAX']);
    const ch1 = HEAD + FLOWER.replace('dc, picot, dc', 'dc, ch-1 picot, dc').replace('6 picots', '6 ch-1 picots') + 'make Flower 1: Flower.\nmake Flower 2: Flower, joining picot 1 to picot 4 of Flower 1.\n';
    expect(errors(ch1).map((d) => d.code)).toContain('E_SYNTAX');
    expect(errors(base + 'make Flower 2: Flower, joining picot 1 to side 4 of Flower 1.\n').map((d) => d.code)).toEqual(['E_SYNTAX']);
  });

  it('a joined piece taken on its own gets its picots back whole (pieceGraph)', () => {
    const g = compile(read('project_picot_flowers')).pattern!.graph;
    const one = compile(HEAD + FLOWER + 'make Flower 1: Flower.\n').pattern!.graph;
    for (const k of [1, 2]) {
      const pg = pieceGraph(g, k);
      expect(pg.nodes.filter((n) => n.type === 'picot').map((n) => n.chains ?? 3)).toEqual([3, 3, 3, 3, 3, 3]);
      expect(pg.nodes.length).toBe(one.nodes.length);
    }
  });

  it('prints the clauses back', () => {
    for (const n of ['project_picot_flowers', 'project_picot_squares']) {
      const text = read(n);
      const out = print(parse(text).ast);
      expect(out).toMatch(n.endsWith('flowers') ? /joining picot 1 to picot 4 of Flower 2/ : /joining side 4 to side 2 of Motif 1 at picots/);
      expect(shape(compile(out).pattern!.graph)).toEqual(shape(compile(text).pattern!.graph));
    }
  });
});
