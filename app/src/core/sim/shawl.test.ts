/** Shawls in turned rows (spec/physics.md 7.9): which pieces are one, how they are drawn, where the pins go, and that they lie flat. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { pinsSentence, verdictReliability } from '../../features/sim/explain';
import { blockFlat } from './blockflat';
import { embeddingIssues, referenceEmbedding, selectPins } from './embedding';
import { buildNetwork, countsAsStitch, type Network } from './network';

const net = (text: string): Network => { const c = compilePattern(text); expect(c.diagnostics.filter((d) => d.severity === 'error')).toEqual([]); return buildNetwork(c.pattern!, paramsFor(c.pattern!)); };
const file = (name: string) => net(readFileSync(new URL(`../../../../spec/fixtures/extra/blocking/${name}.cro`, import.meta.url), 'utf8'));
const H = 'notation: 2\nparams: worsted-4_5.0mm\n', rows = (n: number, f: (k: number) => string, from = 2) => Array.from({ length: n }, (_, k) => `Row ${k + from}: ${f(k + from)}`).join('\n');
/** the plainest triangle: clusters of 3 dc, a ch-2 spine, and dc (not tr) at the long edge, as many people write it */
const granny = (n: number) => `${H}Row 1: mr, ch 4 (counts as dc, ch 1), (3 dc, ch 2, 3 dc) in ring, ch 1, dc in ring.\n${rows(n - 1, () => 'ch 4 (counts as dc, ch 1), *3 dc in next sp, ch 1* to next ch-2 sp, (3 dc, ch 2, 3 dc) in next ch-2 sp, *ch 1, 3 dc in next sp* to end, ch 1, dc in top of tch.')}`;
const solid = (n: number) => `${H}Row 1: mr, ch 3 (counts as dc), (3 dc, ch 2, 3 dc) in ring, dc in ring.\n${rows(n - 1, () => 'ch 3 (counts as dc), dc in same st, dc in each st to next ch-2 sp, (2 dc, ch 2, 2 dc) in next ch-2 sp, dc in each st to last st, 2 dc in last st.')}`.replace(/dc in each st to last st, 2 dc in last st/g, 'dc in each st to last st, 2 dc in next st');

describe('which pieces are shawls', () => {
  it('triangles with a spine, half circles and crescents, read from their stitches', () => {
    expect(['shawl_triangle', 'shawl_triangle_net', 'shawl_half_circle', 'shawl_crescent'].map((f) => file(f).shawl?.kind)).toEqual(['triangle', 'triangle', 'half circle', 'crescent']);
    expect(net(granny(12)).shawl).toMatchObject({ kind: 'triangle', A: 1 });
    expect(net(solid(10)).shawl?.kind).toBe('triangle');
  });
  it('not rows that stop short of the ends of the row below, though they widen like a half circle', () => {
    // a half circle of 12, 18, 24 … trebles; and one whose rows each leave the last two stitches unworked and make up for it
    const half = (miss: number) => { let n = 12, t = `${H}Row 1: mr, ch 3 (counts as dc), 11 dc in ring.\n`; for (let k = 2; k <= 11; k++) { const work = n - 1 - miss, inc = 6 + miss, every = Math.floor(work / inc), rest = work % inc; t += `Row ${k}: ch 3 (counts as dc), *${every > 1 ? `dc in next ${every > 2 ? `${every - 1} sts` : 'st'}, ` : ''}2 dc in next st* x${inc}${rest ? `, dc in next ${rest > 1 ? `${rest} sts` : 'st'}` : ''}.\n`; n = 1 + work + inc; } return t; };
    expect(net(half(0)).shawl?.kind).toBe('half circle');
    expect(net(half(2)).shawl).toBeUndefined();
  });
  it('not a swatch of fewer than seven rows', () => {
    expect(net(granny(6)).shawl).toBeUndefined();
    expect(net(granny(7)).shawl?.kind).toBe('triangle');
  });
  const others: [string, string][] = [
    ['a rectangle', `${H}Foundation: ch 21.\nRow 1: sc in 2nd ch from hook, sc in each ch across.\n${rows(11, () => 'ch 1, sc in each st across.')}`],
    ['a triangle from its point, one stitch more at either end', `${H}Row 1: mr, ch 1, 2 sc in ring.\n${rows(11, () => 'ch 1, 2 sc in next st, sc in each st to last st, 2 sc in next st.')}`],
    ['the same in dc', `${H}Row 1: mr, ch 3 (counts as dc), 2 dc in ring.\n${rows(11, () => 'ch 3 (counts as dc), dc in same st, dc in each st to last st, 2 dc in next st.')}`],
    ['a ripple with a point in the middle, as wide in every row', `${H}Foundation: ch 24.\nRow 1: sc in 2nd ch from hook, sc in each ch across.\n${rows(11, () => 'ch 1, sk next st, sc in next 10 sts, 3 sc in next st, sc in next 9 sts, sk next st, sc in next st.')}`],
    ['a round motif', `${H}Rnd 1: mr, ch 1, 6 sc in ring, join.\n${Array.from({ length: 8 }, (_, k) => `Rnd ${k + 2}: ch 1, *2 sc in next st, sc in next ${k + 1} sts* around, join.`).join('\n').replace(/sc in next 1 sts/g, 'sc in next st')}`],
  ];
  for (const [what, text] of others) it(`not ${what}`, () => { const c = compilePattern(text), bad = c.diagnostics.find((d) => d.severity === 'error'); expect(bad?.message).toBeUndefined(); expect(buildNetwork(c.pattern!, paramsFor(c.pattern!)).shawl).toBeUndefined(); });
});

