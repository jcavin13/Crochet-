/** Pieces sewn together in the Stuffed view (physics.md 7.7): every edge on its surface, the two sides alike, nothing inside anything else. */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { ringsOf, roundStitches } from '../project/sewing';
import { buildNetwork } from './network';
import { puff } from './puff';
import { createSim } from './sim';
import { closedParts, setupStuffing } from './stuff';
import { isToy, setupToy } from './toy';

type V = [number, number, number];
const HEAD = 'title: T\nnotation: 2\nparams: dk-3_4.0mm\ncolors: A Honey #d59a58; K Black #2a2624\n\n';
const BODY = `piece Body:
Rnd 1 (A): mr, 6 sc in ring. (6)
Rnd 2: inc x6. (12)
Rnd 3: *sc, inc* x6. (18)
Rnd 4: *2 sc, inc* x6. (24)
Rnd 5: *3 sc, inc* x6. (30)
Rnd 6: *4 sc, inc* x6. (36)
Rnds 7-14: sc in each st around. (36)
Rnd 15: *4 sc, dec* x6. (30)
Rnd 16: *3 sc, dec* x6. (24)
Rnd 17: *2 sc, dec* x6. (18)
Rnd 18: *sc, dec* x6. (12)
Rnd 19: dec x6. (6)
`;
const TUBE = (n: string) => `piece ${n}:\nRnd 1 (A): mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnds 3-12: sc in each st around. (12)\n`;
const EAR = 'piece Ear:\nRnd 1 (A): mr, 4 sc in ring. (4)\nRnd 2: *sc, inc* x2. (6)\nRnd 3: *2 sc, inc* x2. (8)\nRnd 4: *3 sc, inc* x2. (10)\nRnd 5: *4 sc, inc* x2. (12)\nRnds 6-9: sc in each st around. (12)\n';
const PATCH = 'piece Patch:\nRnd 1 (A): mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnd 3: *sc, inc* x6. (18)\n';

function solve(text: string) {
  const c = compilePattern(HEAD + text);
  expect(c.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  const g = c.pattern!.graph, net = buildNetwork(g, paramsFor(c.pattern), simConfig), j = setupToy(net, simConfig, { stretch: 0.08 }, setupStuffing);
  expect(j.run(Infinity)).toBe('done');
  const X = j.positions(), at = (i: number): V => [X[3 * i], X[3 * i + 1], X[3 * i + 2]], P = (name: string) => g.pieces!.find((p) => p.name === name)!;
  const round = (name: string, r: number) => roundStitches(g, P(name).firstRound + r - 1).map(at), all = (name: string) => Array.from({ length: P(name).lastNode - P(name).firstNode + 1 }, (_, k) => at(P(name).firstNode + k));
  return { g, net, j, X, at, round, all, r: j.report(), w: net.width[0], h: net.height[0], last: (name: string) => round(name, P(name).lastRound - P(name).firstRound + 1) };
}
const mean = (P: V[]): V => [0, 1, 2].map((d) => P.reduce((s, p) => s + p[d], 0) / P.length) as V;
const far = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const HOLD = 'hold Body: Rnd 1 at the bottom, st 19 of Rnd 10 at the front.\n';
/** two arms, st 28 and st 10 a quarter round either side of the front (st 19) */
const ARMS = (left: string, right: string) => `${BODY}${TUBE('Arm')}make Body: Body.\nmake Left arm: Arm.\nmake Right arm: Arm.\n${HOLD}sew Left arm to Body: ${left}.\nsew Right arm to Body: ${right}.\n`;
const OPEN = (st: number, more = '') => `over Rnds 9-12, centred on st ${st} of Rnd 10${more}`;
const LINE = (how: string, a: string, b: string, more = '') => `${how}, from st ${a} to st ${b}${more}`;

/** How far each stitch of an edge lies from the nearest stitch of the body's fabric: about a yarn's thickness and half a stitch when it lies on it. */
const onBody = (s: ReturnType<typeof solve>, name: string) => { const B = s.all('Body'); return s.last(name).map((p) => Math.min(...B.map((q) => far(p, q)))); };

/** Height of a point over a stuffed piece's surface, inside negative (mm). */
function over(s: ReturnType<typeof solve>, name: string) {
  const c = closedParts(s.net), piece = s.g.pieces!.findIndex((p) => p.name === name), T = (c.ok ? c.surfaces : []).find((x) => x.piece === piece)!.surface.tri, o = mean(s.all(name));
  return (p: V): number => {
    let best = Infinity, h = 0;
    for (let t = 0; t < T.length; t += 3) {
      const [a, b, d] = [s.at(T[t]), s.at(T[t + 1]), s.at(T[t + 2])], m = mean([a, b, d]), q = far(p, m);
      if (q >= best || !Number.isFinite(q)) continue;
      const u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => d[k] - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n), side = n.reduce((t, x, k) => t + x * (m[k] - o[k]), 0) < 0 ? -1 : 1;
      best = q; h = (side * n.reduce((t, x, k) => t + x * (p[k] - a[k]), 0)) / l;
    }
    return h;
  };
}

