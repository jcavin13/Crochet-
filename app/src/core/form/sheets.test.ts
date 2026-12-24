// The card and the ring at true size: read back from the paths that are drawn, as somebody with a ruler would.
import { describe, expect, it } from 'vitest';
import { cardOf, type FormSpec } from './shape';
import { BARS, cardSheets, ringSheet, SHEET, sheetsOf, type CardSheet } from './sheets';

const CONES: Record<string, FormSpec> = {
  tree: { kind: 'cone', wide: 80, high: 125, tip: 3 }, icicle: { kind: 'cone', wide: 14, high: 125, tip: 3 }, bell: { kind: 'bell', ball: 50, wide: 82, high: 78 }, angel: { kind: 'doll', ball: 25, wide: 80, high: 125 },
  'the largest tree': { kind: 'cone', wide: 120, high: 200, tip: 3 }, 'a squat tree': { kind: 'cone', wide: 120, high: 70, tip: 3 }, 'the largest bell': { kind: 'bell', ball: 70, wide: 115, high: 109 }, 'the largest angel': { kind: 'doll', ball: 34, wide: 110, high: 170 },
};
type P = { x: number; y: number };
/** The path followed in small steps: lines and circular arcs, in mm. */
function walk(d: string): P[] {
  const out: P[] = []; let at: P = { x: 0, y: 0 }, start = at;
  for (const [, c, args] of d.matchAll(/([MLAZa])([^MLAZa]*)/g)) {
    const n = args.trim().split(/[ ,]+/).filter(Boolean).map(Number);
    if (c === 'M') { at = start = { x: n[0], y: n[1] }; out.push(at); } else if (c === 'L') for (let k = 0; k < n.length; k += 2) { const to = { x: n[k], y: n[k + 1] }; for (let i = 1; i <= 40; i++) out.push({ x: at.x + ((to.x - at.x) * i) / 40, y: at.y + ((to.y - at.y) * i) / 40 }); at = to; }
    else if (c === 'Z') { for (let i = 1; i <= 40; i++) out.push({ x: at.x + ((start.x - at.x) * i) / 40, y: at.y + ((start.y - at.y) * i) / 40 }); at = start; } else {
      const [r, , , big, sweep] = n, to = c === 'a' ? { x: at.x + n[5], y: at.y + n[6] } : { x: n[5], y: n[6] }, dx = to.x - at.x, dy = to.y - at.y, q = Math.hypot(dx, dy), h = Math.sqrt(Math.max(0, r * r - (q * q) / 4)), s = big === sweep ? -1 : 1, m = { x: (at.x + to.x) / 2 + (-s * h * dy) / q, y: (at.y + to.y) / 2 + (s * h * dx) / q };
      let a = Math.atan2(at.y - m.y, at.x - m.x), b = Math.atan2(to.y - m.y, to.x - m.x); if (sweep && b <= a) b += 2 * Math.PI; if (!sweep && b >= a) b -= 2 * Math.PI;
      for (let i = 1; i <= 200; i++) { const t = a + ((b - a) * i) / 200; out.push({ x: m.x + r * Math.cos(t), y: m.y + r * Math.sin(t) }); } a = b; at = to;
    }
  }
  return out;
}
const long = (ps: P[]) => ps.slice(1).reduce((s, p, k) => s + Math.hypot(p.x - ps[k].x, p.y - ps[k].y), 0);
const inside = (ps: P[], q: P) => { let on = false; for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) if (ps[i].y > q.y !== ps[j].y > q.y && q.x < ((ps[j].x - ps[i].x) * (q.y - ps[i].y)) / (ps[j].y - ps[i].y) + ps[i].x) on = !on; return on; };

