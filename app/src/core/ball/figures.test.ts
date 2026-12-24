import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { colorOf, stitchCounting, type Graph } from '../graph';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from '../sim/network';
import { setupBall } from '../sim/onBall';
import { categoryKey, diameterFor } from '../yarn';
import { PICTURES } from './figures';
import { follow, followed, miscount } from './follow';
import { drawBall, randomOf } from './generate';
import { BALL_STYLES, BallError, FORMS, planBall, sketchBall, TWO_COLOURS, WAYS, type BallDesign, type BallPlan, type Idea } from './index';

/** The second set of ideas: figures.ts, stripes.ts, beads.ts. */
const NEW = ['web', 'lotus', 'argyle', 'chequers', 'belt', 'firs', 'icicles', 'stripes', 'berries', 'ropes'] as const satisfies readonly Idea[];
const RED = { name: 'Red', hex: '#aa3333' }, base: BallDesign = { title: 'Test ball', threadId: 'thread-10_1.5mm', diameterCm: 8.5, order: 6, construction: 'one-piece', idea: 'web', color: { name: 'White', hex: '#ffffff' } };
const plans = new Map<string, BallPlan>();
/** A ball of the new kind, worked out with the pencil once for all tests. */
const ball = (idea: Idea, more: Partial<BallDesign> = {}): BallPlan => { const d = { ...base, idea, construction: WAYS[idea][0], ...more }, id = JSON.stringify(d); return plans.get(id) ?? plans.set(id, sketchBall(d)).get(id)!; };
const graphOf = (p: BallPlan): Graph => { const c = compilePattern(p.text); expect(c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message)).toEqual([]); return c.pattern!.graph; };
const inRound = (g: Graph, r: number) => g.nodes.slice(g.rounds[r].first, g.rounds[r].last + 1).filter(stitchCounting);
type Round = ReturnType<typeof followed>[number];
/** Stitches side by side, no chains between them: how many in each group, from the first group on (one over the start of the round is one). */
function groups(r: Round): number[] {
  const out: number[] = []; let n = 0;
  for (const s of r.sts) { n++; if (s.ch) { out.push(n); n = 0; } }
  if (n) if (out.length) out[0] += n; else out.push(n);
  return out;
}
/** The groups of one repeat. */
const repeat = (p: BallPlan, r: Round) => { const g = groups(r); expect(g.length % p.design.order, `${p.design.idea} round ${r.n}`).toBe(0); return g.slice(0, g.length / p.design.order); };

/** Rounds of close stitches all round, by index: hoops and lines of snow, not the few stitches at the poles. */
const closed = (p: BallPlan, read: readonly Round[]) => read.flatMap((r, k) => (r.sts.length > 2 * p.design.order && r.sts.every((s) => !s.ch) ? [k] : []));
/** The rounds between the poles, without the first and the last few, where only single stitches are left. */
const open = (read: readonly Round[]) => read.filter((r) => r.sts.some((s) => s.ch));

describe('followed with a hook, without the compiler', () => {
  it('the reader finds what a person would stumble over', () => {
    const one = follow('mr, ch 3 (counts as dc), ch 2, (dc, ch 2) in ring x5, join', null);
    expect(one.sts).toHaveLength(6);
    const good = 'sl st in next ch-2 sp, ch 3 (counts as dc), dc in same sp, ch 1, *2 dc in next ch-2 sp, ch 1* x5, join';
    expect(miscount(follow(good, one), '(12 dc, 6 ch-1 sps)')).toBeNull();
    expect(miscount(follow(good, one), '(12 dc, 5 ch-1 sps)')).toMatch(/6 ch-1 loops, not 5/);
    expect(miscount(follow(good, one), '(10 dc, 6 ch-1 sps)')).toMatch(/12 stitches, not 10/);
    expect(() => follow(good.replace('x5', 'x6'), one)).toThrow(/nothing is left/);
    expect(() => follow(good.replace('x5', 'x4'), one)).toThrow(/left over/);
    expect(() => follow(good.replace('next ch-2 sp, ch 1*', 'next ch-3 sp, ch 1*'), one)).toThrow(/2 chains, not 3/);
    expect(() => follow('ch 3 (counts as dc), *dc in next st* x5, join', one)).toThrow(/ch-2 loop is in the way/);
  });
  for (const idea of NEW) it(idea, () => {
    let made = 0;
    for (let form = 0; form < (FORMS[idea]?.length ?? 1); form++) for (const [diameterCm, order] of [[6.5, 6], [8, 9], [9.5, 7]]) {
      const p = ball(idea, { form, diameterCm, order, second: RED }), name = `${idea} ${form} ${diameterCm} ${order}`, read = followed(p.text), g = graphOf(p);
      expect(read.length, name).toBe(p.rounds.length);
      // the same stitches in the same colours as the compiler makes of it
      read.forEach((r, k) => {
        const own = inRound(g, k);
        expect(r.sts.length, `${name} round ${k + 1}`).toBe(own.length);
        expect(r.sts.map((s) => s.colour).join(''), `${name} round ${k + 1}`).toBe(own.map((n) => colorOf(g, n.id)).join(''));
      });
      made++;
    }
    expect(made).toBeGreaterThan(2);
  });
  it('the designs shown, too', () => {
    for (const s of BALL_STYLES) if ((NEW as readonly Idea[]).includes(s.design.idea)) expect(() => followed(sketchBall(s.design).text), s.id).not.toThrow();
  });
});