describe('a part sewn on by its open edge', () => {
  const s = solve(ARMS(OPEN(10), OPEN(28)));

  it('is held as the pattern says: Rnd 1 below, the stitch named in front, right side out', () => {
    expect(isToy(s.net)).toBe(true);
    const c = mean(s.all('Body')), front = s.round('Body', 10)[18];
    expect(mean(s.round('Body', 1))[2]).toBeLessThan(mean(s.round('Body', 19))[2] - 30);
    // the viewer stands at −y
    expect(front[1]).toBeLessThan(c[1] - 20);
    expect(Math.abs(front[0] - c[0])).toBeLessThan(2);
    // seen from below the work runs anticlockwise with its right side out, so from the front st 10 is a quarter round on the animal's own left (+x)
    expect(mean(s.all('Left arm'))[0]).toBeGreaterThan(c[0] + 30);
    expect(mean(s.all('Right arm'))[0]).toBeLessThan(c[0] - 30);
    expect(s.r).toMatchObject({ axis: [0, 0, 1], leftOut: [], crossings: 0 });
    // it stands on the ground
    expect(Math.min(...s.all('Body').map((p) => p[2]))).toBeCloseTo(0, 1);
  });

  it('lies on the body all round, and stands straight out', () => {
    for (const n of ['Left arm', 'Right arm']) {
      const d = onBody(s, n);
      expect(Math.max(...d), n).toBeLessThan(1.1 * s.w);
      expect(Math.min(...d), n).toBeGreaterThan(0.2 * s.w);
      const a = mean(s.last(n)), tip = mean(s.round(n, 1));
      expect(far(a, tip)).toBeGreaterThan(45);
      expect(Math.abs(tip[2] - a[2])).toBeLessThan(10);
    }
    expect(s.r.toy!.buried).toEqual([]);
    expect(s.r.toy!.resting).toEqual([]);
  });

  it('the two sides mirror each other, but for the climb of the spiral', () => {
    const l = s.last('Left arm'), r = s.last('Right arm'), a = mean(l), b = mean(r);
    expect(Math.abs(a[0] + b[0])).toBeLessThan(0.6 * s.w);
    expect(Math.abs(a[1] - b[1])).toBeLessThan(0.6 * s.w);
    expect(Math.abs(a[2] - b[2])).toBeLessThan(0.75 * s.h);
  });

  it('keeps its own size when it bends', () => {
    const b = solve(ARMS(OPEN(10, ', pointing up'), OPEN(28, ', pointing up'))), len = (q: typeof s, n: string) => { let t = 0; for (let k = 2; k < 12; k++) t += far(mean(q.round(n, k)), mean(q.round(n, k + 1))); return t; };
    expect(Math.abs(len(b, 'Left arm') / len(s, 'Left arm') - 1)).toBeLessThan(0.06);
    const a = mean(b.round('Left arm', 4)), tip = mean(b.round('Left arm', 1));
    // up at its end, the body does not reach that far out
    expect(tip[2] - a[2]).toBeGreaterThan(0.9 * far(a, tip));
    // stitches side by side stay about a stitch apart
    // (not the step from the last stitch of a round to the first, which climbs a round)
    const R = b.round('Left arm', 9), gaps = R.slice(1).map((p, k) => far(p, R[k]) / b.w);
    expect(Math.min(...gaps)).toBeGreaterThan(0.75);
    expect(Math.max(...gaps)).toBeLessThan(1.45);
  });
});