describe('the card of a cone', () => {
  for (const [name, f] of Object.entries(CONES)) it(`${name}: rolls up into it, and every piece fits on a sheet of A4 and of Letter`, () => {
    const s = cardSheets(f)!, c = cardOf(f, 10)!, all = (k: (x: CardSheet) => number) => s.reduce((a, x) => a + k(x), 0); expect(s.length).toBeGreaterThan(0); expect(s.map((x) => x.n)).toEqual(s.map((_, k) => k + 1)); expect(s.every((x) => x.of === s.length)).toBe(true);
    // together the line where the lace ends is as long as the cone is round there; the arcs are as far apart as the cone's side is long
    expect(all((x) => long(walk(x.foot)))).toBeCloseTo(Math.PI * f.wide!, 1); expect(all((x) => (x.angle * Math.PI) / 180) * c.outer).toBeCloseTo(((c.angle * Math.PI) / 180) * c.outer, 6); expect(s[0].outer - s[0].inner).toBeCloseTo(c.outer - c.inner, 6);
    for (const x of s) {
      const e = walk(x.cut), xs = e.map((p) => p.x), ys = e.map((p) => p.y); expect(Math.min(...xs)).toBeGreaterThan(-0.01); expect(Math.max(...xs)).toBeLessThan(SHEET.wide + 0.01); expect(Math.min(...ys)).toBeGreaterThan(-0.01); expect(Math.max(...ys)).toBeLessThan(SHEET.high + 0.01);
      expect(SHEET.wide + 2 * SHEET.margin).toBeLessThanOrEqual(210); expect(SHEET.high + 2 * SHEET.margin).toBeLessThanOrEqual(279.4);
      // the fold is as long as the other edge, 10 mm from the outer edge of the flap; every point of the arcs is as far from the apex as it should be
      const fold = walk(x.fold); expect(long(fold)).toBeCloseTo(x.outer - x.inner, 2); const far = e.filter((p) => { const r = Math.hypot(p.x - x.apex.x, p.y - x.apex.y); return Math.abs(r - x.outer) < 0.02; }); expect(far.length).toBeGreaterThan(190);
      const [a, b] = [fold[0], fold[fold.length - 1]], off = Math.max(...e.map((p) => ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y)), ...[0]), other = Math.min(...e.map((p) => ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y))); expect(Math.min(Math.abs(off - 10), Math.abs(other + 10))).toBeLessThan(0.05);
      // the bars stand clear of it
      for (let u = 0; u <= BARS.wide; u += 2) for (let v = 0; v <= BARS.high; v += 2) expect(inside(e, { x: x.bars.x + u, y: x.bars.y + v })).toBe(false);
      expect(x.bars.x).toBeGreaterThanOrEqual(0); expect(x.bars.x + BARS.wide).toBeLessThanOrEqual(SHEET.wide); expect(x.bars.y + BARS.high).toBeLessThanOrEqual(SHEET.high);
      // the words lie on it, the glue's on its flap; those along the line are clear of it (they are some 36 mm long and 2.6 mm high)
      { const t = (x.ends.turn * Math.PI) / 180, foot = x.outer - 10; for (const u of [-18, 0, 18]) for (const v of [0, 2.6]) { const r = Math.hypot(x.ends.x + u * Math.cos(t) + v * Math.sin(t) - x.apex.x, x.ends.y + u * Math.sin(t) - v * Math.cos(t) - x.apex.y); expect(r).toBeLessThan(foot - 0.8); expect(r).toBeGreaterThan(foot - 9); } }
      expect(inside(e, x.title)).toBe(true); expect(inside(e, x.glue)).toBe(true); expect(inside(e, x.ends)).toBe(true); for (const k of [-16, 16]) { const t = (x.title.turn * Math.PI) / 180; expect(inside(e, { x: x.title.x + k * Math.cos(t), y: x.title.y + k * Math.sin(t) }), 'its name').toBe(true); } for (const w of [x.title, x.glue, x.ends]) expect(Math.abs(w.turn)).toBeLessThanOrEqual(90);
    }
  });
  it('one sheet for the usual sizes, more only where it is larger than a sheet; the marks on both edges are at the same places', () => {
    for (const n of ['tree', 'icicle', 'bell', 'angel']) expect(cardSheets(CONES[n]), n).toHaveLength(1); expect(cardSheets(CONES['the largest tree'])!.length).toBeGreaterThan(1);
    const s = cardSheets(CONES.tree)![0], ends = [...s.ticks.matchAll(/M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)/g)].map((m) => Math.hypot(Number(m[1]) - s.apex.x, Number(m[2]) - s.apex.y)); expect(ends).toHaveLength(8); for (let k = 0; k < 8; k += 2) expect(ends[k]).toBeCloseTo(ends[k + 1], 1);
  });
  it('none for what is bought', () => { expect(cardSheets({ kind: 'jar', around: 230, high: 85 })).toBeNull(); expect(cardSheets({ kind: 'egg', wide: 60, high: 80, end: 'blunt' })).toBeNull(); });
});

describe('the ring', () => {
  it('is as wide as the ball; an egg has its outline beside it, as long and as wide as it is', () => {
    const r = ringSheet({ kind: 'bell', ball: 50 })!, c = walk(r.ring), w = Math.max(...c.map((p) => p.x)) - Math.min(...c.map((p) => p.x)); expect(w).toBeCloseTo(50, 2); expect(long(c)).toBeCloseTo(Math.PI * 50, 1); expect(r.egg).toBeUndefined();
    for (const high of [45, 80, 110]) { const e = ringSheet({ kind: 'egg', wide: 0.75 * high }, { wide: 0.75 * high, high })!, q = walk(e.egg!.path), xs = q.map((p) => p.x), ys = q.map((p) => p.y); expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.75 * high, 1); expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(high, 1); expect(Math.max(...ys)).toBeLessThan(SHEET.high); expect(Math.min(...ys)).toBeGreaterThan(Math.max(...walk(e.ring).map((p) => p.y))); }
  });
  it('what there is to print: the cone as the lace came out, the ball and the egg as they are bought, nothing for a jar', () => {
    const p = (shape: string, size: object, spec: object, k = 1.02) => sheetsOf({ design: { shape, size } as never, pieces: [{ spec, size: k } as never] });
    const bell = p('bell', { ball: 50, wide: 82, high: 78 }, CONES.bell); expect(bell.map((s) => s.kind)).toEqual(['card', 'ring']); expect(long(walk((bell[0] as CardSheet).foot))).toBeCloseTo(1.02 * Math.PI * 82, 1); expect(bell[1]).toMatchObject({ ball: 50 });
    expect(p('egg', { wide: 60, high: 80 }, { kind: 'egg', wide: 60, high: 80, end: 'blunt' })).toMatchObject([{ kind: 'ring', ball: 60 }]); expect(p('lantern', { around: 230, high: 85 }, { kind: 'jar', around: 230, high: 85 })).toEqual([]);
  });
});
