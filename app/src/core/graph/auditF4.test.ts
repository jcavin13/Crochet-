// Short rows and piece colours (audit 2026-12-22 F4, breaks G3 and G4: no test noticed them).
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { colorOf, colorRuns } from './queries';

const HEAD = 'title: t\nterms: US\nparams: worsted-4_5.0mm\n';
const compiled = (text: string) => {
  const r = compilePattern(HEAD + text);
  expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  return r.pattern!.graph;
};

describe('short rows', () => {
  const START = 'Row 1: ch 11, sc in 2nd ch from hook, sc in next 9 ch. (10)\nRow 2: ch 1, turn, sc in next 5 sts, leave rem sts unworked. (5)\n';
  const intoRows = (g: ReturnType<typeof compiled>, r: number) =>
    [...new Set(g.nodes.slice(g.rounds[r].first, g.rounds[r].last + 1).filter((n) => n.type === 'sc').flatMap((n) => n.into.map((a) => ('node' in a ? g.nodes[a.node].round : -1))))];

  it('after a row that was not turned, the next row has only that row\'s stitches', () => {
    // Row 3 starts where Row 2 started, so Row 4 comes back to the edge of the work, not to the
    // five stitches Row 2 left
    const g = compiled(`${START}Row 3: do not turn, ch 1, sc in each st across. (5)\nRow 4: ch 1, turn, sc in each st across.\n`);
    expect(g.rounds.map((r) => r.stitchCount)).toEqual([10, 5, 5, 5]);
    expect(intoRows(g, 3)).toEqual([2]);
  });

  it('when every row is turned, the row that arrives where the short row stopped goes on into the stitches it left', () => {
    const g = compiled(`${START}Row 3: ch 1, turn, sc in each st across. (5)\nRow 4: ch 1, turn, sc in each st across.\n`);
    expect(g.rounds.map((r) => r.stitchCount)).toEqual([10, 5, 5, 10]);
    expect(intoRows(g, 3)).toEqual([2, 0]);
  });
});

describe('colours of a pattern in pieces', () => {
  it('a piece that names no colour is in the default yarn, not in the colour the piece before ended with', () => {
    const g = compiled('colors: A Red #f00; B Blue #00f\npiece P:\nRnd 1 (A): mr, 6 sc in ring, join. (6)\n\npiece Q:\nRnd 1: mr, 6 sc in ring, join. (6)\n\nmake P 1: P.\nmake Q 1: Q.\n');
    const [p, q] = g.pieces!;
    expect(colorRuns(g).map((r) => r.color)).toEqual(['A', undefined]);
    expect(colorOf(g, p.lastNode)).toBe('A');
    expect(colorOf(g, q.firstNode)).toBeUndefined();
    expect(colorOf(g, q.lastNode)).toBeUndefined();
  });
});