describe('a web', () => {
  it('its spokes run on from pole to pole; new ones begin in the middle of a loop', () => {
    for (const [diameterCm, order] of [[6.5, 7], [8, 9], [9.5, 10]]) {
      const p = ball('web', { diameterCm, order }), read = followed(p.text), g = graphOf(p);
      read.forEach((r, k) => {
        if (r.sts.some((s) => s.ch)) expect(groups(r).every((n) => n === 1), `round ${r.n}`).toBe(true);
        if (k && k < read.length - 1) { const of = r.sts.length / read[k - 1].sts.length; expect([0.5, 1, 2], `round ${r.n}`).toContain(of); }
        // straight threads: as long everywhere in a round, and none that hangs off
        const long = r.sts.map((s) => s.ch); expect(Math.max(...long) - Math.min(...long), `round ${r.n}`).toBeLessThanOrEqual(1); expect(Math.max(...long)).toBeLessThanOrEqual(9);
        // a stitch stands on the spoke below, or in a loop where a spoke begins
        if (k) expect(inRound(g, k).filter((n) => n.into.some((a) => 'space' in a)).length, `round ${r.n}`).toBe(Math.max(0, r.sts.length - read[k - 1].sts.length));
      });
      expect(Math.max(...read.map((r) => r.sts.length))).toBe(2 * order);
    }
  });
  it('dew: a puff on every spoke, every second or third round, and those rounds in the second colour', () => {
    const read = followed(ball('web', { form: 1, order: 8, second: RED }).text), wet = read.filter((r) => r.sts.some((s) => s.type === 'puff'));
    expect(wet.length).toBeGreaterThan(6);
    for (const r of wet) expect(r.sts.every((s) => s.type === 'puff'), `round ${r.n}`).toBe(true);
    const by = wet.slice(1).map((r, k) => r.n - wet[k].n); expect(new Set(by).size).toBe(1); expect([2, 3]).toContain(by[0]);
    for (const r of read) expect(new Set(r.sts.map((s) => s.colour)), `round ${r.n}`).toEqual(new Set([wet.includes(r) ? 'B' : 'A']));
  });
});

