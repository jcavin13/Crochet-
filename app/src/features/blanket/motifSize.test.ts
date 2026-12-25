// Choosing a size for a blanket of squares, setting the numbers by hand, and one count of stitches.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEC, betterRounds, type BlanketSpec } from '@/core/blanket';
import { compilePattern } from '@/core/notation';
import { nodeCounts } from '@/core/graph/targets';
import { missWords } from '@/features/shared/sizeWords';
import { askSize, changeMotifs, motifSizeView, motifsMake, sizeSentence } from './motifSize';
import { historyOf, migrateState, record, undo } from './state';
import { designWithProject, stitchCounts } from './withProject';
import { DEMO_BY_ID } from './demos';

const rows = DEFAULT_SPEC; // as the page first opens: in rows, a Throw
const opened = changeMotifs(rows, { construction: 'motif' });

describe('the size of a blanket of squares', () => {
  it('"From squares" opens with a size that is true: a Throw of 10 x 12 squares', () => {
    const v = motifSizeView(opened);
    expect([opened.motif.cols, opened.motif.rows, v.preset]).toEqual([10, 12, 'throw']);
    expect(sizeSentence(v, 'cm')).toBe('10 × 12 squares of 12.5 cm make 128 × 153 cm, the nearest to 127 × 152 cm.');
  });
  it('a typed size, in cm and inches', () => {
    const s = askSize(opened, { widthCm: 120, heightCm: 150 });
    expect(sizeSentence(motifSizeView(s), 'cm')).toBe('9 × 12 squares of 12.5 cm make 115 × 153 cm, the nearest to 120 × 150 cm.');
    expect(sizeSentence(motifSizeView(s), 'in')).toBe('9 × 12 squares of 4.9 in make 45 × 60 in, the nearest to 47 × 59 in.');
    expect(motifSizeView(s).preset).toBeUndefined();
  });
  it('by hand: the size follows the numbers, and a size button is chosen only when it fits', () => {
    const s = changeMotifs(opened, { motif: { ...opened.motif, cols: 5 } });
    const v = motifSizeView(s);
    expect(v.wish).toBeUndefined();
    expect(v.preset).toBeUndefined();
    expect(s.size).toEqual({ widthCm: 63.7, heightCm: 153.3 });
    expect(sizeSentence(v, 'cm')).toBe('5 × 12 squares of 12.5 cm make 64 × 153 cm.');
    // back at 10 x 12 by hand: a Throw again
    expect(motifSizeView(changeMotifs(s, { motif: { ...s.motif, cols: 10 } })).preset).toBe('throw');
  });
  it('a size asked for is kept when the squares change; numbers set by hand are kept too', () => {
    const asked = changeMotifs(opened, { motif: { ...opened.motif, rounds: 8 } });
    expect(asked.size).toEqual(opened.size);
    expect([asked.motif.cols, asked.motif.rows]).toEqual([6, 8]);
    const byHand = changeMotifs(opened, { motif: { ...opened.motif, cols: 5, rows: 7 } });
    const bigger = changeMotifs(byHand, { motif: { ...byHand.motif, rounds: 8 } });
    expect([bigger.motif.cols, bigger.motif.rows]).toEqual([5, 7]);
    expect(bigger.size.widthCm).toBeGreaterThan(byHand.size.widthCm);
    // what does not change a size leaves the size alone
    expect(changeMotifs(asked, { motif: { ...asked.motif, layout: 'diagonal' } }).size).toEqual(asked.size);
    expect(changeMotifs(asked, { spm: 30 }).size).toBe(asked.size);
  });
  it('squares too large: said with how much, and the change that helps', () => {
    const s = askSize(opened, { preset: 'lovey', widthCm: 30, heightCm: 30 });
    const v = motifSizeView(s);
    expect(v.preset).toBe('lovey');
    expect(missWords(v.now, v.wish!, 'cm', 0.05)).toBe('5 cm narrower and 5 cm shorter');
    expect(motifsMake(betterRounds(s)!, 'cm')).toBe('2 × 2 squares of 14.9 cm make 30 × 30 cm');
  });
  it('undo goes back over a size, a slider and a change of rounds', () => {
    const a = askSize(opened, { widthCm: 90, heightCm: 90 }), b = changeMotifs(a, { motif: { ...a.motif, rows: 3 } }), c = changeMotifs(b, { motif: { ...b.motif, rounds: 6 } });
    let h = record(record(record(historyOf(opened), a), b), c);
    const back: BlanketSpec[] = [];
    for (let i = 0; i < 3; i++) { h = undo(h); back.push(h.present); }
    expect(back).toEqual([b, a, opened]);
  });
  it('an example or an older saved design is left as it is, and told truly', () => {
    const d = DEMO_BY_ID.motifs!.spec, v = motifSizeView(migrateState({ v: 1, spec: d }).spec);
    expect([v.now.cols, v.now.rows, v.now.widthCm, v.now.heightCm, v.wish, v.preset]).toEqual([8, 10, 102.1, 127.7, undefined, undefined]);
    expect(migrateState({ v: 1, spec: d }).spec).toEqual({ ...d, title: undefined, terms: 'US', gauge: undefined });
  });
  it('half a gauge typed so far is kept', () => {
    expect(migrateState({ v: 1, spec: { ...DEFAULT_SPEC, gauge: { sts: 14, rows: 0 } } }).spec.gauge).toEqual({ sts: 14, rows: 0 });
  });
});

describe('one count of stitches', () => {
  it('8 x 10 granny squares: 80 x 180 stitches and 142 joins of 21, as in the stitch graph', () => {
    const d = designWithProject({ ...DEFAULT_SPEC, construction: 'motif' });
    const c = stitchCounts(d);
    // rounds of 12, 24, 36, 48, 60 = 180 a square; 7 x 10 + 9 x 8 = 142 seams of 21 sc
    expect(c.stitches).toBe(80 * 180 + 142 * 21);
    expect(c.joins).toBe(142 * 21);
    const g = compilePattern(d.project!.text).pattern!.graph;
    expect(g.nodes.length).toBe(c.nodes);
    expect(g.nodes.filter((n) => nodeCounts(n)).length).toBe(c.stitches);
  });
});