describe('a wide part, and one with the body in its way', () => {
  const CUP = 'piece Cup:\nRnd 1 (A): mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnd 3: *sc, inc* x6. (18)\nRnd 4: *2 sc, inc* x6. (24)\nRnds 5-8: sc in each st around. (24)\n';
  it('a wide edge follows the round body stitch by stitch', () => {
    const s = solve(`${BODY}${CUP}make Body: Body.\nmake Cup: Cup.\n${HOLD}sew Cup to Body: over Rnds 7-14, centred on st 19 of Rnd 10.\n`), h = over(s, 'Body');
    // (the ring is so wide that the body's front stands well inside it)
    expect(mean(s.last('Cup'))[1] - Math.min(...s.all('Body').map((p) => p[1]))).toBeGreaterThan(4);
    for (const p of s.last('Cup')) { expect(h(p)).toBeGreaterThan(0); expect(h(p)).toBeLessThan(0.75 * s.w); }
  });
  it('a thick one that points down turns as far as the body lets it', () => {
    const s = solve(`${BODY}${CUP}make Body: Body.\nmake Cup: Cup.\n${HOLD}sew Cup to Body: over Rnds 10-16, centred on st 19 of Rnd 13, pointing down.\n`), h = over(s, 'Body');
    expect(s.r.toy!.resting).toEqual(['Cup']);
    expect(s.r.toy!.buried).toEqual([]);
    expect(mean(s.last('Cup'))[2] - mean(s.round('Cup', 1))[2]).toBeGreaterThan(0);
    for (let r = 1; r < 5; r++) for (const p of s.round('Cup', r)) expect(h(p)).toBeGreaterThan(0);
  });
});

describe('a stuffed part with its edge sewn shut', () => {
  const s = solve(ARMS(LINE('edge shut', '7 of Rnd 14', '13 of Rnd 14', ', pointing down'), LINE('edge shut', '25 of Rnd 14', '31 of Rnd 14', ', pointing down')));
  it('hangs down and rests on the body, round at its end and flat at the seam', () => {
    expect(s.r.toy!.buried).toEqual([]);
    for (const n of ['Left arm', 'Right arm']) {
      const top = mean(s.last(n)), tip = mean(s.round(n, 1));
      expect(top[2] - tip[2]).toBeGreaterThan(30);
      expect(Math.max(...onBody(s, n))).toBeLessThan(1.2 * s.w);
      const wide = (r: number) => { const R = s.round(n, r), y = R.map((p) => p[1]); return Math.max(...y) - Math.min(...y); }, deep = (r: number) => { const R = s.round(n, r), c = mean(R); return Math.min(...R.map((p) => far(p, c))); };
      // half its twelve stitches wide at the seam; as wide as deep near the end
      expect(wide(12)).toBeGreaterThan(4.4 * s.w);
      expect(deep(12)).toBeLessThan(0.7 * s.w);
      expect(deep(5) / (wide(5) / 2)).toBeGreaterThan(0.8);
    }
  });
});

describe('a pressed part', () => {
  const ears = (left: string, right: string) => `${BODY}${EAR}make Body: Body.\nmake Left ear: Ear.\nmake Right ear: Ear.\n${HOLD}sew Left ear to Body: ${left}.\nsew Right ear to Body: ${right}.\n`;
  const s = solve(ears(LINE('flat', '10 of Rnd 8', '10 of Rnd 14'), LINE('flat', '28 of Rnd 8', '28 of Rnd 14')));

  it('is two layers thick, as long and as wide as it was worked', () => {
    const E = s.all('Left ear'), c = mean(E), tip = mean(s.round('Left ear', 1)), foot = mean(s.last('Left ear'));
    expect(Math.abs(far(tip, foot) / (8 * s.h) - 1)).toBeLessThan(0.12);
    // its normal: across the edge and the way up
    const L = s.last('Left ear'), u = L.reduce<[V, V]>((b, p) => (L.reduce((m, q) => Math.max(m, far(p, q)), 0) > far(...b) ? [p, L.reduce((m, q) => (far(p, q) > far(p, m) ? q : m), p)] : b), [L[0], L[1]]);
    expect(Math.abs(far(...u) / (6 * s.w) - 1)).toBeLessThan(0.15);
    const a = [0, 1, 2].map((d) => u[1][d] - u[0][d]), b = [0, 1, 2].map((d) => tip[d] - foot[d]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n);
    const off = E.map((p) => Math.abs(p.reduce((t, v, d) => t + ((v - c[d]) * n[d]) / l, 0)));
    expect(Math.max(...off)).toBeLessThan(0.9 * s.w);
    expect(s.r.toy!.buried).toEqual([]);
    expect(Math.max(...onBody(s, 'Left ear'))).toBeLessThan(1.3 * s.w);
  });

  it('hangs over the body when it points down', () => {
    const d = solve(ears(LINE('flat', '7 of Rnd 14', '13 of Rnd 14', ', pointing down'), LINE('flat', '25 of Rnd 14', '31 of Rnd 14', ', pointing down')));
    expect(d.r.toy!.buried).toEqual([]);
    const top = mean(d.last('Left ear')), tip = mean(d.round('Left ear', 1));
    expect(top[2] - tip[2]).toBeGreaterThan(6 * d.h);
    // close to the side of the body, not through it
    const B = d.all('Body'), gap = d.round('Left ear', 3).map((p) => Math.min(...B.map((q) => far(p, q))));
    expect(Math.max(...gap)).toBeLessThan(3.5 * d.w);
    expect(Math.min(...gap)).toBeGreaterThan(0.4 * d.w);
  });

  it('cupped, its ends come nearer together and forward', () => {
    const f = solve(ears(LINE('flat', '10 of Rnd 9', '10 of Rnd 13', ', cupped'), LINE('flat', '28 of Rnd 9', '28 of Rnd 13', ', cupped')));
    const L = f.last('Left ear'), y = L.map((p) => p[1]), ends = L.filter((p) => Math.abs(p[2] - mean(L)[2]) > 0.6 * Math.max(...L.map((q) => Math.abs(q[2] - mean(L)[2]))));
    expect(ends.length).toBeGreaterThan(2);
    expect(mean(ends)[1]).toBeLessThan((Math.max(...y) + Math.min(...y)) / 2 + 1);
  });
});

