// A blanket of squares or hexagons in the size asked for.
import { describe, expect, it } from 'vitest';
import { BLANKET_SIZES, DEFAULT_SPEC, NEAR, betterRounds, designBlanket, fitMotifs, measureMotifs, type BlanketSpec } from './index';

const spec = (m: Partial<BlanketSpec['motif']> = {}, rest: Partial<BlanketSpec> = {}): BlanketSpec => ({ ...DEFAULT_SPEC, construction: 'motif', ...rest, motif: { ...DEFAULT_SPEC.motif, ...m } });
const off = (s: { widthCm: number; heightCm: number }, w: number, h: number) => [Math.abs(s.widthCm - w), Math.abs(s.heightCm - h)];

describe('motif blankets in a chosen size', () => {
  it('by hand: 5-round granny squares of 12.48 cm with sc joins of 0.325 cm, for 120 x 150 cm', () => {
    // 9 across: 9 x 12.48 + 8 x 0.325 = 114.92; 10 across: 127.73. 120 is nearer to 9.
    // 12 down: 12 x 12.48 + 11 x 0.325 = 153.34; 11 down: 140.53. 150 is nearer to 12.
    const f = fitMotifs(spec(), { widthCm: 120, heightCm: 150 });
    expect([f.cols, f.rows, f.acrossCm, f.widthCm, f.heightCm]).toEqual([9, 12, 12.5, 114.9, 153.3]);
    expect(f.off).toBeCloseTo(5.1 / 120, 6);
  });

  it('every named size, shape, join and round count: the nearest whole numbers, and the size the design prints', () => {
    for (const style of ['granny-square', 'solid-square', 'hexagon'] as const) for (const join of ['sc', 'whip', 'jaygo'] as const) for (const rounds of [3, 5, 8]) {
      for (const s of BLANKET_SIZES) {
        const f = fitMotifs(spec({ style, join, rounds }), s), where = `${style} ${join} ${rounds} ${s.id}`;
        const at = (cols: number, rows: number) => measureMotifs(spec({ style, join, rounds, cols, rows }));
        const [w, h] = off(at(f.cols, f.rows), s.widthCm, s.heightCm);
        for (const n of [f.cols - 1, f.cols + 1]) if (n >= 1) expect(off(at(n, f.rows), s.widthCm, s.heightCm)[0], where).toBeGreaterThanOrEqual(w - 0.11);
        // the rows for one column: a hexagon blanket's height does not depend on its width
        for (const n of [f.rows - 1, f.rows + 1]) if (n >= 1) expect(off(at(f.cols, n), s.widthCm, s.heightCm)[1], where).toBeGreaterThanOrEqual(h - 0.11);
        if (rounds === 5 && join === 'sc') {
          const d = designBlanket(spec({ style, join, rounds, cols: f.cols, rows: f.rows }), undefined, { compile: false });
          expect(d.size.achieved, where).toEqual({ widthCm: f.widthCm, heightCm: f.heightCm });
          expect(d.text).toContain(`${f.widthCm} x ${f.heightCm} cm with joins`);
        }
      }
    }
  });

  it('squares too large for the size: fewer or more rounds are offered, only when they help', () => {
    const lovey = { widthCm: 30, heightCm: 30 };
    expect(fitMotifs(spec(), lovey).off).toBeGreaterThan(NEAR);
    const b = betterRounds(spec(), lovey)!;
    expect([b.rounds, b.cols, b.rows]).toEqual([6, 2, 2]);
    expect(b.off).toBeLessThan(NEAR);
    // nothing comes near 30 cm with hexagons of up to 12 rounds: the nearby round that helps, not one far off
    expect(betterRounds(spec({ style: 'hexagon' }), lovey)!.rounds).toBe(4);
    expect(betterRounds(spec(), { widthCm: 127, heightCm: 152 })).toBeUndefined();
    for (const style of ['granny-square', 'hexagon'] as const) for (let rounds = 2; rounds <= 12; rounds++) for (const s of BLANKET_SIZES) {
      const now = fitMotifs(spec({ style, rounds }), s), better = betterRounds(spec({ style, rounds }), s);
      if (now.off <= NEAR) expect(better).toBeUndefined();
      else if (better) expect(better.off).toBeLessThan(now.off);
    }
  });

  it("the maker's own gauge changes the squares and so the numbers", () => {
    const tight = spec({}, { gauge: { sts: 18, rows: 10 } });
    expect(fitMotifs(tight).cols).toBeGreaterThan(fitMotifs(spec()).cols);
    // one half of a gauge is no gauge yet
    expect(fitMotifs(spec({}, { gauge: { sts: 18, rows: 0 } }))).toEqual(fitMotifs(spec()));
  });
});