describe('petals and diamonds', () => {
  it('lotus: a flower from each pole, each past the middle, one between the petals of the other', () => {
    for (const form of [0, 1]) {
      const p = ball('lotus', { form, diameterCm: 9 }), rows = open(followed(p.text)).map((r) => repeat(p, r)), N = rows.length, upper = rows.map((r) => r[0]), lower = rows.map((r) => r[1] ?? 0);
      const mid = Math.floor(N / 2), widest = (xs: number[]) => xs.indexOf(Math.max(...xs));
      for (const xs of [upper, lower]) expect(xs[mid], `form ${form}`).toBeGreaterThan(2);
      expect(widest(upper)).toBeLessThan(mid); expect(widest(lower)).toBeGreaterThan(mid);
      // they grow to their widest and run out to a single stitch before the other pole
      upper.forEach((n, k) => { if (k && k <= widest(upper)) expect(n).toBeGreaterThanOrEqual(upper[k - 1]); else if (k) expect(n).toBeLessThanOrEqual(upper[k - 1]); });
      expect(upper.slice(-Math.floor(N / 5)).every((n) => n === 1)).toBe(true); expect(lower.slice(0, Math.floor(N / 5)).every((n) => n <= 1)).toBe(true);
    }
  });
  it('argyle: diamonds in rows; where one row is widest the next has come to a point', () => {
    for (const [form, order] of [[0, 6], [1, 8]]) {
      const p = ball('argyle', { form, order, diameterCm: 9 }), rows = open(followed(p.text)).map((r) => repeat(p, r)), wide = [0, 1].map((q) => rows.map((r) => r[q] ?? 0));
      // the middle of every stretch of rounds that is wider than the rounds before and after it
      const tops = (xs: number[]) => { const out: number[] = []; for (let k = 0; k < xs.length;) { let z = k; while (xs[z + 1] === xs[k]) z++; if (xs[k] > 4 && xs[k] > (xs[k - 1] ?? 0) && xs[k] > (xs[z + 1] ?? 0)) out.push(Math.floor((k + z) / 2)); k = z + 1; } return out; };
      const all = [0, 1].flatMap((q) => tops(wide[q]).map((k) => ({ q, k }))).sort((a, b) => a.k - b.k);
      expect(all.length, `form ${form}`).toBeGreaterThanOrEqual(3);
      all.forEach((t, i) => { expect(wide[1 - t.q][t.k], `round ${t.k + 1}`).toBeLessThanOrEqual(3); if (i) expect(t.q, `diamond ${i}`).toBe(1 - all[i - 1].q); });
    }
  });
  it('their edges are sharp: a figure grows in the stitches at its edge and shrinks by stitches taken together, not in the loops beside it', () => {
    for (const [idea, form] of [['lotus', 0], ['lotus', 1], ['argyle', 0], ['argyle', 1]] as const) {
      const p = ball(idea, { form, diameterCm: 9 }), g = graphOf(p), read = followed(p.text); let taken = 0;
      for (let k = 4; k < read.length - 1; k++) {
        const own = inRound(g, k), loose = own.filter((n) => n.into.some((a) => 'space' in a)).length;
        // (the second figure of a repeat begins in a loop, with three stitches at most)
        if (loose) { expect(read[k].sts.length - read[k - 1].sts.length, `${idea} ${form} round ${k + 1}`).toBeGreaterThanOrEqual(loose); expect(loose / p.design.order).toBeLessThanOrEqual(3); }
        taken += own.filter((n) => n.into.length > 1).length;
      }
      expect(taken, `${idea} ${form}`).toBeGreaterThanOrEqual(8 * p.design.order);
    }
  });
  it('chequers: a block over every hole', () => {
    const p = ball('chequers', { order: 7 }), rows = open(followed(p.text)).map((r) => repeat(p, r)).slice(4, -4), at = rows.map((r) => (r[0] > 1 && (r[1] ?? 1) === 1 ? 0 : r[0] === 1 && r[1] > 1 ? 1 : -1));
    expect(at).not.toContain(-1);
    const runs = at.reduce<number[]>((out, x, k) => { if (k && x === at[k - 1]) out[out.length - 1]++; else out.push(1); return out; }, []);
    expect(runs.length).toBeGreaterThanOrEqual(4);
    for (const n of runs.slice(1, -1)) { expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(6); }
  });
});

