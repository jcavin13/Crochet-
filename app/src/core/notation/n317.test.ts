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