/** For each stitch of a row the one as far from its other end. */
const twins = (n: Network, r: number) => { const R = n.graph.rounds[r], st: number[] = []; for (let i = R.first; i <= R.last; i++) if (countsAsStitch(n.graph.nodes[i])) st.push(i); return st.map((i, k) => [i, st[st.length - 1 - k]] as const); };

describe('the drawing', () => {
  for (const f of ['shawl_triangle', 'shawl_half_circle', 'shawl_triangle_net']) it(`${f}: the long edge is one straight line, the wings mirror each other, nothing crosses`, () => {
    const n = file(f), s = n.shawl!, last = n.graph.rounds.length - 1;
    for (const [a, b] of s.ends) { expect(Math.abs(s.qy[a])).toBeLessThan(1e-6); expect(Math.abs(s.qy[b])).toBeLessThan(1e-6); expect(s.qx[a]).toBeLessThan(0); expect(s.qx[b]).toBeGreaterThan(0); }
    // (to within one stitch, 6.5 mm; this half circle has rows with one increase among an even number of spaces, which cannot be in the middle: two)
    const off = f === 'shawl_half_circle' ? 13 : 6.5;
    for (let r = 1; r <= last; r++) expect(-s.qx[s.ends[r][0]]).toBeGreaterThan(-s.qx[s.ends[r - 1][0]]);
    for (const [a, b] of twins(n, last)) { expect(Math.abs(s.qx[a] + s.qx[b])).toBeLessThan(off); expect(Math.abs(s.qy[a] - s.qy[b])).toBeLessThan(off); }
    expect(embeddingIssues(n, referenceEmbedding(n))).toEqual([]);
  });
  it('shawl_crescent: the tips rise over the neck, the top edge is smooth, the wings match', () => {
    const n = file('shawl_crescent'), s = n.shawl!, last = n.graph.rounds.length - 1, y = s.ends.map(([a]) => s.qy[a]), x = s.ends.map(([a]) => -s.qx[a]);
    expect(y[last]).toBeGreaterThan(y[0]);
    for (let r = 1; r <= last; r++) expect(x[r]).toBeGreaterThan(x[r - 1]);
    // no corner in the edge: it never bends by more than 30 degrees from one row to the next (a large shawl's, by far less)
    const slope = x.slice(1).map((_, r) => Math.atan2(y[r + 1] - y[r], x[r + 1] - x[r]));
    for (let r = 1; r < slope.length; r++) expect(Math.abs(slope[r] - slope[r - 1])).toBeLessThan(Math.PI / 6);
    for (const [a, b] of s.ends) { expect(s.qx[a]).toBeCloseTo(-s.qx[b], 6); expect(s.qy[a]).toBeCloseTo(s.qy[b], 6); }
  });
  it('the point of a triangle is a right angle: it is as deep as half its width', () => {
    const n = net(granny(16)), s = n.shawl!, [a, b] = s.ends[15];
    expect((s.qx[b] - s.qx[a]) / 2).toBeCloseTo(s.d[15] * Math.SQRT2, 6);
  });
});