describe('pictures', () => {
  it('belt: the picture can be read back from the stitches, between two close hoops', () => {
    for (let form = 0; form < PICTURES.length; form++) for (const [diameterCm, order] of [[6.5, 9], [8, 6], [9.5, 6]]) {
      const p = ball('belt', { form, diameterCm, order }), read = followed(p.text), name = `${form} ${diameterCm} ${order}`;
      const hoops = closed(p, read);
      expect(hoops, name).toHaveLength(2);
      // the groups of each round of the belt without the spoke that every repeat begins with
      const seen = read.slice(hoops[0] + 1, hoops[1]).map((r) => { const g = repeat(p, r); expect(g[0], name).toBe(1); return g.slice(1).join(' '); });
      // (single stitches are left out: uprights stand beside the narrow rows)
      const bare = (x: string) => x.split(' ').filter((n) => n !== '1').join(' '), drawn = PICTURES[form].map((pic) => pic.map((row) => bare(row.trim().split(/ +/).map((x) => x.length).join(' '))));
      expect(drawn.some((want) => [0, 1].some((air) => want.every((x, k) => seen[k + air] !== undefined && bare(seen[k + air]) === x))), `${name}: ${seen.join(' / ')}`).toBe(true);
    }
  });
  it('firs: shells that grow wider down the tree, each in the middle stitch of the one above', () => {
    for (const [diameterCm, order] of [[7, 7], [9, 8], [9.5, 10]]) {
      const p = ball('firs', { diameterCm, order }), g = graphOf(p), read = followed(p.text), boughs: number[] = [];
      read.forEach((r, k) => {
        if (!k || !r.sts.some((s) => s.ch)) return; // the ring, a line of snow
        const into = new Map<string, number[]>(); inRound(g, k).forEach((n) => { const a = n.into[0]; const id = 'node' in a ? `n${a.node}` : `s${a.space}`; into.set(id, [...(into.get(id) ?? []), n.id]); });
        const shells = [...into].filter(([, xs]) => xs.length > 2);
        if (!shells.length) return;
        expect(shells, `round ${r.n}`).toHaveLength(order);
        for (const [id] of shells) {
          if (id[0] !== 'n') { expect(boughs, `round ${r.n}`).toEqual([]); continue; } // the first one may stand in a loop
          // as many stitches of the shell above on either side of the one it stands in
          const foot = +id.slice(1), above = inRound(g, k - 1).filter((n) => { const f = g.nodes[foot].into[0]; return JSON.stringify(n.into[0]) === JSON.stringify(f); }).map((n) => n.id);
          expect(above[(above.length - 1) / 2], `round ${r.n}`).toBe(foot);
        }
        boughs.push(shells[0][1].length);
      });
      expect(boughs.length).toBeGreaterThanOrEqual(6);
      boughs.forEach((n, k) => { if (k) expect(n).toBeGreaterThanOrEqual(boughs[k - 1]); });
      expect(boughs[boughs.length - 1]).toBeGreaterThanOrEqual(5);
    }
  });
  it('icicles: a close cap, then long and short ones, a drop at every tip', () => {
    const p = ball('icicles', { order: 7, diameterCm: 8 }), read = followed(p.text), rows = open(read).map((r) => repeat(p, r)), tip = [0, 1].map((q) => { let k = rows.length - 1; while ((rows[k][q] ?? 1) < 2) k--; return k; });
    expect(tip[0] - tip[1]).toBeGreaterThanOrEqual(3);
    p.rounds.slice(3, 7).forEach((r) => expect(r.tier.spots.reduce((n, x) => n + (x.e.kind === 'st' ? x.w : 0), 0) / r.tier.arc, `round ${r.n}`).toBeGreaterThan(0.62));
    // one puff to a repeat in the round below each tip, and nowhere else
    const drops = read.map((r) => r.sts.filter((s) => s.type === 'puff').length);
    expect(drops.filter((n) => n)).toEqual([7, 7]);
    // (an icicle ends in a single stitch or a few)
    const at = drops.flatMap((n, k) => (n ? [k] : [])).reverse();
    tip.forEach((k, q) => { expect(at[q]).toBeGreaterThan(k); expect(at[q]).toBeLessThanOrEqual(k + 6); });
  });
});

