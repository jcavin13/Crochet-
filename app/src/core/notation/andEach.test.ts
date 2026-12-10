// "sc in 2nd ch from hook and each ch across" (notation.md 3.3; app pass E3, issue A6): the commonest
// printed first row is the long form "sc in 2nd ch from hook, sc in each ch across", nothing else.
import { describe, expect, it } from 'vitest';
import { compilePattern } from './index';

/** The graph without source positions (the short and long forms sit at different columns). */
function shape(text: string) {
  const c = compilePattern(text);
  const errs = c.diagnostics.filter((d) => d.severity === 'error');
  expect(errs.map((d) => d.message)).toEqual([]);
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) if (!/^(span|src|source|loc|line|col|endLine|endCol)$/.test(k)) o[k] = strip(x);
      return o;
    }
    return v;
  };
  return strip(c.pattern!.graph);
}
const warns = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity !== 'error').map((d) => d.code);
const errors = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error');

const row = (first: string) => `Row 1: ch 11, ${first}. (10)\nRow 2: ch 1, turn, sc in each st across. (10)\n`;

describe('"… from hook and each ch across"', () => {
  it('compiles to the same graph as the long form', () => {
    const long = shape(row('sc in 2nd ch from hook, sc in each ch across'));
    for (const short of [
      'sc in 2nd ch from hook and each ch across',
      'sc in 2nd ch from hook and in each ch across',
      'sc in 2nd ch from hook and into each ch across',
      'sc in the 2nd ch from hook and in each ch across',
      'sc in 2nd ch from hook and each ch to end',
    ]) {
      const want = short.endsWith('to end') ? shape(row('sc in 2nd ch from hook, sc in each ch to end')) : long;
      expect(shape(row(short)), short).toEqual(want);
    }
    // (the comparison sees a real difference: one chain fewer worked)
    expect(shape('Row 1: ch 11, sc in 3rd ch from hook and each ch across. (9)\n')).not.toEqual(shape('Row 1: ch 11, sc in 2nd ch from hook, sc in each ch across. (10)\n'));
    // a taller stitch, and the same with a skipped-chain note
    expect(shape('Row 1: ch 12, dc in 3rd ch from hook and each ch across. (10)\n'))
      .toEqual(shape('Row 1: ch 12, dc in 3rd ch from hook, dc in each ch across. (10)\n'));
    expect(shape('Row 1: ch 13, dc in 4th ch from hook (skipped ch count as dc) and in each ch across. (11)\n'))
      .toEqual(shape('Row 1: ch 13, dc in 4th ch from hook (skipped ch count as dc), dc in each ch across. (11)\n'));
  });

  it('adds no warning the long form does not have', () => {
    expect(warns(row('sc in 2nd ch from hook and each ch across'))).toEqual(warns(row('sc in 2nd ch from hook, sc in each ch across')));
  });

  it('reads UK terms the same way', () => {
    expect(shape('terms: UK\nRow 1: ch 11, dc in 2nd ch from hook and each ch across. (10)\n'))
      .toEqual(shape('terms: UK\nRow 1: ch 11, dc in 2nd ch from hook, dc in each ch across. (10)\n'));
  });

  it('anything else after "and" is still an error, with the form to write', () => {
    for (const bad of [
      'sc in 2nd ch from hook and next ch',
      'sc in 2nd ch from hook and each st across',
      'sc in 2nd ch from hook and each ch',
      'sc in 2nd ch from hook and each of next 3 ch',
      '2 sc in 2nd ch from hook and each ch across',
      'sc in next ch and each ch across',
    ]) {
      const e = errors(row(bad));
      expect(e.length, bad).toBeGreaterThan(0);
      expect(e[0].code, bad).toBe('E_SYNTAX');
    }
    expect(errors(row('sc in 2nd ch from hook and next ch'))[0].message).toMatch(/each ch across/);
  });
});