describe('edge to edge, laid flat, and what is drawn on it', () => {
  const HALF = (n: string) => `piece ${n}:\nRnd 1 (A): mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnd 3: *sc, inc* x6. (18)\nRnd 4: *2 sc, inc* x6. (24)\nRnds 5-10: sc in each st around. (24)\n`;
  const s = solve(`${HALF('Body')}${HALF('Head')}${PATCH}make Body: Body.\nmake Head: Head.\nmake Patch: Patch.\nhold Body: Rnd 1 at the bottom, st 13 of Rnd 6 at the front.\nsew Head to Body: edge to edge, st 13 of Rnd 6 at the front.\nsew Patch to Body: laid flat, centred on st 13 of Rnd 6.\neyes on Head: 8 mm, between Rnds 6 and 7, either side of sts 11-15.\neye on Patch: 6 mm, in the ring.\nmouth on Head: in K, from st 11 of Rnd 9 to st 15 of Rnd 9.\n`);

  it('puts one last round on the other, the same way up', () => {
    const a = s.last('Head'), b = s.last('Body');
    for (const p of a) expect(Math.min(...b.map((q) => far(p, q)))).toBeLessThan(1.0 * s.w);
    expect(mean(s.round('Head', 1))[2]).toBeGreaterThan(mean(a)[2] + 30);
    const h = mean(s.round('Head', 6)), f = s.round('Head', 6)[12];
    expect(h[1] - f[1]).toBeGreaterThan(15);
    expect(Math.abs(f[0] - h[0])).toBeLessThan(1);
  });

  it('lays a circle on the front, a thread above the fabric, as large as it was worked', () => {
    const P = s.all('Patch'), B = s.all('Body'), c = mean(s.round('Patch', 1));
    const h = over(s, 'Body');
    for (const p of P) { expect(h(p)).toBeGreaterThan(0.2 * s.w); expect(h(p)).toBeLessThan(s.w); }
    for (const p of s.last('Patch')) expect(Math.abs(far(p, c) / (3 * s.h) - 1)).toBeLessThan(0.25);
    expect(Math.max(...P.map((p) => p[1]))).toBeLessThan(mean(B)[1]);
  });

  it('knows where eyes and mouth go: on the outside, either side of the front', () => {
    const [eyes, eye, mouth] = s.r.toy!.details, H = s.all('Head');
    expect(eyes).toMatchObject({ what: 'eyes', kind: 'eye', mm: 8 });
    const [l, r] = eyes.lines.map((x) => x[0]);
    expect(Math.abs(l.at[0] + r.at[0] - 2 * mean(H)[0])).toBeLessThan(0.5 * s.w);
    expect(Math.abs(far(l.at, r.at) / (5 * s.w) - 1)).toBeLessThan(0.15);
    for (const e of [l, r]) { expect(e.out[1]).toBeLessThan(-0.5); expect(Math.min(...H.map((q) => far(e.at, q)))).toBeLessThan(s.w); }
    expect(far(eye.lines[0][0].at, mean(s.round('Patch', 1)))).toBeLessThan(0.01);
    expect(eye.lines[0][0].out[1]).toBeLessThan(-0.9);
    expect(mouth).toMatchObject({ kind: 'line', color: 'K' });
    expect(mouth.lines[0].length).toBeGreaterThan(6);
    // a straight stitch over a round body is held on its surface, not run through it
    const mid = mouth.lines[0][Math.floor(mouth.lines[0].length / 2)];
    expect(Math.min(...H.map((q) => far(mid.at, q)))).toBeLessThan(0.8 * s.w);
  });
});

