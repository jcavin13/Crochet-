/**
 * The crosswise two-row fan, generator 2 (round 5b). Generator 1 wrote the fan's second row and then
 * slipped back over it (`sl st in next 8 sts`) to reach the band: eight slip stitches, half a dc wide
 * each, along an arc about 13 dc wide, and four rows a repeat for a scallop wider than four rows — it
 * did not block flat (ten repeats: 24.3 % stretch; four: 9.7 %, three times generator 2's; measured with
 * no pins inside the fabric, decision 109; 21.5 % and 14.6 % before). Generator 2 works the fan at
 * the far end of an outward row, into a loop made two rows below, and the second row at the start of
 * the next inward row: no travel, the band carries the next loop. Generator 1's text stays as it was.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { paramSetById, paramsFile, paramsFor, simConfig } from '../params';
import { stripSrc } from '../graph';
import { buildNetwork, blockFlat } from '../sim';
import { EDGING_PRESETS, generateEdging, type EdgingSpec } from './index';

const THREAD = paramSetById('thread-10_1.5mm')!;
const WORSTED = paramSetById('worsted-4_5.0mm')!;
const DEFAULT = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
const opts = { yarnPerRepeat: false };
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const base = EDGING_PRESETS.find((p) => p.id === 'crosswise-fan')!.spec;
const fan2 = (repeats: number, gen?: number, cw: Partial<NonNullable<EdgingSpec['crosswise']>> = {}): EdgingSpec => ({
  ...base, ...(gen ? { gen } : {}), length: { mode: 'repeats', repeats }, crosswise: { ...base.crosswise!, shape: 'fan2', ...cw },
});

describe('the two-row fan, generator 1: unchanged', () => {
  // recorded from the tree before the change
  const BEFORE: [string, 'solid' | 'mesh', number, string][] = [
    ['thread-10_1.5mm', 'solid', 4, 'c70001a3'], ['thread-10_1.5mm', 'solid', 10, '100553fe'], ['thread-10_1.5mm', 'mesh', 4, 'b26aa0f3'], ['thread-10_1.5mm', 'mesh', 10, '3f5a27aa'],
    ['worsted-4_5.0mm', 'solid', 4, 'b5eda598'], ['worsted-4_5.0mm', 'solid', 10, '68d9e4fb'], ['worsted-4_5.0mm', 'mesh', 4, 'a8d4a656'], ['worsted-4_5.0mm', 'mesh', 10, '25f11819'],
  ];
  it('writes the same text (slip stitches back over the fan, as before)', () => {
    for (const [pid, band, n, h] of BEFORE) expect(hash(generateEdging(fan2(n, undefined, { band }), paramSetById(pid)!, opts).text), `${pid} ${band} ${n}`).toBe(h);
    expect(generateEdging(fan2(4), THREAD, opts).text).toMatch(/Row 5: sl st in next 8 sts, /);
  });
});

describe('the two-row fan, generator 2', () => {
  it('four rows a repeat: band and loop out, band back past the loop, band out and the fan in the loop two rows down, (dc, ch 1) round the fan and band back', () => {
    const r = generateEdging(fan2(3, 2), THREAD, opts);
    const rows = r.text.split('\n').filter((l) => /^Row \d+:/.test(l));
    expect(rows.slice(1, 9)).toEqual([
      'Row 2: ch 3 (counts as dc), dc in next 4 sts, ch 5. (5, 1 ch-5 sp)',
      'Row 3: ch 1, sk next ch-5 sp, dc in next 5 sts. (5)',
      'Row 4: ch 3 (counts as dc), dc in next 4 sts, 7 dc in next ch-5 sp of Row 2. (12)',
      'Row 5: ch 1, (dc, ch 1) in each of next 7 sts, dc in next 5 sts. (12, 7 ch-1 sps)',
      'Row 6: ch 3 (counts as dc), dc in next 4 sts, ch 5, leave rem sts unworked. (5, 1 ch-5 sp)',
      'Row 7: ch 1, sk next ch-5 sp, dc in next 5 sts. (5)',
      'Row 8: ch 3 (counts as dc), dc in next 4 sts, 7 dc in next ch-5 sp of Row 6, leave rem sts unworked. (12)',
      'Row 9: ch 1, (dc, ch 1) in each of next 7 sts, dc in next 5 sts. (12, 7 ch-1 sps)',
    ]);
    expect(r.text).not.toMatch(/sl st/);
    expect(rows[rows.length - 1]).toBe('Row 14: ch 1, 2 sc in each row end across. (26)');
    // the same length and repeat as generator 1; less yarn (no slip stitches back over the fan)
    const g1 = generateEdging(fan2(3), THREAD, opts);
    const { yarnM, yarnG, ...rest } = r.stats;
    const { yarnM: m1, yarnG: _g1, ...rest1 } = g1.stats;
    expect(rest).toEqual(rest1);
    expect(yarnM).toBeLessThan(m1);
    expect(yarnG).toBeGreaterThan(0);
    expect(r.rows.filter((x) => x.role === 'edge').map((x) => x.label)).toEqual(['Row 5', 'Row 9', 'Row 13']);
  });

  it('compiles clean for every band, with picots, in US and UK, thread and worsted; counts match; round-trips', () => {
    for (const band of ['solid', 'mesh', 'vstitch'] as const) for (const picots of [false, true]) for (const P of [THREAD, WORSTED]) {
      const s = fan2(4, 2, { band, picots });
      const r = generateEdging(s, P);
      const at = `${band} ${picots} ${P.id}`;
      expect(r.diagnostics, at).toEqual([]);
      expect(r.warnings, at).toEqual([]);
      const g = r.pattern!.graph;
      expect(g.rounds.length, at).toBe(r.rows.length);
      r.rows.forEach((row, i) => expect(g.rounds[i].stitchCount, `${at} ${row.label}`).toBe(row.stitches));
      const uk = generateEdging({ ...s, terms: 'UK' }, P, opts);
      expect(uk.diagnostics, at).toEqual([]);
      expect(JSON.stringify(stripSrc(uk.pattern!).graph), at).toBe(JSON.stringify(stripSrc(r.pattern!).graph));
      const back = compilePattern(print(parse(r.text).ast!, { terms: 'UK' })).pattern!;
      expect(JSON.stringify(stripSrc(back).graph), at).toBe(JSON.stringify(stripSrc(r.pattern!).graph));
    }
  });

  it('blocks flat, four repeats and ten (generator 1: three times the stretch on four, will not block flat on ten)', () => {
    const verdict = (s: EdgingSpec) => {
      const p = compilePattern(generateEdging(s, DEFAULT, opts).text).pattern!;
      return blockFlat(buildNetwork(p, paramsFor(p), simConfig));
    };
    const needed: number[] = [];
    for (const n of [4, 10]) {
      const b = verdict(fan2(n, 2));
      needed.push(b.needed);
      expect(b.verdict, `${n} repeats ${b.needed}`).toBe('blocks flat');
      expect(b.needed, `${n} repeats`).toBeLessThan(0.05);
    }
    expect(verdict(fan2(4)).needed).toBeGreaterThan(2.5 * needed[0]);
    const old = verdict(fan2(10));
    expect(old.verdict).toBe('will not block flat');
    expect(old.needed).toBeGreaterThan(0.2);
  }, 120000);
});