describe('the pins', () => {
  const of = (n: Network) => selectPins(n, referenceEmbedding(n));
  it('one in every point of the border, the wing tips, the end of the spine; the row ends on the wire', () => {
    const n = file('shawl_triangle'), p = of(n), g = n.graph, last = g.rounds.length - 1, picots = g.nodes.filter((x) => x.type === 'picot' && x.round === last).map((x) => x.id);
    expect(p.shawl).toMatchObject({ pointed: true, points: picots.length + 2 });
    expect(p.nodes.slice(1, p.shawl!.points - 1).sort((a, b) => a - b)).toEqual(picots);
    expect([p.nodes[0], p.nodes[p.shawl!.points - 1]]).toEqual(n.shawl!.ends[last]);
    expect(p.nodes.slice(p.shawl!.points)).toEqual(n.shawl!.ends.slice(0, last).flat());
    expect(new Set(p.nodes).size).toBe(p.nodes.length);
  });
  for (const f of ['shawl_triangle', 'shawl_triangle_net', 'shawl_half_circle', 'shawl_crescent']) it(`${f}: at even distances, the left wing as the right one`, () => {
    const p = of(file(f)), m = p.shawl!.points, at = Array.from({ length: m }, (_, k) => [p.targets[2 * k], p.targets[2 * k + 1]]);
    for (let k = 0; k < m; k++) { expect(at[k][0]).toBeCloseTo(-at[m - 1 - k][0], 6); expect(at[k][1]).toBeCloseTo(at[m - 1 - k][1], 6); }
    const gaps = at.slice(2, -1).map((q, k) => Math.hypot(q[0] - at[k + 1][0], q[1] - at[k + 1][1])), usual = gaps[0];
    // (the two beside a triangle's point go round the corner)
    gaps.forEach((x, k) => { if (Math.abs(k - (gaps.length - 1) / 2) > 1) expect(Math.abs(x / usual - 1)).toBeLessThan(0.02); else expect(x).toBeGreaterThan(0.45 * usual); });
    // from left to right, or round the bend of a crescent
    const s = file(f).shawl!, along = at.map(([x, y]) => (s.kind === 'triangle' ? x : Math.atan2(x, s.R0 - y)));
    for (let k = 1; k < m; k++) expect(along[k]).toBeGreaterThan(along[k - 1] - 1e-9);
  });
  it('an edge without points is pinned about every 2.5 cm; an earlier row, when only so much is made, too', () => {
    const n = net(granny(20)), p = of(n), at = (k: number) => [p.targets[2 * k], p.targets[2 * k + 1]];
    expect(p.shawl!.pointed).toBe(false);
    for (let k = 2; k < p.shawl!.points - 1; k++) { const d = Math.hypot(at(k)[0] - at(k - 1)[0], at(k)[1] - at(k - 1)[1]); expect(d).toBeGreaterThan(12); expect(d).toBeLessThan(50); }
    const early = selectPins(n, referenceEmbedding(n, 9));
    expect(early.nodes.every((i) => n.graph.nodes[i].round <= 9)).toBe(true);
    expect(early.nodes[0]).toBe(n.shawl!.ends[9][0]);
  });
});

describe('pinned out', () => {
  it('a granny triangle lies flat (before 7.9 it was held at six corners and folded over itself); its long edge is straight, its wings alike', () => {
    const n = net(granny(14)), b = blockFlat(n), s = n.shawl!;
    expect(b.verdict).toBe('blocks flat');
    expect(b.s).toBeGreaterThanOrEqual(0.9); expect(b.s).toBeLessThanOrEqual(1.1);
    const x = (i: number) => b.positions[3 * i], y = (i: number) => b.positions[3 * i + 1], top = s.ends.map(([a]) => y(a)), mid = 0.5 * (x(s.ends[13][0]) + x(s.ends[13][1]));
    expect(Math.max(...top) - Math.min(...top)).toBeLessThan(0.5);
    for (const [a, c] of twins(n, 10)) { expect(Math.abs(x(a) + x(c) - 2 * mid)).toBeLessThan(6); expect(Math.abs(y(a) - y(c))).toBeLessThan(6); }
  }, 60_000);
  it('rows with too many stitches for the shape ruffle, though pinned in the plane they pass; with too few they cup', () => {
    const clusters = (n: number) => blockFlat(net(granny(12).replace(/3 dc in next sp/g, `${n} dc in next sp`)));
    expect(clusters(4).verdict).toBe('blocks flat');
    const five = clusters(5);
    expect(five).toMatchObject({ verdict: 'will not block flat', reason: 'ruffle' });
    expect(five.message).toMatch(/^Row \d+ to Row \d+ have \d+ % more stitches than room/);
    const tight = blockFlat(net(solid(12)));
    expect(tight).toMatchObject({ verdict: 'will not block flat', reason: 'cup' });
  }, 60_000);
  it('the same as the app asks for it, with the last row it shows: the whole shawl, or the rows made so far', () => {
    const five = net(granny(16).replace(/3 dc in next sp/g, '5 dc in next sp')), last = five.graph.rounds.length - 1;
    expect(blockFlat(five, { uptoRound: last })).toMatchObject({ verdict: 'will not block flat', reason: 'ruffle', byLength: true });
    expect(blockFlat(five, { uptoRound: 9 })).toMatchObject({ verdict: 'will not block flat', reason: 'ruffle' });
    // (too few rows to tell)
    expect(blockFlat(five, { uptoRound: 5 }).byLength).toBeUndefined();
  }, 60_000);
  it('a shawl of nothing but clusters gets a verdict, and the message does not list every row', () => {
    const b = blockFlat(net(granny(12)));
    expect(b.verdict).toBe('blocks flat');
    expect(b.message.length).toBeLessThan(200);
    expect(b.notJudged.length).toBeGreaterThan(5);
    // … and the view says it, too, not "can't judge this piece"
    expect(b.byLength).toBe(true);
    expect(pinsSentence(b, { rows: true } as Parameters<typeof pinsSentence>[1])).toBe(`${b.pins.length - 22} pins along the lower edge, the wings alike, and a wire through the 22 row ends of the long edge.`);
    const none = { ...b, rounds: b.rounds.map((r) => ({ ...r, judged: false })) };
    expect(verdictReliability(none)).toBeNull();
    expect(verdictReliability({ ...none, byLength: undefined })?.why).toBe('unjudged');
  }, 60_000);
});
