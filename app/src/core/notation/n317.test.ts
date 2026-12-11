/**
 * Notation additions of 2026-12-11 (notation.md 3.17), each one of the "not yet expressible" items
 * of 3.16:
 *  - the Clones knot: `ch 4, clones knot (10 wraps)` — a `ch` tagged clones, caught down by a sl st;
 *  - a join made by working over another piece's chain: `5 sc working over next ch-7 sp of Rnd 2 of
 *    Wheel 1` — the space anchors are marked `around: true`;
 *  - a round worked over a cord or a ring: `Rnd 5 (over cord): …`, `working over ring, … drop ring` —
 *    the stitches are marked `over: 'cord' | 'ring'`, no new nodes.
 * Every new form was an error before (seed contract, decision 65): the last block checks that the
 * same texts without the addition, or with the wording they replaced, compile as they always did.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import Ajv2020 from 'ajv/dist/2020';
import { compile, describeNode, stripSrc, validateGraph } from '../graph/index';
import type { Node, Pattern } from '../graph/types';
import { compilePattern, parse, print } from './index';

const schema = JSON.parse(readFileSync(resolve(__dirname, '../../../../spec/pattern.schema.json'), 'utf8'));
const validateSchema = new Ajv2020({ allErrors: true, strict: false }).compile(schema);

const ok = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity !== 'info'), text).toEqual([]);
  expect(validateGraph(r.pattern!.graph), text).toEqual([]);
  expect(validateSchema(stripSrc(r.pattern!)), JSON.stringify(validateSchema.errors)).toBe(true);
  return r.pattern!;
};
const errs = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error');
const nodesOf = (p: Pattern, label: string, piece?: string) => {
  const g = p.graph;
  const P = piece ? g.pieces!.find((x) => x.name === piece)! : undefined;
  const R = g.rounds.find((r, i) => r.label === label && (!P || (i >= P.firstRound && i <= P.lastRound)))!;
  return g.nodes.slice(R.first, R.last + 1);
};
/** parse → print (US and UK) → parse compiles to the same graph */
const roundTrips = (text: string) => {
  const p = compilePattern(text).pattern!;
  for (const terms of ['US', 'UK'] as const) {
    const printed = print(parse(text).ast, { terms });
    const again = compile(parse(printed).ast);
    expect(again.diagnostics.filter((d) => d.severity === 'error'), printed).toEqual([]);
    expect(stripSrc(again.pattern!).graph, printed).toEqual(stripSrc(p).graph);
  }
};
const graphOf = (text: string) => JSON.stringify(stripSrc(compilePattern(text).pattern!).graph);

const RING = 'Rnd 1: ch 8, join to form ring.\nRnd 2: ch 1, 16 sc in ring, join. (16)\n';

