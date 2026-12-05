import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEC, designBlanket, plainCount, type BlanketSpec } from '.';
import { NOT_EXPRESSIBLE } from './stitches';
import { BORDER_BY_KIND, BORDER_PRESETS, workLayers } from './borders';
import { blanketParams } from './design';
import { compilePattern } from '../notation';

const crabSpec = (layers: BlanketSpec['border']['layers'], size = { widthCm: 30, heightCm: 30 }): BlanketSpec =>
  ({ ...DEFAULT_SPEC, size: { ...DEFAULT_SPEC.size, ...size }, border: { ...DEFAULT_SPEC.border, layers } });

describe('written-only techniques (B1)', () => {
  it('C2C is no longer written-only: the studio generates it, and the reference example still compiles', () => {
    expect(NOT_EXPRESSIBLE).toEqual([]);
    const d = designBlanket({ ...DEFAULT_SPEC, size: { widthCm: 25, heightCm: 25 }, body: { pattern: 'c2c' } });
    expect(d.compiled).toBe('full');
    expect(d.diagnostics.full.filter((x) => x.severity === 'error')).toEqual([]);
    expect(d.text).toMatch(/ch 3 \(counts as dc, sp\), 3 dc in same sp/);
    const src = readFileSync(resolve(__dirname, '../../../../spec/fixtures/extra/blanket2/c2c_square_5.cro'), 'utf8');
    const { pattern, diagnostics } = compilePattern(src);
    expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(pattern!.graph.rounds.map((r) => r.stitchCount)).toEqual([4, 8, 12, 16, 20, 16, 12, 8, 4]);
  });
  it('plainCount reads plain count annotations', () => {
    expect(plainCount('(112)')).toBe(112);
    expect(plainCount('(112 sts)')).toBe(112);
    expect(plainCount('(3 sc, 2 cl)')).toBeUndefined();
  });
});

describe('crab stitch border (reverse sc, notation.md 3.14)', () => {
  it('is a final border kind, not drawn by random blankets', () => {
    expect(BORDER_BY_KIND.crab).toMatchObject({ st: 'rsc', final: true });
    expect(BORDER_PRESETS.some((p) => p.layers.includes('crab'))).toBe(false);
  });
  it('compiles as a reversed round of rsc, with the count the engine predicts', () => {
    const d = designBlanket(crabSpec([{ kind: 'sc', color: 'E' }, { kind: 'crab', color: 'A' }]));
    expect(d.compiled).toBe('full');
    expect(d.diagnostics.full.filter((x) => x.severity === 'error')).toEqual([]);
    const g = d.pattern!.graph;
    const R = g.rounds[g.rounds.length - 1];
    expect(R.reversed).toBe(true);
    expect(R.turned).toBe(false);
    const last = d.lines[d.lines.length - 1];
    expect(last.text).toMatch(/^ch 1, do not turn, \*rsc in each st across to corner, \d rsc in corner\* x4, rsc in each st across, join$/);
    expect(plainCount(last.count)).toBe(R.stitchCount);
    const rsc = g.nodes.filter((n) => n.round === R.index && n.type === 'rsc').length;
    expect(rsc).toBe(R.stitchCount);
    expect(last.keys.rsc).toBe(rsc);
  });
  it('is always worked last, once, keeping its colour', () => {
    const d = designBlanket(crabSpec([{ kind: 'crab', color: 'A' }, { kind: 'dc', color: 'E' }, { kind: 'crab', color: 'B' }]));
    const border = d.lines.filter((l) => l.section === 'border');
    expect(border.filter((l) => /rsc/.test(l.text)).length).toBe(1);
    expect(border[border.length - 1].text).toMatch(/rsc/);
    expect(border[border.length - 1].color).toBe('B');
    expect(d.diagnostics.full.filter((x) => x.severity === 'error')).toEqual([]);
  });
  it('works onto a round with chain spaces (granny frame)', () => {
    const d = designBlanket(crabSpec([{ kind: 'granny', color: 'E' }, { kind: 'crab', color: 'A' }]));
    expect(d.diagnostics.full.filter((x) => x.severity === 'error')).toEqual([]);
    const g = d.pattern!.graph;
    expect(g.rounds[g.rounds.length - 1].reversed).toBe(true);
    expect(d.lines[d.lines.length - 1].text).toMatch(/^ch 1, do not turn, .*rsc in next ch-1 sp/);
  });
  it('walks the list backwards in the engine', () => {
    const P = blanketParams(DEFAULT_SPEC.paramsId);
    const w = P.stitches.sc.width;
    const list = Array.from({ length: 12 }, (_, i) => ({ k: 'st' as const, type: i % 3 === 0 ? 'dc' : 'sc', w, corner: i % 3 === 1 }));
    const { rounds } = workLayers(list, [{ kind: 'crab' }], P, true);
    expect(rounds).toHaveLength(1);
    expect(rounds[0].result.keys.rsc).toBe(rounds[0].result.stitches);
    expect(rounds[0].result.keys['turning ch']).toBe(1);
  });
});
