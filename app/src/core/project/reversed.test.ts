/**
 * Consumers of a round of reverse sc (`reversed`, notation.md 3.14): "a consumer that places a round
 * by its working direction treats `reversed` like `turned` for the direction of travel along the
 * round below". Each test fails if the consumer reads `turned` only.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compilePattern, parse } from '../notation';
import type { PieceDefAst } from '../notation/ast';
import { borderLists } from '../graph/targets';
import { roundFeatures } from '../flatness';
import { analyzeSymmetry, buildSequences } from '../symmetry';
import { astOrientation } from './compile';
import { roundDirection, sidesOf } from './sides';

const graphOf = (text: string) => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity === 'error'), text).toEqual([]);
  return r.pattern!.graph;
};
const defOf = (text: string): PieceDefAst => {
  const a = parse(text).ast;
  return { kind: 'piece', name: 'A', nameSpan: a.rounds[0].span, span: a.rounds[0].span, headers: a.headers, rounds: a.rounds };
};

// a 6-fold circle with a crab-stitch edge
const CIRCLE = `Rnd 1: mr, 6 sc in ring, join. (6)
Rnd 2: ch 1, 2 sc in each st around, join. (12)
Rnd 3: ch 1, rsc in each st around, join. (12)`;
const CIRCLE_PLAIN = CIRCLE.replace('rsc in each', 'sc in each');
const CRAB_SQUARE = readFileSync(resolve(__dirname, '../../../../spec/fixtures/extra/blanket2/crab_edged_square.cro'), 'utf8');
const ROWS = `Foundation: ch 7.
Row 1: sc in 2nd ch from hook, sc in each ch across. (6)
Rows 2-4: ch 1, sc in each st across. (6)
Row 5: ch 1, rsc in each st across. (6)`;

describe('a reversed round travels the other way (sides, orientation)', () => {
  it('roundDirection flips on a round of reverse sc, as on a turned one', () => {
    const g = graphOf(CIRCLE);
    expect(g.rounds[2].reversed).toBe(true);
    expect(roundDirection(graphOf(CIRCLE_PLAIN), 2)).toBe(1);
    expect(roundDirection(g, 2)).toBe(-1);
    // a row of rsc after rows goes the way a turned row would
    const r = graphOf(ROWS);
    expect(roundDirection(r, 5)).toBe(roundDirection(graphOf(ROWS.replace('rsc in each', 'sc in each')), 5));
  });

  it("the piece's sides are numbered clockwise along a crab edge", () => {
    expect(sidesOf(graphOf(CIRCLE_PLAIN), 0).orientation).toBe(1);
    expect(sidesOf(graphOf(CIRCLE), 0).orientation).toBe(-1);
  });

  it('astOrientation (a definition not compiled alone) agrees with the compiled sides', () => {
    for (const t of [CIRCLE, CIRCLE_PLAIN, ROWS, CRAB_SQUARE]) {
      expect(astOrientation(defOf(t)), t.slice(0, 40)).toBe(sidesOf(graphOf(t), 0).orientation);
    }
    expect(astOrientation(defOf(CIRCLE))).toBe(-1);
  });
});

describe('a reversed round in the symmetry sequences', () => {
  it("its own direction is flipped, so a crab edge keeps the motif's 6-fold symmetry", () => {
    const S = buildSequences(graphOf(CIRCLE));
    expect(S.rounds.map((r) => r.dir)).toEqual([1, 1, -1]);
    expect(analyzeSymmetry(graphOf(CIRCLE_PLAIN)).order).toBe(6);
    expect(analyzeSymmetry(graphOf(CIRCLE)).order).toBe(6);
  });
});

describe('a reversed round in the flatness round types', () => {
  it('reverse sc counts as a short stitch (sc) in the round-type features', () => {
    const g = graphOf(CRAB_SQUARE);
    const last = g.rounds.length - 1;
    expect(g.rounds[last].reversed).toBe(true);
    expect(roundFeatures(g, last).type).toBe('sc increase');
  });
});

describe('borderLists walks a crab border backwards', () => {
  it('the corners of the reversed border round come in the reverse of the round below', () => {
    const g = graphOf(CRAB_SQUARE);
    const L = borderLists(g);
    const last = g.rounds.length - 1;
    const below = L.get(last - 1)!, crab = L.get(last)!;
    expect(crab.filter((e) => e.corner)).toHaveLength(4);
    // its first target is the last stitch of the round below (notation.md 3.14)
    const R = g.rounds[last - 1];
    const firstInto = g.nodes[g.rounds[last].first + 1]; // after the ch 1
    expect(crab[0].kind === 'stitch' && crab[0].node).toBe(R.last - 1);
    expect(firstInto.into).toContainEqual({ node: R.last - 1 });
    expect(below.length).toBeGreaterThan(0);
  });
});