describe('the Clones knot (3.17)', () => {
  const NET = `${RING}Rnd 3: *ch 5, clones knot (10 wraps), ch 2, sk next st, sc in next st* x8, join.\n`;

  it('is a ch tagged clones with its wraps, caught down by a sl st in the chain before it', () => {
    const p = ok(NET);
    const r3 = nodesOf(p, 'Rnd 3');
    const knots = r3.filter((n) => n.tag === 'clones');
    expect(knots).toHaveLength(8);
    for (const k of knots) {
      expect(k).toMatchObject({ type: 'ch', into: [], tag: 'clones', wraps: 10 });
      const before = p.graph.nodes[k.id - 1], after = p.graph.nodes[k.id + 1];
      expect(before.type).toBe('ch');
      expect(after).toMatchObject({ type: 'slst', into: [{ node: before.id }] });
      expect(describeNode(p.graph, k.id)).toBe('clones knot (10 wraps)');
      expect(describeNode(p.graph, after.id)).toBe('sl st in ch (closing the Clones knot)');
    }
    // the knot neither counts nor belongs to a chain space; the ch 2 after it is a space of its own
    expect(p.graph.spaces.some((s) => s.chains.some((c) => knots.some((k) => k.id === c)))).toBe(false);
  });

  it('wraps are optional; UK terms use the same name; it ends a row too', () => {
    const p = ok(`${RING}Rnd 3: *ch 5, clones knot, ch 2, sk next st, sc in next st* x8, join.\n`);
    expect(nodesOf(p, 'Rnd 3').filter((n) => n.tag === 'clones').every((n) => n.wraps === undefined)).toBe(true);
    const uk = ok('terms: UK\nRnd 1: mr, 6 dc in ring. (6)\nRnd 2: *ch 4, clones knot (10 wraps), ch 1, dc in next st* x6, ss in first ch.\n');
    expect(uk.graph.nodes.filter((n) => n.tag === 'clones')).toHaveLength(6);
    // `(12 wraps)` at the very end of a round belongs to the knot, not a count annotation
    const row = ok('Row 1: ch 4, clones knot (12 wraps).\n');
    expect(row.graph.nodes.map((n) => [n.type, n.tag, n.wraps])).toEqual([
      ['ch', undefined, undefined], ['ch', undefined, undefined], ['ch', undefined, undefined], ['ch', undefined, undefined],
      ['ch', 'clones', 12], ['slst', undefined, undefined],
    ]);
  });

  it('round-trips through the printer in US and UK terms', () => {
    roundTrips(NET);
    roundTrips(`${RING}Rnd 3: *ch 5, clones knot, ch 5, sk next st, sc in next st* x8, join.\n`);
    expect(print(parse(NET).ast)).toContain('ch 5, clones knot (10 wraps), ch 2');
  });

  it('malformed forms are clear errors', () => {
    const R1 = 'Rnd 1: mr, 6 sc in ring. (6)\n';
    expect(errs(`${R1}Rnd 2: clones knot, sc in each st around.`)[0].message).toMatch(/wrapped over the chain just made — write "ch N" right before it/);
    expect(errs(`${R1}Rnd 2: ch 3, sc in next st, clones knot.`)[0].message).toMatch(/write "ch N" right before it/);
    expect(errs(`${R1}Rnd 2: ch 3, clones knot, clones knot.`)[0].message).toMatch(/write "ch N" right before it/);
    expect(errs(`${R1}Rnd 2: ch 3, clones knot in next st.`)[0].message).toMatch(/not worked into anything; remove the place/);
    expect(errs(`${R1}Rnd 2: ch 3, 2 clones knots.`)[0].message).toMatch(/one Clones knot at a time/);
    expect(errs(`${R1}Rnd 2: ch 3, clones knot x2.`)[0].message).toMatch(/one Clones knot at a time/);
    expect(errs(`${R1}Rnd 2: ch 3, clones knot (0 wraps).`)[0].message).toMatch(/wraps of at least 1/);
  });

  it('the validator checks the tag (G_TAG)', () => {
    const p = ok(NET);
    const k = p.graph.nodes.find((n) => n.tag === 'clones')!;
    const broken = (f: (nodes: Node[]) => void) => {
      const g = structuredClone(p.graph);
      f(g.nodes);
      return validateGraph(g).filter((i) => i.code === 'G_TAG').map((i) => i.message);
    };
    expect(broken((ns) => { ns[k.id].type = 'sc'; ns[k.id].into = [{ node: 0 }]; })[0]).toMatch(/only allowed on a plain ch/);
    expect(broken((ns) => { ns[k.id + 1].into = [{ node: 0 }]; })[0]).toMatch(/caught down by the next node/);
    expect(broken((ns) => { ns[k.id].wraps = 0; })[0]).toMatch(/wraps is only for a roll stitch or a Clones knot/);
    expect(broken((ns) => { ns[k.id - 1].wraps = 3; })[0]).toMatch(/wraps is only for a roll stitch or a Clones knot/);
  });
});

