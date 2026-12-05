import { describe, expect, it } from 'vitest';
import { blanketParams } from '../../blanket';
import { DEFAULT_SPEC, TILINGS, compressSteps, emitProject, planLayout, projectText, sampleMotifs, type LayoutSpec, type TilingId } from '.';

const P = blanketParams('worsted-4_5.0mm');
const samples = sampleMotifs();

function kinds(tiling: TilingId): LayoutSpec['kinds'] {
  const t = TILINGS.find((x) => x.id === tiling)!;
  const ids: Record<string, string> = { square: 'sample:granny', hexagon: 'sample:hexagon', triangle: 'sample:triangle', octagon: 'sample:octagon', circle: 'sample:circle' };
  const out: LayoutSpec['kinds'] = {};
  for (const k of t.kinds) {
    let id = ids[k.shape === 'any' ? 'square' : k.shape];
    if (tiling === 'oct-square' && k.id === 'S') id = 'sample:small-square';
    if ((tiling === 'trihex' || tiling === 'rhombitrihex') && k.id === 'T') id = 'sample:triangle-small';
    if (tiling === 'rhombitrihex' && k.id === 'S') id = 'sample:square-hex';
    out[k.id] = { designs: [{ id, weight: 1, colorways: [] }], blocks: 'checkerboard' };
  }
  return out;
}

describe('project sheet as text (M6)', () => {
  it('folds repeated assembly rows exactly as the on-screen list does', () => {
    for (const [tiling, cols, rows] of [['square-brick', 6, 9], ['hex-pointy', 7, 8], ['square-grid', 6, 6]] as [TilingId, number, number][]) {
      for (const method of ['sc-ridge', 'jayg'] as const) {
        const plan = planLayout({ ...DEFAULT_SPEC, tiling, region: { kind: 'rect', cols, rows }, kinds: kinds(tiling), join: { method, color: 'E' } }, samples, P);
        const shown = compressSteps(plan.joining.assembly.summary ?? plan.joining.assembly.steps);
        const text = projectText(plan);
        const order = text.split('\n').filter((l) => /^ {3}\d+\. /.test(l)).map((l) => l.replace(/^ {3}\d+\. /, ''));
        expect(order).toEqual(shown);
        if (tiling === 'square-brick' && method === 'sc-ridge') expect(text).toMatch(/Rows 3–9: repeat rows 1–2 in turn/);
      }
    }
  });

  it('piece names are not cut off mid-phrase ("Small square fit the…")', () => {
    for (const tiling of ['oct-square', 'trihex', 'rhombitrihex'] as TilingId[]) {
      const plan = planLayout({ ...DEFAULT_SPEC, tiling, region: { kind: 'rect', cols: 2, rows: 2 }, kinds: kinds(tiling), options: { straighten: false }, join: { method: 'sc-ridge', color: 'E' } }, samples, P);
      const names = [...emitProject(plan).text.matchAll(/^piece (.+):$/gm)].map((m) => m[1]);
      expect(names.length).toBeGreaterThan(1);
      for (const n of names) expect(n).not.toMatch(/\b(the|fit|a|for)$/i);
    }
    const oct = planLayout({ ...DEFAULT_SPEC, tiling: 'oct-square', region: { kind: 'rect', cols: 2, rows: 2 }, kinds: kinds('oct-square'), options: { straighten: false }, join: { method: 'sc-ridge', color: 'E' } }, samples, P);
    expect(emitProject(oct).text).toMatch(/^piece Small square for octagon:$/m);
  });
});
