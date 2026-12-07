/**
 * Issue M13: a change of yarn at the start of a step is a counter step of its own ("Change to B
 * (Sage)"), confirmed with a tap. Saved progress is v2; v1 records (saved before colour steps) load
 * unchanged: their node pointer keeps its stitch, and a pointer at a colour change lands on the
 * colour step.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation/index';
import { buildSteps, colorStepAt, jumpToNode, jumpToRound, migrateProgress, newProgress, next, prev, reconcile, stepAt, stepIdOf, undo } from './index';

const text = `title: t\ncolors: A Oatmeal #e9dfcc; B Sage #a3b18a\n\nRnd 1 (A): mr, ch 1, 8 sc in ring, join. (8)\nRnd 2: ch 1, sc in next 4 sts, change to B, 2 sc in each of next 4 sts, join. (12)\nRnd 3 (A): ch 1, sc in each st around, join. (12)\n`;
const pattern = compilePattern(text).pattern!;
const graph = pattern.graph;
const list = buildSteps(pattern, { granularity: 'group' });
const bStep = list.steps.find((s) => s.colorChange?.key === 'B')!;
const at = bStep.first;

/** A record as the counter saved it before colour steps (v1). */
function v1At(nodeIndex: number, history: number[] = []): unknown {
  const p = jumpToNode(newProgress('x', pattern, 0), graph, nodeIndex, 0);
  return { ...p, v: 1, nodeIndex, history };
}

describe('colour steps (M13)', () => {
  it('new progress is v2; walking the piece stops once at each change of yarn', () => {
    let p = newProgress('x', pattern, 0);
    expect(p.v).toBe(2);
    const seen: string[] = [];
    let taps = 0;
    while (p.nodeIndex < graph.nodes.length && taps < 500) {
      const c = colorStepAt(p, list);
      if (c) seen.push(`${c.key}@${p.nodeIndex}`);
      p = next(p, list, graph, ++taps);
    }
    // the first colour (node 0) is no change; B in Rnd 2 and A again at Rnd 3
    const rnd3 = graph.rounds[2].first;
    expect(seen).toEqual([`B@${at}`, `A@${rnd3}`]);
    // every step once plus the two colour steps
    expect(taps).toBe(list.steps.length + 2);
  });
  it('the colour step comes before the stitch, and back / undo return to it', () => {
    let p = newProgress('x', pattern, 0);
    while (p.nodeIndex < at) p = next(p, list, graph, 1);
    expect(p.nodeIndex).toBe(at);
    expect(colorStepAt(p, list)?.text).toBe('change to B (Sage)');
    const confirmed = next(p, list, graph, 2);
    expect(confirmed.nodeIndex).toBe(at);
    expect(colorStepAt(confirmed, list)).toBeUndefined();
    expect(stepIdOf(confirmed)).toBe(at + 0.5);
    const after = next(confirmed, list, graph, 3);
    expect(after.nodeIndex).toBe(bStep.last + 1);
    // undo: back to the stitch with the colour done, then to the colour step
    const u1 = undo(after, graph, 4);
    expect([u1.nodeIndex, colorStepAt(u1, list)]).toEqual([at, undefined]);
    const u2 = undo(u1, graph, 5);
    expect([u2.nodeIndex, colorStepAt(u2, list)?.key]).toEqual([at, 'B']);
    // back: from the next step to the B step (colour in hand), then to the colour step, then the step before
    const b1 = prev(after, list, graph, 6);
    expect([b1.nodeIndex, colorStepAt(b1, list)]).toEqual([at, undefined]);
    const b2 = prev(b1, list, graph, 7);
    expect([b2.nodeIndex, colorStepAt(b2, list)?.key]).toEqual([at, 'B']);
    const b3 = prev(b2, list, graph, 8);
    expect(b3.nodeIndex).toBe(list.steps[stepAt(list, at) - 1].first);
    // a jump to a round that opens with a change shows its colour step
    expect(colorStepAt(jumpToRound(after, graph, 2, 9), list)?.key).toBe('A');
  });
  it('v1 saves load: before, on and after a colour change', () => {
    const before = migrateProgress(v1At(at - 1, [0, 3]))!;
    expect(before.v).toBe(2);
    expect([before.nodeIndex, colorStepAt(before, list)]).toEqual([at - 1, undefined]);
    expect(before.history).toEqual([0, 3]);
    // working on from before: the colour step comes next, then the B stitch
    const reached = next(before, list, graph, 1);
    expect([reached.nodeIndex, colorStepAt(reached, list)?.key]).toEqual([at, 'B']);
    const on = migrateProgress(v1At(at))!;
    expect([on.nodeIndex, colorStepAt(on, list)?.key]).toEqual([at, 'B']);
    const afterIx = bStep.last + 1;
    const after = migrateProgress(v1At(afterIx, [at]))!;
    expect([after.nodeIndex, colorStepAt(after, list)]).toEqual([afterIx, undefined]);
    // its v1 history (a node pointer) undoes to the colour step there
    expect(colorStepAt(undo(after, graph, 2), list)?.key).toBe('B');
    // the same stitch as v1 would show: the pointer never moves in migration
    for (let i = 0; i <= graph.nodes.length; i++) expect(migrateProgress(v1At(i))!.nodeIndex).toBe(i);
    // a v1 save still reconciles after an edit
    const edited = compilePattern(text.replace('Rnd 3 (A): ch 1, sc in each st around, join. (12)', 'Rnd 3 (A): ch 1, 2 sc in each st around, join. (24)')).pattern!;
    const r = reconcile(migrateProgress(v1At(afterIx))!, edited, 3);
    expect(r.progress.v).toBe(2);
    expect(r.progress.nodeIndex).toBe(afterIx);
  });
  it('v2 records pass through; unreadable records are refused', () => {
    const p = newProgress('x', pattern, 0);
    expect(migrateProgress(p)).toBe(p);
    expect(migrateProgress(null)).toBeNull();
    expect(migrateProgress({ v: 7, nodeIndex: 1, history: [] })).toBeNull();
    expect(migrateProgress({ v: 1, history: [] })).toBeNull();
  });
});
