// A declared symmetry (`symmetry: C8 (rotation only, by design)` / `symmetry: D8`): the parser keeps
// it, the check compares it with what the stitches have and reports a declared rotation-only group
// as intended, not as a defect. Without a declaration the report is exactly as before.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { analyzeSymmetry, declaredSymmetry, intendedOf } from '.';

const BODY = 'Rnd 1: mr, ch 1, 8 sc in ring, join. (8)\nRnd 2: ch 1, 2 sc in same st, 2 sc in each st around, join. (16)\nRnd 3: ch 1, sc in same st, 2 sc in next st, *sc in next st, 2 sc in next st* x7, join. (24)\n';
const pat = (header: string) => compilePattern(`title: t\nnotation: 2\n${header}${BODY}`);

describe('declared symmetry', () => {
  it('the header is read without a diagnostic and kept in meta.extra', () => {
    const c = pat('symmetry: C8 (rotation only, by design)\n');
    expect(c.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    expect(c.pattern!.meta.extra?.symmetry).toBe('C8 (rotation only, by design)');
    expect(declaredSymmetry(c.pattern!.meta)).toBe('C8');
    expect(declaredSymmetry(pat('symmetry: D12\n').pattern!.meta)).toBe('D12');
  });
  it('a value that is not a group is an unknown header', () => {
    const c = pat('symmetry: pretty\n');
    expect(c.diagnostics.map((d) => d.code)).toContain('W_UNKNOWN_HEADER');
    expect(declaredSymmetry(c.pattern!.meta)).toBeUndefined();
  });
  it('a declared C<n> is reported as intended; without a declaration nothing changes', () => {
    const g = pat('').pattern!.graph;
    const plain = analyzeSymmetry(g);
    expect(plain.intended).toBeUndefined();
    const withC = analyzeSymmetry(g, { intended: 'C8' });
    expect(withC.intended?.group).toBe('C8');
    expect(withC.order).toBe(plain.order);
    expect(withC.group).toBe(plain.group);
    // the summary says it is the design's intent
    expect(withC.summary.length).toBe(plain.summary.length + 1);
    expect(withC.summary[1]).toBe(withC.intended!.message);
  });
  it('compares declared and found groups', () => {
    expect(intendedOf('C8', 8, false)?.status).toBe('as declared');
    expect(intendedOf('D8', 8, true)?.status).toBe('as declared');
    expect(intendedOf('D8', 8, false)?.status).toBe('mirror in the design');
    expect(intendedOf('C8', 8, true)?.status).toBe('mirror too');
    expect(intendedOf('C8', 4, false)?.status).toBe('lower order');
    expect(intendedOf('X8', 8, false)).toBeUndefined();
  });
});
