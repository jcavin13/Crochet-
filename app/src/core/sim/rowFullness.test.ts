// physics.md section 7 "Row fullness" (SPEC_NOTES N50): a row with more stitches than it can lay down, straight or
// turning, on the row it is worked into does not lie flat.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { buildNetwork } from './network';
import { referenceEmbedding } from './embedding';
import { blockFlat, rowFullness } from './blockflat';

const ROOT = new URL('../../../../', import.meta.url);
const make = (text: string) => { const p = compilePattern(text).pattern!; const net = buildNetwork(p, paramsFor(p)); return { net, P: referenceEmbedding(net).P, inc: new Uint8Array(net.nParticles).fill(1) }; };
const file = (f: string) => readFileSync(new URL(f, ROOT), 'utf8');
const rows = (last: string) => `params: worsted-4_5.0mm\nnotation: 2\nRow 1: ch 21, sc in 2nd ch from hook, sc in each ch across.\nRows 2-6: ch 1, sc in each st across.\nRow 7: ch 1, ${last}.\n`;

describe('a row with more stitches than it has room for on the row below (N50)', () => {
  it('twice the stitches in the last row will not block flat (before: "blocks flat")', () => {
    const { net, P, inc } = make(file('spec/fixtures/extra/blocking/rows_full_last.cro'));
    const f = rowFullness(net, P, inc);
    expect(f.length).toBe(1);
    expect(f[0][0]).toBe(6);
    const b = blockFlat(net);
    expect(b.verdict).toBe('will not block flat');
    expect(b.reason).toBe('ruffle');
    expect(b.message).toMatch(/Row 7 is \d+ % too full for the row it is worked into: it would ruffle/);
  });
  it('as many stitches, or a stitch more at each end, is not full', () => {
    for (const t of ['sc in each st across', '2 sc in next st, sc in next 18 sts, 2 sc in next st']) {
      const { net, P, inc } = make(rows(t));
      expect(rowFullness(net, P, inc)).toEqual([]);
      expect(blockFlat(net).verdict).toBe('blocks flat');
    }
  });
  it('a scalloped edging, which turns at each scallop, is within the tolerance', () => {
    const { net, P, inc } = make(file('data/presets/edging/cluster-scallop.cro'));
    expect(Math.max(0, ...rowFullness(net, P, inc).map(([, f]) => f))).toBeLessThan(0.1);
  });
});
