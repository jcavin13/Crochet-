// Motif centres of several rounds (notation 3.13): a layered rose (petal tiers on loops worked
// behind into the round under them) and a ring of two-sided leaves with their tips joined, in a
// square, a hexagon and a circle. Each compiles clean, every round is flat by the real check, the
// predictor's verdict on the rose / leaf rounds is the checker's, the polygon is detected, and the
// design is deterministic.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { designMotif, suggestNextLayer, SIDES_OF, type MotifSpec } from '.';
import { MOTIF_PRESETS } from './presets';

const W = paramSetById('worsted-4_5.0mm')!;
const DK = paramSetById('dk-3_4.0mm')!;

const SPECS: Record<string, MotifSpec> = {
  'rose in a square (graded corners)': MOTIF_PRESETS.find((p) => p.id === 'rose-square')!.spec,
  'rose in a hexagon': MOTIF_PRESETS.find((p) => p.id === 'rose-hexagon')!.spec,
  'Irish rose (front loops) in a hexagon': { v: 1, shape: 'hexagon', repeats: 6, layers: [{ kind: 'rose', params: { petal: 'irish', tiers: 3 } }, { kind: 'granny' }, { kind: 'edge' }] },
  'leaf ring in a square': MOTIF_PRESETS.find((p) => p.id === 'leaf-square')!.spec,
  'two-tier rose, open loops, hexagon': { v: 1, shape: 'hexagon', repeats: 6, layers: [{ kind: 'rose', params: { petal: 'loops', tiers: 2 } }, { kind: 'shape-granny' }, { kind: 'edge' }] },
  'leaf ring in a hexagon': { v: 1, shape: 'hexagon', repeats: 12, layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'leaves' }, { kind: 'loops' }, { kind: 'shape-granny' }, { kind: 'edge' }] },
  'leaves round a circle': { v: 1, shape: 'circle', repeats: 8, layers: [{ kind: 'ring', params: { st: 'sc' } }, { kind: 'spokes' }, { kind: 'leaves' }, { kind: 'loops' }, { kind: 'edge' }] },
};

describe('rose and leaf centres in motifs', () => {
  for (const [name, spec] of Object.entries(SPECS)) {
    it(name, () => {
      for (const P of [W, DK]) {
        const d = designMotif(spec, P);
        const c = compilePattern(d.text);
        expect(c.diagnostics.filter((x) => x.severity !== 'info').map((x) => x.message), `${name}\n${d.text}`).toEqual([]);
        const f = d.extras.flatness!;
        f.rounds.forEach((r, i) => expect(r.class, `${name}/${P.id} Rnd ${i + 1}: ${r.message}\n${d.text}`).toBe('flat'));
        expect(d.flat, d.warnings.join(' | ')).toBe(true);
        const n = SIDES_OF[spec.shape];
        if (n) expect(f.polygon?.n, `${name}: a ${n}-gon`).toBe(n);
        // the rose / leaf rounds: as many as the layer has, and predicted as the checker judges them
        const own = d.extras.plan.rounds.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === 'rose' || r.kind === 'leaves');
        expect(own.length).toBe(own[0].r.span);
        for (const { r, i } of own) expect(r.pred.cls, `${name} Rnd ${i + 1}`).toBe(f.rounds[i].class);
        // the rounds after the layer are predicted on the radii the checker uses
        const after = d.extras.plan.rounds.slice(own[own.length - 1].i + 1);
        after.forEach((r, k) => {
          const i = own[own.length - 1].i + 1 + k;
          expect(Math.abs(r.pred.e - f.rounds[i].e), `${name}/${P.id} Rnd ${i + 1} predicted ${r.pred.e.toFixed(3)}, checked ${f.rounds[i].e.toFixed(3)}`).toBeLessThan(0.1);
        });
        expect(designMotif(spec, P).text).toBe(d.text);
      }
    }, 60_000);
  }

  it('the rose works its loops into the round under the petals, the leaves along the other side of their chains', () => {
    const flo = designMotif(SPECS['Irish rose (front loops) in a hexagon'], W).text;
    expect(flo).toMatch(/\(sc, hdc, dc, hdc, sc\) in flo of next st/);
    expect(flo).toMatch(/\*sc in blo of next st of Rnd 1, sk next st of Rnd 1, ch \d+\* x6/);
    const rose = designMotif(SPECS['rose in a square (graded corners)'], W).text;
    expect(rose).toMatch(/Rnd 4: \*sc in next st of Rnd 2, ch \d+\* x16/);
    expect(rose).toMatch(/Rnd 6: \*sc in next st of Rnd 4, ch \d+\* x16/);
    const leaves = designMotif(SPECS['leaf ring in a square'], W).text;
    expect(leaves).toMatch(/ch \d+, sc in 2nd ch from hook, hdc in next ch, dc in next \d+ ch/);
    expect(leaves).toMatch(/dc in other side of next \d+ ch/);
    expect(leaves).toMatch(/sc in other side of next ch of Rnd 3, ch \d+\* x8/);
  });

  it('a rose that cannot start is left out whole, with a warning', () => {
    const d = designMotif({ v: 1, shape: 'circle', repeats: 8, layers: [{ kind: 'ring', params: { st: 'sc' } }, { kind: 'spokes' }, { kind: 'leaves', params: { tiers: 2 } }, { kind: 'edge' }] }, W);
    expect(d.warnings.join(' ')).toMatch(/Leaf round: no way to work it/);
    expect(d.extras.plan.rounds.some((r) => r.kind === 'leaves')).toBe(false);
    expect(compilePattern(d.text).diagnostics.filter((x) => x.severity === 'error')).toEqual([]);
  });

  it('suggested as a next layer on a centre', () => {
    const s = suggestNextLayer({ v: 1, shape: 'square', repeats: 8, layers: [{ kind: 'ring', params: { st: 'sc', per: 2 } }] }, W, { limit: 40 });
    expect(s.map((x) => x.add[0]?.kind)).toContain('rose');
  }, 60_000);
});