describe('stripes in two colours', () => {
  /** Which way the first colour's stripes go from round to round on the settled ball, degrees round the pole; + is the way the work goes. */
  const drift = (p: BallPlan): number[] => {
    const pat = compilePattern(p.text).pattern!, g = pat.graph, set = paramsFor(pat), job = setupBall(buildNetwork(g, set, simConfig), simConfig, { thread: diameterFor(categoryKey(set.yarn_weight)) }), m = p.design.order;
    job.run(); const X = job.positions();
    const phase = g.rounds.map((_, r) => { let c = 0, s = 0; for (const n of inRound(g, r)) if (colorOf(g, n.id) === 'A') { const a = m * Math.atan2(X[3 * n.id + 1], X[3 * n.id]); c += Math.cos(a); s += Math.sin(a); } return Math.atan2(s, c); });
    return phase.slice(1).map((a, k) => { const d = a - phase[k]; return ((d - 2 * Math.PI * Math.round(d / (2 * Math.PI))) * 180) / (Math.PI * m); }).slice(4, -5);
  };
  it('as many of one colour as of the other, side by side, as wide as each other', () => {
    for (const form of [0, 1, 2]) for (const order of [6, 8]) {
      const p = ball('stripes', { form, order, second: RED });
      for (const r of followed(p.text).slice(0, -1)) {
        const g = groups(r); expect(g, `form ${form} round ${r.n}`).toHaveLength(2 * order);
        expect(Math.max(...g) - Math.min(...g), `form ${form} round ${r.n}`).toBe(0);
        const line = r.sts.map((s) => s.colour).join(''); expect(line.replace(/(.)\1*/g, '$1').replace(/^(.)(.*)\1$/, '$1$2'), `form ${form} round ${r.n}`).toMatch(new RegExp(`^(AB|BA){${order}}$`));
      }
      expect(p.secondM! / p.threadM).toBeGreaterThan(0.45); expect(p.secondM! / p.threadM).toBeLessThan(0.55);
    }
  });
  it('no stripe changes its colour on the way: a stitch over a stitch is in the same one', () => {
    for (const form of [0, 1, 2]) for (const [order, diameterCm] of [[6, 8], [7, 8.5], [8, 9.5]]) {
      const g = graphOf(ball('stripes', { form, order, diameterCm, second: RED })); let over = 0;
      for (let r = 1; r < g.rounds.length - 1; r++) for (const n of inRound(g, r)) for (const a of n.into) if ('node' in a) { over++; expect(colorOf(g, n.id), `form ${form}, ${order} repeats, round ${r + 1}`).toBe(colorOf(g, a.node)); }
      expect(over).toBeGreaterThan(500);
      // where a stripe is one stitch wide it goes on in the loop beside it, the same way for all: nowhere two stitches of a colour in loops side by side
      for (let r = 1; r < 4; r++) { const own = inRound(g, r); own.forEach((n, k) => { const a = n.into[0], q = own[(k + 1) % own.length].into[0]; if ('space' in a && 'space' in q && a.space !== q.space) expect(colorOf(g, n.id), `form ${form} round ${r + 1}`).not.toBe(colorOf(g, own[(k + 1) % own.length].id)); }); }
    }
  });
  it('they wind one way, go straight, or go to and fro', () => {
    const [wind, straight, zigzag] = [0, 1, 2].map((form) => drift(ball('stripes', { form, order: 6, second: RED }))), sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
    expect(Math.abs(sum(wind))).toBeGreaterThan(40); expect(wind.filter((x) => x * sum(wind) > 0).length / wind.length).toBeGreaterThan(0.85);
    expect(Math.abs(sum(straight))).toBeLessThan(12);
    const ways = zigzag.filter((x) => Math.abs(x) > 1.5).map((x) => Math.sign(x)), turns = ways.filter((x, k) => k && x !== ways[k - 1]).length;
    expect(turns).toBeGreaterThanOrEqual(2); expect(turns).toBeLessThanOrEqual(6);
    expect(sum(zigzag.map(Math.abs))).toBeGreaterThan(30);
  });
});

describe('puffs', () => {
  it('berries: nothing but puffs, each in a gap, up to the loops of the join', () => {
    for (const form of [0, 1]) for (const order of [7, 9]) {
      const p = ball('berries', { form, order, diameterCm: 7.5 }), g = graphOf(p), read = followed(p.text), kind = form ? /-dc cl$|^dc$/ : /^puff$/;
      for (let k = 2; k < read.length - 1; k++) { expect(read[k].sts.every((s) => kind.test(s.type)), `round ${k + 1}`).toBe(true); expect(inRound(g, k).every((n) => n.into.every((a) => 'space' in a)), `round ${k + 1}`).toBe(true); }
      // close together round the middle
      expect(Math.max(...read[read.length - 2].sts.map((s) => s.ch))).toBeLessThanOrEqual(3);
    }
  });
  it('ropes: two puffs side by side, one stitch further on in every round', () => {
    for (const form of [0, 1]) {
      const p = ball('ropes', { form, order: 7, diameterCm: 8.5 }), read = followed(p.text), at = read.flatMap((r, k) => (r.sts.length === 28 ? [k] : []));
      expect(at.length).toBeGreaterThan(15);
      for (const k of at) { expect(read[k].sts.every((s) => s.type === 'puff'), `round ${k + 1}`).toBe(true); expect(groups(read[k]).every((n) => n === 2), `round ${k + 1}`).toBe(true); }
      // the new puff goes into the loop behind the rope, or into the one before it
      const g = graphOf(p), way = at.slice(1).map((k) => { const own = inRound(g, k), i = own.findIndex((_, q) => !read[k].sts[(q + own.length - 1) % own.length].ch); return 'space' in own[i].into[0] ? 1 : -1; });
      const turns = way.filter((x, k) => k && x !== way[k - 1]).length;
      if (form) expect(turns).toBeGreaterThanOrEqual(2); else expect(turns).toBe(0);
    }
  });
});

