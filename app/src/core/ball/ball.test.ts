import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { stitchCounting, type Graph, type Pattern } from '../graph';
import { paramsFor, simConfig, stitchParam } from '../params';
import { buildNetwork } from '../sim/network';
import { setupBall } from '../sim/onBall';
import { categoryKey, diameterFor } from '../yarn';
import { ballFaults, BALL_STYLES, ballStyle, BallError, FORMS, IDEAS, planBall, RIBBON_TURNS, sketchBall, tautOver, WAYS, type BallDesign, type BallPlan } from './index';
import { dip, lay } from './model';
import { bandEvery, short } from './spiral';
import { loopsToPass } from './text';
import { ch, each, inSp, st } from './weave';
import { paramSetById } from '../params';

const T10 = 'thread-10_1.5mm';
const base: BallDesign = { title: 'Test ball', threadId: T10, diameterCm: 8, order: 6, construction: 'halves', idea: 'star', color: { name: 'White', hex: '#ffffff' } };
/** The designs tried on their balloons, once for all tests. */
const tried = new Map<string, BallPlan>(), styled = (id: string): BallPlan => tried.get(id) ?? (tried.set(id, planBall(ballStyle(id)!.design)), tried.get(id)!);
const compiled = (p: BallPlan, name = ''): Pattern => {
  const c = compilePattern(p.text);
  expect(c.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.piece ?? ''} ${d.message}`), name).toEqual([]);
  return c.pattern!;
};
/** The written pattern put on a balloon here, without a look at what the plan says of it: its size, and the rounds that lie badly. */
const worn = (p: BallPlan) => {
  const pat = compiled(p), set = paramsFor(pat), job = setupBall(buildNetwork(pat.graph, set, simConfig), simConfig, { thread: diameterFor(categoryKey(set.yarn_weight)) });
  job.run();
  const r = job.report()!, own = (xs: number[]) => [...new Set(xs.map((k) => (k % p.rounds.length) + 1))].sort((a, b) => a - b);
  return { cm: r.diameter / 10, narrow: own(r.narrow), full: own(r.full), at: job.positions(), pat };
};
const nodes = (g: Graph, r: number) => g.nodes.slice(g.rounds[r].first, g.rounds[r].last + 1);
/** Width of a round laid straight, from the compiled stitches: every stitch and every chain of a loop. */
const widthOf = (p: Pattern, r: number) => {
  const g = p.graph, set = paramsFor(p), loose = new Set(g.spaces.filter((s) => s.round === r && s.kind === 'chsp').flatMap((s) => s.chains));
  return nodes(g, r).reduce((n, x) => n + (stitchCounting(x) ? stitchParam(set, x.countsAs ?? x.type).width : loose.has(x.id) ? stitchParam(set, 'ch').width : 0), 0);
};

it('the designer settles a ball with the fast loop and the view without it: the same size and the same stretch, to the last digit', () => {
  const p = styled('mistletoe'), set = p.params, job = setupBall(buildNetwork(compiled(p).graph, set, simConfig), simConfig, { thread: diameterFor(categoryKey(set.yarn_weight)) }); job.run(); const r = job.report()!;
  expect([p.finishedCm, p.balloon!.fromCm, p.balloon!.toCm, p.balloon!.worst]).toEqual([r.diameter / 10, r.from / 10, r.to! / 10, r.pull.worst.stretch]); expect(p.balloon!.stretch).toEqual(r.pull.rounds.slice(0, p.rounds.length).map((x) => x.stretch));
});

describe('every design', () => {
  it('there are at least eight, no two alike, in all three constructions', () => {
    expect(BALL_STYLES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(BALL_STYLES.map((s) => styled(s.id).text.replace(/^(title|colors|notes):.*$/gm, ''))).size).toBe(BALL_STYLES.length);
    expect(new Set(BALL_STYLES.map((s) => s.design.construction))).toEqual(new Set(['halves', 'one-piece', 'spiral']));
    expect(new Set(BALL_STYLES.map((s) => s.design.idea)).size).toBeGreaterThanOrEqual(8);
  });

  for (const s of BALL_STYLES) it(s.label, () => {
    const p = styled(s.id), pat = compiled(p, s.id), g = pat.graph, per = p.rounds.length, R = (5 * p.finishedCm) / tautOver(s.design.idea);
    expect(ballFaults(p)).toEqual([]);
    expect(p.warnings).toEqual([]);
    // on the balloon that it fits: the size asked for, no round too narrow or too full, none slack or pulled hard
    expect(Math.abs(p.finishedCm / s.design.diameterCm - 1), `${p.finishedCm} cm`).toBeLessThan(0.03);
    expect(p.balloon).toMatchObject({ narrow: [], full: [] });
    const w = worn(p);
    expect(p.finishedCm, 'the size on the balloon').toBeCloseTo(w.cm, 2);
    expect([w.narrow, w.full]).toEqual([[], []]);
    expect(p.balloon!.fromCm).toBeLessThan(p.finishedCm); expect(p.balloon!.toCm).toBeGreaterThan(p.finishedCm);
    p.balloon!.stretch.forEach((x, k) => { if (k > 2 && k < per - 3) { expect(x, `${s.id} round ${k + 1}`).toBeGreaterThan(-0.03); expect(x, `${s.id} round ${k + 1}`).toBeLessThan(0.08); } });
    expect(p.stitches).toBe(g.nodes.length);
    // rounds, counts and widths as planned, read off the compiled stitches; and as wide as the ball there
    expect(g.rounds.length).toBe(s.design.construction === 'halves' ? 2 * per : per);
    p.rounds.forEach((r, k) => {
      expect(nodes(g, k).filter(stitchCounting).length, `${s.id} round ${r.n}`).toBe(r.count);
      const wide = widthOf(pat, k), room = 2 * Math.PI * R * Math.sin(r.tier.s / R);
      if (Math.sin(r.tier.s / R) < 0.35) return; // within 20 degrees of a pole a stitch more or less is much
      expect(wide / room, `${s.id} round ${r.n} at ${r.tier.s.toFixed(1)} mm`).toBeGreaterThan(0.85);
      expect(wide / room, `${s.id} round ${r.n} at ${r.tier.s.toFixed(1)} mm`).toBeLessThan(1.65);
    });
    // the rounds go all the way: a half to the equator, a whole ball to the other pole
    const end = p.rounds[per - 1].tier.s / (Math.PI * R);
    if (s.design.construction === 'halves') { expect(end).toBeGreaterThan(0.4); expect(end).toBeLessThan(0.5); } else { expect(end).toBeGreaterThan(0.94); expect(end).toBeLessThan(1.03); }
  });
});

describe('two halves', () => {
  const halves = BALL_STYLES.filter((s) => s.design.construction === 'halves');
  it('every loop of the first half is caught once, going backwards round it', () => {
    for (const s of halves) {
      const g = compiled(styled(s.id)).graph, [A, B] = g.pieces!, own = g.spaces.filter((x) => x.round === A.lastRound && x.kind === 'chsp').map((x) => x.id);
      const met = nodes(g, B.lastRound).flatMap((n) => n.into).flatMap((a) => ('space' in a && own.includes(a.space) ? [own.indexOf(a.space)] : []));
      expect([...met].sort((x, y) => x - y), s.id).toEqual(own.map((_, i) => i));
      met.forEach((i, k) => { if (k) expect(i, s.id).toBe((met[k - 1] + own.length - 1) % own.length); });
      // joined in the middle of the loop, as many chains on either side
      for (const x of own) expect(g.spaces[x].chains.length % 2, s.id).toBe(1);
    }
  });
  it('the second half is turned until the two mirror each other', () => {
    // a design whose loops are not all alike: the loops over the blocks meet the loops over the blocks
    const p = styled('first-frost'), last = p.rounds[p.rounds.length - 1].tier, xs = last.spots.filter((x) => x.e.kind === 'sp').map((x) => x.x);
    const pass = loopsToPass(p), M = xs.length, near = (a: number) => Math.abs(a - Math.round(a));
    // the block between the star's points lies at 0: loop k of the second half meets loop -pass - k of the first
    for (let k = 0; k < M; k++) expect(near(xs[k] + xs[(((-pass - k) % M) + M) % M]), `loop ${k}`).toBeLessThan(0.05);
    expect(p.text).toContain(pass ? `sk ${pass === 1 ? '' : `${pass} `}corresponding ch-` : 'piece Second half');
  });
  it('the picture of the joining is in words too', () => {
    const t = sketchBall(base).text;
    expect(t).toMatch(/Hold the two halves with their wrong sides together/);
    expect(t).toMatch(/met backwards/);
  });
});

describe('a swirl', () => {
  /**
   * How steeply the bands wind on the settled ball, round by round, in degrees from the line pole to pole. A round of m bands alike
   * has a phase, the angle of the sum of e^(i·m·azimuth) over its dc: divided by m it says where the bands stand.
   */
  const winding = (p: BallPlan) => {
    const { at, pat } = worn(p), g = pat.graph, m = p.design.order;
    const round = g.rounds.map((_, r) => { const dc = nodes(g, r).filter((n) => stitchCounting(n) && (n.countsAs ?? n.type) === 'dc').map((n) => { const [x, y, z] = [0, 1, 2].map((d) => at[3 * n.id + d]); return { az: Math.atan2(y, x), lat: Math.acos(z / Math.hypot(x, y, z)) }; }); return { phase: Math.atan2(dc.reduce((s, q) => s + Math.sin(m * q.az), 0), dc.reduce((s, q) => s + Math.cos(m * q.az), 0)), lat: dc.reduce((s, q) => s + q.lat, 0) / dc.length }; });
    return round.slice(1).map((b, k) => { const a = round[k], d = b.phase - a.phase, turn = (d - 2 * Math.PI * Math.round(d / (2 * Math.PI))) / m, lat = (a.lat + b.lat) / 2; return { lat: (180 * lat) / Math.PI, deg: (180 * Math.atan2(turn * Math.sin(lat), b.lat - a.lat)) / Math.PI }; });
  };
  it('slow eddy: the bands slant one way from pole to pole, never standing still', () => {
    const w = winding(styled('slow-eddy')).filter((x) => x.lat > 40 && x.lat < 150), way = Math.sign(w[3].deg);
    expect(w.length).toBeGreaterThan(12);
    for (const x of w) { expect(way * x.deg, `at ${x.lat.toFixed(0)} degrees`).toBeGreaterThan(33); expect(way * x.deg, `at ${x.lat.toFixed(0)} degrees`).toBeLessThan(65); }
    // more net than band, or the slant is not seen
    for (const r of styled('slow-eddy').rounds.slice(5, -5)) expect(r.tier.spots.reduce((n, x) => n + (x.e.kind === 'st' && x.e.type === 'dc' ? x.w : 0), 0) / r.tier.width, `round ${r.n}`).toBeLessThan(0.5);
  });
  it('bands that go straight up are told from it', () => {
    for (const x of winding(styled('paper-lantern')).filter((q) => q.lat > 40 && q.lat < 150)) expect(Math.abs(x.deg)).toBeLessThan(25);
  });
});

describe('one unbroken spiral', () => {
  const turns = (p: BallPlan) => p.rounds.map((r) => r.tier.spots.filter((x) => x.e.kind === 'sp').map((x) => (x.e as { len: number }).len));
  it('has no joins and no slip stitches, and says so', () => {
    for (const id of ['one-thread', 'winding-ribbon']) {
      const p = styled(id), g = compiled(p).graph;
      expect(g.nodes.filter((n) => n.type === 'slst')).toEqual([]);
      expect(g.rounds.every((r) => !r.joined)).toBe(true);
      expect(p.text).toContain('Work round and round without joining. The numbers only count the turns; keep a marker in the first stitch.');
      expect(p.text).not.toMatch(/join, |turn;/);
    }
  });
  it('a plain net: loops change by one chain at a time, up to the middle and down again, never at the marker', () => {
    for (const order of [15, 18, 20]) for (const diameterCm of [6.5, 8, 10]) {
      const p = sketchBall({ ...base, idea: 'net', construction: 'spiral', order, diameterCm }), t = turns(p), all = t.flat(), most = Math.max(...all);
      for (let k = 1; k < all.length; k++) expect(Math.abs(all[k] - all[k - 1]), `${order} ${diameterCm} loop ${k}`).toBeLessThanOrEqual(1);
      const top = all.indexOf(most), end = all.lastIndexOf(most);
      expect(all.every((c, k) => k === 0 || (k <= top ? c >= all[k - 1] : k <= end ? c === most : c <= all[k - 1]))).toBe(true);
      t.forEach((c, r) => { if (r > 1 && c.length) expect(c.slice(0, 3).concat(t[r - 1].slice(-1)).every((x) => x === c[0]), `turn ${r + 1}`).toBe(true); });
    }
  });
  it('a band comes one loop earlier every turn, right beside the group below', () => {
    for (const order of RIBBON_TURNS) for (const form of [0, 1]) {
      const p = sketchBall({ ...base, idea: 'ribbon', construction: 'spiral', order, form }), every = bandEvery(order), g = compiled(p).graph, tall = form ? 5 : 3;
      const size = g.rounds.map((_, r) => { const seen = new Map<number, number>(); for (const n of nodes(g, r)) for (const a of n.into) if ('space' in a) seen.set(a.space, (seen.get(a.space) ?? 0) + 1); return [...seen.values()]; }), name = `${order} ${form}`;
      const at = size.map((x) => x.flatMap((n, k) => (n > 1 ? [k] : []))), has = at.flatMap((x, r) => (r > 0 && x.length ? [r] : [])), [first, last] = [has[0], has[has.length - 1]];
      let moved = 0;
      for (let r = first; r < last - 1; r++) for (const k of at[r]) if (k > 0) { expect(at[r + 1], `turn ${r + 1} of ${name}`).toContain(k - 1); moved++; }
      expect(moved).toBeGreaterThan(20);
      // it grows out of the net and runs out into it: 2 dc, one more after the other, full in the middle, and back
      const along = size.slice(first, last + 1).flat().filter((n) => n > 1), top = along.indexOf(tall);
      expect([along[0], Math.max(...along), along[along.length - 1]], name).toEqual([2, tall, 2]);
      along.forEach((n, k) => { if (k) { const by = n - along[k - 1]; expect(k <= top ? by === 0 || by === 1 : by === 0 || by === -1, `${name} group ${k}: ${along[k - 1]} then ${n}`).toBe(true); } });
      expect(p.text).toContain(`Groups of dc begin in Rnd ${first + 1}: 2 dc at first, later ${tall},`);
      expect(order % every).toBe(1);
    }
    expect(() => sketchBall({ ...base, idea: 'ribbon', construction: 'spiral', order: 18 })).toThrow(/winds well in turns of/);
  });
  it('begins with stitches that grow and ends with stitches that shrink', () => {
    const p = styled('one-thread');
    expect(p.rounds[0].text).toMatch(/^mr, \(sc, hdc, 2 dc, \d+ tr\) in ring$/);
    expect(p.rounds[p.rounds.length - 1].text).toMatch(/^\*dc2tog\* x\d+, hdc2tog, sc2tog$/);
  });
  it('steps are written short, and say the same', () => {
    const s = (x: string) => x.split('');
    expect(short(s('aaaa'))).toBe('*a* x4');
    expect(short(s('baaabaaab'))).toBe('*b, [a] x3* x2, b');
    expect(short(s('aabccbccb'))).toBe('*a* x2, *b, [c] x2* x2, b');
    // written out again
    const open = (t: string): string => { let u = t; for (let k = 0; k < 9; k++) u = u.replace(/\[([^[\]*]*)\] x(\d+)/g, (_, b, n) => Array(+n).fill(b).join(', ')); return u.replace(/\*([^*]*)\* x(\d+)/g, (_, b, n) => Array(+n).fill(b).join(', ')); };
    for (const t of ['abababacacac', 'aabbaabbccaabb', 'xyzxyzxyzx', 'aaabaaabaaabaaac']) expect(open(short(s(t)))).toBe(s(t).join(', '));
  });
});

describe('any size, idea and way', () => {
  for (const idea of IDEAS) it(idea, () => {
    let made = 0, asked = 0;
    for (const construction of WAYS[idea]) for (const diameterCm of [6.5, 9.5]) for (const order of idea === 'ribbon' ? [16, 19] : idea === 'net' ? [14, 20] : [6, 9, 12]) for (let form = 0; form < (FORMS[idea]?.length ?? 1); form++) {
      asked++;
      let p: BallPlan;
      try { p = sketchBall({ ...base, idea, construction, diameterCm, order, form }); } catch (e) { expect(e).toBeInstanceOf(BallError); continue; }
      made++;
      const name = `${idea} ${construction} ${diameterCm} ${order} ${form}`;
      compiled(p, name);
      if (Math.abs(p.finishedCm / diameterCm - 1) > 0.05) expect(p.warnings.join(), name).toMatch(/comes out at about/);
      expect(p.warnings.some((w) => /unusual/.test(w)), name).toBe(construction !== 'spiral' && order === 9);
      expect(p.text, name).toContain(`about ${Math.round(p.finishedCm * 10) / 10} cm across`);
    }
    // narrow ideas do not fit into many repeats; most choices have to work
    expect(made / asked, `${idea}: ${made} of ${asked}`).toBeGreaterThan(idea === 'pineapple' ? 0.4 : 0.75);
  });

  it('the size said is the ball that the rounds just cover', () => {
    let off = 0;
    for (const s of BALL_STYLES) for (const diameterCm of [s.design.diameterCm, s.design.diameterCm + 0.7]) {
      const p = sketchBall({ ...s.design, diameterCm }), whole = s.design.construction !== 'halves', set = paramSetById(T10)!, high = (t: string) => set.stitches[t].height;
      const R = (5 * p.finishedCm) / tautOver(s.design.idea), g = { R, order: s.design.construction === 'spiral' ? 1 : s.design.order, params: set };
      let t: ReturnType<typeof lay> | null = null; for (const r of p.rounds) t = lay(g, t, r.ops);
      // the last loops hang to the equator; the last stitches of a whole ball are drawn together round the other pole
      const loops = t!.spots.filter((x) => x.e.kind === 'sp'), chains = t!.width - t!.spots.reduce((n, x) => n + (x.e.kind === 'st' ? x.w : 0), 0), room = t!.arc - (t!.width - chains);
      const end = whole ? t!.s : Math.max(...loops.map((x) => x.s + Math.sqrt(Math.max(0, (x.w / 2) ** 2 - ((room * x.w) / chains / 2) ** 2))));
      expect(Math.abs(end - (whole ? Math.PI * R : (Math.PI * R) / 2)), `${s.id} ${diameterCm}`).toBeLessThan(whole ? high('sc') : 0.4);
      off = Math.max(off, Math.abs(p.offPct));
    }
    expect(off).toBeGreaterThan(1); // not every size can be met, so the size said is not just the size asked
  });

  it('tried on: a round that does not lie well is named in the warnings, whatever the choices', () => {
    // twelve points on a small ball: more stitches than there is room for in one round, too few in another
    const p = planBall({ ...base, order: 12, diameterCm: 6.5 }, 2), w = worn(p);
    expect(w.narrow.length + w.full.length).toBeGreaterThan(0);
    expect([p.balloon!.narrow, p.balloon!.full].map((xs) => [...xs].sort((a, b) => a - b))).toEqual([w.narrow, w.full]);
    for (const [xs, words] of [[w.narrow, /pulled tight/], [w.full, /a little full/]] as const) {
      const line = p.warnings.find((x) => words.test(x));
      expect(!!line, String(words)).toBe(xs.length > 0);
      for (const n of xs) expect(line).toMatch(new RegExp(`\\b${n}\\b`));
    }
    expect(ballFaults(p).length).toBeGreaterThan(0);
  });

  it('tried on: other sizes come out at the size asked, and say so when a round does not lie well', () => {
    for (const [idea, construction, order, diameterCm] of [['star', 'one-piece', 6, 7], ['fans', 'one-piece', 8, 9], ['scales', 'halves', 10, 7], ['leaves', 'halves', 8, 9.5], ['wheel', 'halves', 12, 9.5], ['net', 'spiral', 16, 6.5]] as const) {
      const p = planBall({ ...base, idea, construction, order, diameterCm }), name = `${idea} ${construction}`;
      expect(Math.abs(p.offPct), `${name} ${p.finishedCm}`).toBeLessThan(4);
      expect(p.finishedCm, name).toBeCloseTo(worn(p).cm, 2);
      expect(p.warnings.some((w) => /pulled tight/.test(w)), name).toBe(p.balloon!.narrow.length > 0);
      expect(p.warnings.some((w) => /a little full/.test(w)), name).toBe(p.balloon!.full.length > 0);
      expect(p.text, name).toContain(`about ${Math.round(p.finishedCm * 10) / 10} cm across`);
      if (p.balloon!.toCm) expect(p.text, name).toContain(`not beyond ${Math.round(p.balloon!.toCm * 10) / 10} cm`);
      // the pencil alone is not far off
      expect(Math.abs(sketchBall(p.design).finishedCm / diameterCm - 1), name).toBeLessThan(0.05);
    }
  });

  it('says what cannot be', () => {
    const no = (d: Partial<BallDesign>) => () => planBall({ ...base, ...d });
    expect(no({ order: 5 })).toThrow(/6 to 12 repeats/);
    expect(no({ order: 13 })).toThrow(/6 to 12 repeats/);
    expect(no({ order: 6, idea: 'net', construction: 'spiral' })).toThrow(/A turn has 14 to 20 loops/);
    expect(no({ diameterCm: 3 })).toThrow(/5 to 12 cm/);
    expect(no({ diameterCm: NaN })).toThrow(/5 to 12 cm/);
    expect(no({ idea: 'pineapple', construction: 'one-piece' })).toThrow(/not made that way/);
    expect(no({ threadId: 'string' })).toThrow(/no stitch sizes/);
  });
});

describe('the written pattern', () => {
  it('has the size, the loop, the starching and the balloon warning, whatever the way', () => {
    for (const { id } of BALL_STYLES) {
      const p = styled(id), cm = Math.round(p.finishedCm * 10) / 10;
      expect(p.text).toMatch(/^# Hanging loop: .*ch 40/m);
      expect(p.text).toContain(`at about ${cm} cm across`);
      for (const step of [/stiffener/, /empty round balloon through one of the holes/, /Blow it up slowly/, /to dry/, /let the air out/]) expect(p.text).toMatch(step);
      expect(p.text).not.toMatch(/1tog|1-dc cl|x1\b|undefined|NaN/);
      expect(p.text.match(/^# Balloons are dangerous.*under 8.*$/gm)).toHaveLength(1);
      expect(p.text).toContain('Not a toy.');
      expect(p.threadM).toBeGreaterThan(10);
      expect(p.text).toContain(`About ${Math.ceil(p.threadM)} m of thread (an estimate)`);
    }
  });
  it('is the same ball in UK terms', () => {
    for (const s of BALL_STYLES) {
      const p = styled(s.id), uk = compilePattern(print(parse(p.text).ast, { terms: 'UK' })), bare = (x: Pattern) => x.graph.nodes.map(({ src: _, ...n }) => n);
      expect(uk.diagnostics.filter((d) => d.severity !== 'info'), s.id).toEqual([]);
      expect(bare(uk.pattern!), s.id).toEqual(bare(compiled(p)));
    }
  });
});

describe('laid on a ball, with a pencil', () => {
  const g = { R: 40, order: 6, params: paramSetById(T10)! };
  it('a loop hangs as deep as its length allows', () => {
    expect(dip(10, 6, 1)).toBeCloseTo(4, 9);       // 5, 3, 4
    expect(dip(10, 10, 1)).toBe(0);
    expect(dip(10, 12, 1)).toBe(0);                // pulled straight
    expect(dip(10, 6, 5)).toBeLessThan(dip(10, 6, 2));
  });
  it('a round reaches as far as the round below, its loops and its own height', () => {
    const one = lay(g, null, [{ k: 'into', place: { to: 'ring' }, items: [st('dc', 2)] }]);
    expect(one.s).toBeCloseTo(4.56, 9);
    expect(one.arc).toBeCloseTo((2 * Math.PI * 40 * Math.sin(4.56 / 40)) / 6, 9);
    expect(one.width).toBeCloseTo(4.8, 9);
    const two = lay(g, one, [each('dc', 2), ch(3)]), three = lay(g, two, [inSp(3, st('sc')), ch(5)]);
    expect(two.s).toBeCloseTo(9.12, 9);
    expect(three.s).toBeCloseTo(9.12 + dip(3 * 1.68, two.arc - 4.8, 1) + 2.28, 9);
    expect(() => lay(g, two, [inSp(5, st('sc'))])).toThrow(/no such place/);
  });
});
