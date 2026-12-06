import { describe, expect, it } from 'vitest';
import {
  BODY_ORDER, EDGE_ORDER, LAYERS, MAX_COLUMNS, MAX_REPEATS, MIN_WIDTH, columnsFor, columnsOf, compressSeq, countText, gcd, lcm, lcmAll,
  nests, repeatsFor, solveRepeat, starred, writeRow, type Entry, type LayerKind,
} from './index';

describe('repeat solver', () => {
  it('gcd / lcm', () => {
    expect(gcd(12, 18)).toBe(6);
    expect(lcm(4, 6)).toBe(12);
    expect(lcmAll([3, 4, 6])).toBe(12);
    expect(lcmAll([])).toBe(1);
    expect(nests(3, 6)).toBe(true);
    expect(nests(4, 6)).toBe(false);
    expect(nests(1, 7)).toBe(true);
  });
  it('picks the options that make the narrowest repeat', () => {
    // shells left to the solver next to a V-stitch (period 4): 3-dc shells (period 4), not 5-dc (6)
    const s = solveRepeat('sc', [{ kind: 'vstitch' }, { kind: 'shells' }]);
    expect(s.width).toBe(4);
    expect(s.layers[1].params.size).toBe(3);
    expect(s.clashes).toBe(0);
  });
  it('keeps what the user fixed, and the width divides by every period', () => {
    const s = solveRepeat('sc', [{ kind: 'vstitch' }, { kind: 'shells', params: { size: 5 } }]);
    expect(s.layers[1].params.size).toBe(5);
    expect(s.width).toBe(12);
    for (const l of s.layers) expect(s.width % l.period).toBe(0);
  });
  it('a mesh heading makes the width a multiple of 3', () => {
    const s = solveRepeat('mesh', [{ kind: 'scallops' }]);
    expect(s.width % 3).toBe(0);
    expect(s.layers[0].params.size).toBe(7); // period 6: the default, and it nests in 3
  });
  it('avoids rows whose blocks do not nest when it can', () => {
    // a V-stitch (4) over an open mesh: the tr mesh (period 4) nests, the dc mesh (3) does not
    const s = solveRepeat('sc', [{ kind: 'mesh' }, { kind: 'vstitch' }]);
    expect(s.layers[0].params.st).toBe('tr');
    expect(s.clashes).toBe(0);
    const forced = solveRepeat('sc', [{ kind: 'mesh', params: { st: 'dc' } }, { kind: 'vstitch' }]);
    expect(forced.clashes).toBe(1);
    expect(forced.width).toBe(12);
  });
  it('plain strips still count in repeats of a few stitches', () => {
    expect(solveRepeat('sc', [{ kind: 'solid' }]).width).toBe(MIN_WIDTH);
    expect(solveRepeat('sc', [{ kind: 'clusters', params: { cluster: 'puff', gap: 1 } }]).width).toBe(4);
  });
  it('filet repeats are whole motifs of 3-stitch meshes', () => {
    const s = solveRepeat('mesh', [{ kind: 'filet', params: { motif: 'diamond', meshes: 5 } }]);
    expect(s.width).toBe(15);
  });
});

describe('repeats for a length', () => {
  it('repeats, cm, square', () => {
    expect(repeatsFor({ mode: 'repeats', repeats: 7 }, 6, 2.4).repeats).toBe(7);
    expect(repeatsFor({ mode: 'repeats', repeats: 0 }, 6, 2.4).repeats).toBe(1);
    // 30 cm of 6-stitch repeats at 2.4 mm a stitch: 300 / 14.4 = 20.8 → 21
    expect(repeatsFor({ mode: 'cm', cm: 30 }, 6, 2.4).repeats).toBe(21);
    const sq = repeatsFor({ mode: 'square', sideCm: 10 }, 6, 2.4);
    expect(sq.perSide).toBe(7);
    expect(sq.repeats).toBe(4 * 7 + 4);
  });
  it('caps the strip', () => {
    const r = repeatsFor({ mode: 'repeats', repeats: 500 }, 6, 2.4);
    expect(r.capped).toBe(true);
    expect(r.repeats).toBeLessThanOrEqual(MAX_REPEATS);
    expect(columnsFor(6, r.repeats)).toBeLessThanOrEqual(MAX_COLUMNS);
  });
});

describe('every layer keeps the strip', () => {
  const solid = (n: number): Entry[] => Array.from({ length: n }, () => ({ kind: 'st', st: 'dc' }));
  const kinds: LayerKind[] = [...BODY_ORDER, ...EDGE_ORDER];
  for (const kind of kinds) {
    const def = LAYERS[kind];
    for (const params of def.options({})) {
      it(`${kind} ${JSON.stringify(params)}: one block per period, N columns out, stitches at both ends`, () => {
        const period = def.period(params);
        const N = columnsFor(period, 3);
        const rows = def.rows ? def.rows(params) : 1;
        for (let step = 0; step < rows; step++) {
          const w = writeRow(solid(N), def.ops({ N, params, period, step, forward: step % 2 === 1 }), 'US', { uniform: def.uniform });
          const cols = columnsOf(w.out.filter((e) => !(e.kind === 'sp' && e.loop)));
          if (def.stage === 'body') expect(cols.length).toBe(N);
          expect(w.out[0].kind).toBe('st');
          expect(w.out[w.out.length - 1].kind === 'st' || kind === 'fringe').toBe(true);
          expect(w.body).not.toMatch(/sk next \d+ sts$|sk next st$/);
        }
      });
    }
  }
});

describe('writing rows', () => {
  it('groups work in one place and skips spaces explicitly', () => {
    const mesh: Entry[] = [{ kind: 'st', st: 'dc' }, { kind: 'sp', len: 2 }, { kind: 'st', st: 'dc' }, { kind: 'sp', len: 2 }, { kind: 'st', st: 'dc' }];
    const w = writeRow(mesh, LAYERS.solid.ops({ N: 7, params: { st: 'sc' }, period: 1, step: 0, forward: false }), 'US', { uniform: true });
    expect(w.body).toBe('ch 1, *sc in next st, 2 sc in next ch-2 sp* x2, sc in next st');
    expect(countText(w.out)).toBe('(7)');
  });
  it('starred repeats take the shortest exact period', () => {
    expect(starred([['a'], ['a'], ['a']])).toEqual(['*a* x3']);
    expect(starred([['a'], ['b'], ['a'], ['b']])).toEqual(['*a, b* x2']);
    expect(starred([['a'], ['b'], ['c']])).toEqual(['a', 'b', 'c']);
    expect(compressSeq(['x', 'a', 'b', 'a', 'b', 'a', 'b', 'y'])).toEqual(['x', '*a, b* x3', 'y']);
  });
  it('counts stitches, then spaces by length', () => {
    expect(countText([{ kind: 'st', st: 'dc' }, { kind: 'sp', len: 2 }, { kind: 'st', st: 'dc' }, { kind: 'sp', len: 6, loop: true }])).toBe('(2, 1 ch-2 sp, 1 ch-6 sp)');
  });
});