describe('a join made by working over another piece\'s chain (3.17)', () => {
  const WHEEL = 'piece Wheel:\nRnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: *sc in next st, ch 7* x6, join. (6 sc, 6 ch-7 sps)\nRnd 3: sl st in next ch-7 sp, fasten off.\n';
  const proj = (bar: string) => `notation: 2\n${WHEEL}piece Bar:\nRnd 1: ${bar}\nmake Wheel 1: Wheel.\nmake Bar 1: Bar.\n`;
  const LOOPS = 'Rnd 1: mr, *sc in ring, ch 7* x6, join.\n';
  const ok1 = (text: string) => {
    const r = compilePattern(text);
    expect(r.diagnostics.filter((d) => d.severity === 'error'), text).toEqual([]);
    expect(validateGraph(r.pattern!.graph).filter((i) => i.severity === 'error'), text).toEqual([]);
    expect(validateSchema(stripSrc(r.pattern!)), JSON.stringify(validateSchema.errors)).toBe(true);
    return r.pattern!;
  };

  it('`working over next ch-7 sp of Rnd 2 of Wheel 1` marks the space anchors around: true', () => {
    const text = proj('ch 3, 5 sc working over next ch-7 sp of Rnd 2 of Wheel 1, ch 3.');
    const p = ok1(text);
    const bar = nodesOf(p, 'Rnd 1', 'Bar 1').filter((n) => n.type === 'sc');
    expect(bar).toHaveLength(5);
    const sp = bar[0].into[0] as { space: number; around?: true };
    expect(bar.every((n) => JSON.stringify(n.into) === JSON.stringify([{ space: sp.space, around: true }]))).toBe(true);
    // the space is Wheel 1's first ch-7 sp of Rnd 2
    expect(p.graph.spaces[sp.space].chains).toHaveLength(7);
    // the same text with "in" (or "around", "over", which compiled before) is the same graph without the mark
    for (const prep of ['in', 'around', 'over']) {
      const plain = JSON.parse(graphOf(proj(`ch 3, 5 sc ${prep} next ch-7 sp of Rnd 2 of Wheel 1, ch 3.`)));
      const marked = JSON.parse(JSON.stringify(stripSrc(p).graph).replace(/,"around":true/g, ''));
      expect(plain).toEqual(marked);
    }
    roundTrips(text);
  });

  it('works with any space place, in groups and repeats; `same sp` after it is not marked', () => {
    const p = ok1(`${LOOPS}Rnd 2: *3 sc working over next ch-7 sp, 3 dc in same sp* x6, join.\n`);
    const r2 = nodesOf(p, 'Rnd 2');
    expect(r2.filter((n) => n.type === 'sc').every((n) => (n.into[0] as { around?: true }).around === true)).toBe(true);
    expect(r2.filter((n) => n.type === 'dc').every((n) => !('around' in n.into[0]))).toBe(true);
    expect(describeNode(p.graph, r2[0].id)).toBe('sc working over ch-7 sp');
    const g = ok1(`${LOOPS}Rnd 2: *(sc, ch 2, sc) working over next ch-7 sp* x6, join.\n`);
    expect(nodesOf(g, 'Rnd 2').filter((n) => n.type === 'sc').every((n) => (n.into[0] as { around?: true }).around)).toBe(true);
    const e = ok1(`${LOOPS}Rnd 2: 5 sc working over each ch-7 sp around, join.\n`);
    expect(nodesOf(e, 'Rnd 2').filter((n) => n.type === 'sc')).toHaveLength(30);
    for (const t of [
      `${LOOPS}Rnd 2: *3 sc working over next ch-7 sp, 3 dc in same sp* x6, join.\n`,
      `${LOOPS}Rnd 2: *(sc, ch 2, sc) working over next ch-7 sp* x6, join.\n`,
      `${LOOPS}Rnd 2: 5 sc working over each ch-7 sp around, join.\n`,
    ]) roundTrips(t);
  });

  it('malformed forms are clear errors', () => {
    const msg = /"working over" names the chain a stitch encloses — a chain space or loop/;
    expect(errs(`${LOOPS}Rnd 2: sc working over next st, join.`)[0].message).toMatch(msg);
    expect(errs(`${LOOPS}Rnd 2: sc working over ring, join.`)[0].message).toMatch(msg);
    expect(errs(`${LOOPS}Rnd 2: sc working over 3rd ch of next ch-7 sp, join.`)[0].message).toMatch(msg);
    expect(errs(`${LOOPS}Rnd 2: sc working over blo of next ch-7 sp, join.`)[0].message).toMatch(msg);
    // a stitch name with no place: still an error, as before
    expect(errs(`${LOOPS}Rnd 2: sc working over cord, join.`)[0].message).toMatch(/expected "," before the next item but found "working"/);
  });

  it('the validator accepts around only as true on a space anchor (G_TAG)', () => {
    const p = ok1(`${LOOPS}Rnd 2: *5 sc working over next ch-7 sp* x6, join.\n`);
    const g = structuredClone(p.graph);
    const sc = nodesOf(p, 'Rnd 2')[0].id;
    (g.nodes[sc].into as unknown[]) = [{ node: 0, around: true }];
    expect(validateGraph(g).filter((i) => i.code === 'G_TAG')[0].message).toMatch(/only true, and only on a space anchor/);
  });
});