describe('a second colour', () => {
  it('is written as the notation writes it, with a hint and its share of the thread', () => {
    const p = ball('scales', { construction: 'one-piece', order: 10, second: RED }), one = ball('scales', { construction: 'one-piece', order: 10 });
    expect(p.text).toMatch(/^colors: A White #ffffff; B Red #aa3333$/m);
    expect(p.text).toMatch(/^# Two colours: \(A\) or \(B\) after the number of a round/m);
    expect(p.text).toContain(`, ${Math.ceil(p.secondM!)} m of it in colour B.`);
    // rows of fans by turns, and the stitches are the same as in one colour
    const own = graphOf(p).rounds.map((r) => colorOf(graphOf(p), r.first)).slice(0, -1);
    own.forEach((c, k) => expect(c, `round ${k + 1}`).toBe(k % 2 ? 'B' : 'A'));
    const bare = (t: string) => t.split('\n').filter((l) => /^Rnd/.test(l)).map((l) => l.replace(/ \([AB]\):/, ':'));
    expect(bare(p.text)).toEqual(bare(one.text));
    expect(one.text).not.toMatch(/Two colours|; B |\(B\)|change to/);
  });
  it('a letter stands wherever the colour in hand is another', () => {
    for (const idea of TWO_COLOURS) {
      const p = ball(idea, { order: 6, second: RED, form: idea === 'web' ? 1 : 0 }), lines = p.text.split('\n').filter((l) => /^Rnd/.test(l)); let hand = 'A', seen = 0;
      for (const l of lines) { const letter = /^Rnd \d+ \(([AB])\)/.exec(l)?.[1], first = /^Rnd 1 /.test(l); if (letter && !first) { expect(letter, l.slice(0, 40)).not.toBe(hand); seen++; } if (letter) hand = letter; const last = [...l.matchAll(/change to ([AB])/g)].pop(); if (last) hand = last[1]; }
      expect(seen, idea).toBeGreaterThan(0);
    }
  });
  it('is left out where an idea has no use for it', () => {
    for (const idea of ['lotus', 'argyle', 'chequers', 'icicles', 'ropes'] as const) { expect(TWO_COLOURS).not.toContain(idea); expect(ball(idea, { second: RED }).text).toBe(ball(idea).text); }
  });
  it('belt and firs: the whole belt, and all but the snow', () => {
    const one = ball('belt', { second: RED }), belt = followed(one.text), hoops = closed(one, belt);
    belt.forEach((r, k) => expect(r.hand, `round ${r.n}`).toBe(k >= hoops[0] && k <= hoops[1] ? 'B' : 'A'));
    const two = ball('firs', { diameterCm: 9, order: 8, second: RED }), wood = followed(two.text), snow = closed(two, wood)[0];
    wood.forEach((r, k) => expect(r.hand, `round ${r.n}`).toBe(k < snow ? 'B' : 'A'));
  });
});

describe('surprise me, with the second set', () => {
  const drawn = Array.from({ length: 300 }, (_, k) => drawBall(randomOf(k + 1), k + 1));
  it('stripes always have two colours, the other ideas that can sometimes, the rest never; a light one and a dark one', () => {
    const light = (hex: string) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.3 * v[0] + 0.6 * v[1] + 0.1 * v[2]; };
    for (const d of drawn) {
      if (d.idea === 'stripes') expect(d.second, `seed ${d.seed}`).toBeDefined();
      if (!TWO_COLOURS.includes(d.idea)) expect(d.second, `seed ${d.seed}`).toBeUndefined();
      if (d.second) expect(Math.abs(light(d.second.hex) - light(d.color.hex)), `${d.color.name} and ${d.second.name}`).toBeGreaterThan(60);
    }
    const others = drawn.filter((d) => d.idea !== 'stripes' && TWO_COLOURS.includes(d.idea)), two = others.filter((d) => d.second).length;
    expect(two).toBeGreaterThan(0.2 * others.length); expect(two).toBeLessThan(0.7 * others.length);
  });
  it('keeps a second colour that is settled', () => {
    expect(drawBall(randomOf(4), 4, { idea: 'stripes', second: RED }).second).toEqual(RED);
    // and draws a light one to a dark one the person has chosen
    for (let k = 1; k < 20; k++) expect(['White', 'Ecru', 'Ice blue', 'Old gold', 'Silver grey', 'Pine', 'Plum', 'Holly red'].indexOf(drawBall(randomOf(k), k, { idea: 'stripes', color: { name: 'Night', hex: '#101020' } }).second!.name)).toBeGreaterThanOrEqual(0);
  });
  it('what cannot be is said, not drawn badly', () => {
    expect(() => planBall({ ...base, idea: 'web', construction: 'spiral', order: 16 })).toThrow(BallError);
    expect(() => planBall({ ...base, idea: 'berries', construction: 'one-piece' })).toThrow(/not made that way/);
  });
});