describe('the rest of the view', () => {
  const text = ARMS(OPEN(10), OPEN(28));
  it('shows it put together piece by piece, and takes a large one', () => {
    const g = compilePattern(HEAD + text).pattern!.graph, params = paramsFor(undefined), sim = createSim(g, params, { stuff: { stretch: 0.08 }, uptoRound: g.pieces![1].lastRound });
    let st = sim.step(50);
    while (!st.done) st = sim.step(50);
    expect(Number.isFinite(sim.positions[3 * g.pieces![1].lastNode])).toBe(true);
    expect(Number.isFinite(sim.positions[3 * g.pieces![2].firstNode])).toBe(false);
    expect(sim.stuffed()!.toy).toBeDefined();
    expect(sim.converged()).toBe(true);
  });
  it('leaves out a piece in rows, and what is sewn to it', () => {
    const s = solve(`${BODY}piece Strap:\nRow 1 (A): ch 7, sc in 2nd ch from hook and each ch across. (6)\nRows 2-4: ch 1, turn, sc in each st across. (6)\n${TUBE('Arm')}make Body: Body.\nmake Strap: Strap.\nmake Left arm: Arm.\n${HOLD}sew Strap to Body: flat, from st 7 of Rnd 9 to st 13 of Rnd 9.\nsew Left arm to Body: over Rnds 9-12, centred on st 28 of Rnd 10.\n`);
    expect(s.r.leftOut).toEqual(['Strap']);
    expect(closedParts(s.net).ok).toBe(true);
  });
  it('a pattern without sewing lines is none', () => {
    expect(isToy(buildNetwork(compilePattern(HEAD + BODY.replace('piece Body:\n', '')).pattern!.graph, paramsFor(undefined), simConfig))).toBe(false);
  });
});

describe('a part that is begun from its outline', () => {
  it('comes to the shape it comes to from its counts, with a fraction of the work', () => {
    // a head with a neck, and a flat round body like the whale's: the slowest kinds
    const HEAD = [6, 12, 18, 24, 30, 36, 36, 42, 48, 48, 54, 54, 54, 48, 48, 42, 36, 30, 24, 24], WIDE = [6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 66, 66, 60, 54, 48, 42, 36, 30, 24, 18, 12, 6];
    const words = (c: number[]) => `notation: 2\nparams: dk-3_4.0mm\n${c.map((n, k) => { const p = c[k - 1], d = n - (p ?? 0); return `Rnd ${k + 1}: ${!k ? 'mr, 6 sc in ring' : !d ? 'sc in each st around' : d > 0 ? (p === 6 ? 'inc x6' : `*${p / 6 - 1} sc, inc* x6`) : p === 12 ? 'dec x6' : `*${p / 6 - 2} sc, dec* x6`}. (${n})`; }).join('\n')}\n`;
    for (const counts of [HEAD, WIDE]) {
      const c = compilePattern(words(counts)); expect(c.diagnostics).toEqual([]);
      const g = c.pattern!.graph, net = buildNetwork(g, paramsFor(c.pattern!), simConfig), from = puff(ringsOf(g, { firstRound: 0, lastRound: g.rounds.length - 1 }, net.params), 0.08), o = { stretch: 0.08, sewn: true, mu: 0 };
      const a = setupStuffing(net, simConfig, o), b = setupStuffing(net, simConfig, { ...o, from }); a.run(Infinity); b.run(Infinity);
      const X = a.positions(), Y = b.positions(), far = (P: Float64Array, i: number, j: number) => Math.hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2]), n = net.nNodes;
      for (let i = 0; i < n; i++) for (const j of [0, n >> 1, n - 1]) expect(Math.abs(far(X, i, j) - far(Y, i, j))).toBeLessThan(0.1);
      expect(b.converged()).toBe(true); expect((b.filling as { iterations: number }).iterations).toBeLessThan(0.35 * (a.filling as { iterations: number }).iterations);
      expect(b.report().stretch).toBeCloseTo(0.08, 3);
    }
  }, 30000);
});

