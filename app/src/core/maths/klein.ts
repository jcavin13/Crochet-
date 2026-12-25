/**
 * The Klein bottle: a body whose neck bends over, goes in through a slit in its own wall and meets, from inside, a funnel worked down from the
 * bottom edge. The neck comes to the funnel from the other end than a ring's tube would, so its last round runs the other way: the closing round
 * takes the neck's stitches backwards ("corresponding"). Taken forwards ("next") the same stitches would make a torus.
 *
 * Its form is placed (the body turned about its axis, the neck along a drawn line, the slit opened round it); the stitches then come to rest on it.
 */
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import type { AmiStitch } from '../amigurumi';
import { cutsOf, fabricOf, type Fabric } from './fabric';
import { Rounds, type Rnd } from './rounds';
import { rest } from './tube';
import { Apart, KEPT, neighbourhood, settle, springsFor } from './solve';

export type KleinForm = 'bottle' | 'hat';
export interface KleinPlan { form: KleinForm; bottle: Rnd[]; funnel: Rnd[]; neck: number; /** first round of the neck and rounds in all, 1-based */ neckFrom: number; /** the round with the slit, its stitches before and in it */ slit: { round: number; before: number; wide: number }; stitch: AmiStitch; line: Line }
interface Line { /** radius and height of every body round, mm */ r: number[]; z: number[]; fr: number[]; fz: number[]; over: number; top: number; end: number; rn: number; /** share of the way down that it goes straight before it turns in */ straight: number }

/** Where the neck's middle line is, a share s of the way along: up, over, and down in through the wall to the axis. Points in the plane of the bend. */
function neckLine(l: Line): { at: [number, number][]; length: number } {
  const P: [number, number][] = [], a = l.over / 2, m = 400;
  for (let k = 0; k <= m; k++) { const t = Math.PI * (1 - k / m); P.push([a + a * Math.cos(t), l.top + a * 0.9 * Math.sin(t)]); }
  const z0 = l.top, z1 = l.end; for (let k = 1; k <= m; k++) { const t = k / m, e = (1 - Math.cos(Math.PI * Math.max(0, (t - l.straight) / (1 - l.straight)))) / 2; P.push([l.over * (1 - e), z0 + (z1 - z0) * t]); }
  let L = 0; for (let k = 1; k < P.length; k++) L += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
  return { at: P, length: L };
}

/** size 1 to 5 for the bottle; for the hat `around`: stitches round the head. */
export function kleinPlan(form: KleinForm, size: number, stitch: AmiStitch, w: number, h: number, around = 80): KleinPlan {
  const hat = form === 'hat', n = hat ? 12 : 10 + 2 * Math.floor(size / 2), B = hat ? 6 * Math.round(around / 6) : 30 + 6 * size, belly = hat ? B : B + 12, rn = (n * w) / (2 * Math.PI);
  const b = new Rounds(stitch), mm = (c: number) => (c * w) / (2 * Math.PI), r = [mm(B)], z = [h]; const up = (c: number) => { const R = mm(c), dr = R - r[r.length - 1]; z.push(z[z.length - 1] + Math.sqrt(Math.max((0.2 * h) ** 2, h * h - dr * dr))); r.push(R); };
  // the counts of the body, round by round, before a word is written
  const counts: number[] = []; if (!hat) counts.push(B + 6, belly);
  const sides = hat ? Math.round(160 / h) : Math.round((1.15 * mm(belly)) / h), step = hat ? Math.max(6, Math.round(((2 * Math.PI * h) / w) / 1.15)) : 6, firstSide = counts.length, flat = Math.floor((2 * Math.PI * h) / w);
  for (let k = 1; k <= sides; k++) counts.push(belly);
  const lastSide = counts.length - 1;
  for (let c = belly - step; ; c -= step) { const to = Math.max(n, c); counts.push(to); if (to === n) break; if (!hat) counts.push(to); }
  for (const c of counts) up(c);
  const inner = hat ? B - 6 : B, top = z[z.length - 1];
  // the funnel: in from the edge and up the middle
  const f = new Rounds(stitch), fr: number[] = [], fz: number[] = []; let zz = 0; const go = (c: number) => { const R = mm(c), dr = R - (fr[fr.length - 1] ?? r[0]); zz += Math.sqrt(Math.max((0.2 * h) ** 2, h * h - dr * dr)); fr.push(R); fz.push(zz); };
  f.add(`${stitch} in other side of next ${B} ch of Rnd 1 of Bottle`, B); go(B); if (hat) fr[0] *= 0.94;
  if (hat) { f.to(inner); go(inner); f.say('The lining goes up inside.'); while (zz < 76) { f.to(inner); go(inner); } for (let c = inner - flat; ; c -= flat) { const to = Math.max(n, c); f.to(to); go(to); if (to === n) break; } }
  else for (let c = inner - 6; ; c -= 6) { const to = Math.max(n, c); f.to(to); go(to); if (to === n) break; if (c < inner / 1.6) { f.to(to); go(to); } }
  const over = mm(belly) + rn + (hat ? 1.2 : 1) * rn + 6, line: Line = { r, z, fr, fz, over, top: top + 0.6 * h, end: zz + 1.5 * h, rn, straight: 0 };
  // the slit sits where the neck's line goes through the wall
  const through = () => { const path = neckLine(line).at; return path.find((q, k) => k > path.length / 2 && q[0] < mm(belly))![1]; }, low = z[hat ? lastSide - 3 : firstSide + sides - 3];
  while (line.straight < (hat ? 0.55 : 0.4) && through() > low) line.straight += 0.02;
  const goes = through(), wide = Math.ceil(0.64 * n) + 2, before = Math.floor((belly - wide) / 2);
  let at = firstSide + 1; for (let k = firstSide + 1; k < lastSide; k++) if (Math.abs((z[k] + z[k + 1]) / 2 - goes) < Math.abs((z[at] + z[at + 1]) / 2 - goes)) at = k;
  const slitRound = at + 1;
  b.chain(B);
  counts.forEach((c, k) => {
    if (k + 1 === at) b.say(`The slit for the neck: ${wide} chains over ${wide} stitches left out. It must let the neck through and hold it snugly.`).add(`${stitch} in next ${before} sts, ch ${wide}, sk next ${wide} sts, ${stitch} in next ${belly - wide - before} sts`, belly - wide);
    else if (k === at) b.add(`${stitch} in next ${before} sts, ${stitch} in each of next ${wide} ch, ${stitch} in next ${belly - wide - before} sts`, belly);
    else { if (k === lastSide + 1) b.say(hat ? 'The crown.' : 'The shoulder.'); b.to(c); }
  });
  const neckFrom = b.rounds + 1;
  // the line of the neck, and as many rounds as it is long
  const rows = Math.round(neckLine(line).length / h);
  b.say('The neck: a long tube.').even(rows - 1).say(hat ? 'Lay the neck over to the side with the slit.' : 'Bend the neck over to the side with the slit.', 'Push its end in through the slit from outside. Leave a long end of yarn, to close it later from below.').even(1);
  return { form, bottle: b.list, funnel: [...f.list, { text: `*sc2tog (in next st, in corresponding st of Rnd ${b.rounds} of Bottle)* x${n}`, count: n, before: ['Close it: reach in from below, hold the neck’s end to the funnel’s, and work through both, the neck’s stitches in the opposite order. They lie that way of themselves.'] }], neck: n, neckFrom, slit: { round: slitRound, before, wide }, stitch, line };
}

export interface KleinShape { x: Float64Array; ok: boolean; fabric: Fabric }
type Go = { pause?: () => Promise<boolean>; told?: (s: number) => void };
/** The neck has to go through the slit and through nothing else: the hole is laid open a little wider each time, until no face cuts another. */
export async function kleinShape(net: Network, cfg: SimConfig, p: KleinPlan, o: Go = {}): Promise<KleinShape | null> {
  let best: KleinShape | null = null, least = Infinity;
  for (const room of [0.9, 1.4, 0.6, 1.9, 1.15, 2.4]) { const s = await laid(net, cfg, p, room, o); if (!s) return null; const n = cutsOf(s.fabric, s.x); if (n < least) { least = n; best = s; } if (!n) break; }
  return best;
}
async function laid(net: Network, cfg: SimConfig, p: KleinPlan, room: number, o: Go): Promise<KleinShape | null> {
  const f = fabricOf(net), s = springsFor(net, f, cfg, { bend: 2 }), g = net.graph, x = new Float64Array(3 * net.nParticles), l = p.line, body = g.pieces!.find((q) => q.name === 'Bottle')!, fun = g.pieces!.find((q) => q.name === 'Funnel')!;
  const idsOf = (r: number) => { const R = g.rounds[r], out: number[] = []; for (let i = R.first; i <= R.last; i++) if (f.used[i] && !(g.nodes[i].type === 'ch' && r === body.firstRound)) out.push(i); return out; };
  const ang = new Float64Array(net.nParticles), w = net.width[f.course[0]], h = net.height[f.course[0]];
  const set = (i: number, a: number, r: number, z: number) => { ang[i] = a; x[3 * i] = r * Math.cos(a); x[3 * i + 1] = r * Math.sin(a); x[3 * i + 2] = z; };
  const mean = (ids: number[]) => { let c = 0, q = 0; ids.forEach((i, m) => { const L = f.legs[i][0]; if (L === undefined) return; const t = ang[L] - (2 * Math.PI * m) / ids.length; c += Math.cos(t); q += Math.sin(t); }); return Math.atan2(q, c); };
  // the ring of chains at the edge: its start at the back, so that the slit comes to the side of the bend
  const chain = g.spaces.find((q) => q.kind === 'ring')!.chains, slitMid = (p.slit.before + p.slit.wide / 2) / (p.slit.before * 2 + p.slit.wide), a0 = -2 * Math.PI * slitMid;
  chain.forEach((c, k) => set(c, a0 + (2 * Math.PI * k) / chain.length, l.r[0], 0));
  for (let r = 0; r < p.neckFrom - 1; r++) {
    const ids = idsOf(body.firstRound + r), t0 = r === p.slit.round - 1 ? ang[f.legs[ids[0]][0]] : mean(ids);
    ids.forEach((i, m) => set(i, t0 + (2 * Math.PI * m) / ids.length, l.r[r], l.z[r]));
  }
  // the slit opened into a round hole for the neck: the plane outside a slit laid over the plane outside a circle (Zhukovsky's map, backwards)
  const sr = p.slit.round - 1, Rw = l.r[sr], zs = (l.z[sr - 1] + l.z[sr]) / 2, line = neckLine(l), c0 = (p.slit.wide * w) / 2, P = line.at, k0 = P.findIndex((q, k) => k > P.length / 2 && q[0] < Rw), dx = P[k0][0] - P[k0 - 1][0], dz = P[k0][1] - P[k0 - 1][1],
    // as high as the slanting neck is there, and round its middle
    tall = (2 * (Math.min(2.2, Math.hypot(dx, dz) / Math.abs(dx)) * l.rn + room * h)) / c0, broad = Math.max(1, (2 * (l.rn + room * h)) / c0), lift = P[k0][1] - zs;
  const first = g.rounds[body.firstRound + p.slit.round - 1].first + p.slit.before, lipA = ang[first] - (0.5 * w) / Rw, mid = lipA + c0 / Rw;
  for (let r = 0; r < p.neckFrom - 1; r++) for (const i of idsOf(body.firstRound + r)) {
    let a = ang[i] - mid; a = Math.atan2(Math.sin(a), Math.cos(a)); const R = Math.hypot(x[3 * i], x[3 * i + 1]), X = (a * Rw) / c0, Y = (x[3 * i + 2] - zs) / c0;
    if (Math.abs(a) > 1.4) continue;
    // sqrt(ζ² − 1), the branch that is large where ζ is
    const u = X * X - Y * Y - 1, v = 2 * X * Y, m = Math.hypot(u, v); let p1 = Math.sqrt(Math.max(0, (m + u) / 2)), q1 = Math.sqrt(Math.max(0, (m - u) / 2)); if (v < 0) q1 = -q1; if (p1 * X + q1 * Y < 0 || (Math.abs(X) < 1e-9 && q1 * Y < 0)) { p1 = -p1; q1 = -q1; }
    if (Math.abs(p1 * X + q1 * Y) < 1e-9 && Y !== 0 && q1 * Y < 0) { p1 = -p1; q1 = -q1; }
    const fade = Math.max(0, 1 - Math.max(0, Math.abs(a) - 0.7) / 0.7), nx = ((X + p1) * c0) / 2, ny = ((Y + q1) * c0) / 2, far = Math.hypot(nx, ny) / c0, near1 = 1 / Math.max(1, (2 * far) ** 2), na = mid + a + fade * ((nx * (1 + (broad - 1) * near1)) / Rw - a), nz = x[3 * i + 2] + fade * (zs + (1 + (tall - 1) * near1) * ny + lift / (1 + far * far) - x[3 * i + 2]);
    set(i, na, R, nz);
  }
  // round the neck's line, which bends in the plane of x and z
  const rows = body.lastRound - body.firstRound + 1 - (p.neckFrom - 1), at: { q: [number, number]; t: [number, number] }[] = []; {
    let L = 0, k = 0; const P = line.at; for (let i = 0; i < rows; i++) { const want = ((i + 0.8) / (rows + 0.6)) * line.length; while (k + 2 < P.length && L + Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]) < want) { L += Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]); k++; } const d = [P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]], z = Math.hypot(d[0], d[1]); at.push({ q: P[k], t: [d[0] / z, d[1] / z] }); }
  }
  // the funnel first: the neck has to meet its stitches
  const fr = fun.lastRound - fun.firstRound;
  for (let r = 0; r < fr; r++) { const ids = idsOf(fun.firstRound + r), t0 = mean(ids); ids.forEach((i, m) => set(i, t0 + (2 * Math.PI * m) / ids.length, l.fr[r], l.fz[r])); }
  const shut = idsOf(fun.lastRound), want = new Map<number, number>(); for (const i of shut) want.set(f.legs[i][1], ang[f.legs[i][0]]);
  // angles round the neck are carried straight along it; seen from above they run backwards once it points down. What is missing at the end is spread over the neck.
  const neck = Array.from({ length: rows }, (_, i) => idsOf(body.firstRound + p.neckFrom - 1 + i)), around: number[] = []; let miss = 0;
  neck.forEach((ids, i) => { const t0 = mean(ids); ids.forEach((q, m) => { ang[q] = t0 + (2 * Math.PI * m) / ids.length; }); around.push(t0); if (i === rows - 1) { let c = 0, q = 0; for (const j of ids) { const w0 = Math.PI - want.get(j)!, d = w0 - ang[j]; c += Math.cos(d); q += Math.sin(d); } miss = Math.atan2(q, c); } });
  neck.forEach((ids, i) => { const { q, t } = at[i], nx = t[1], nz = -t[0]; ids.forEach((j) => { const a = ang[j] + (miss * (i + 1)) / rows, u = l.rn * Math.cos(a), v = l.rn * Math.sin(a); x[3 * j] = q[0] + u * nx; x[3 * j + 1] = v; x[3 * j + 2] = q[1] + u * nz; }); });
  for (const i of shut) for (let d = 0; d < 3; d++) x[3 * i + d] = (x[3 * f.legs[i][0] + d] + x[3 * f.legs[i][1] + d]) / 2;
  const lips = new Map<number, number>(), hole = [Rw * Math.cos(mid), Rw * Math.sin(mid), zs];
  for (let r = 0; r < p.neckFrom - 1; r++) for (const i of idsOf(body.firstRound + r)) { const d = Math.hypot(x[3 * i] - hole[0], x[3 * i + 1] - hole[1], x[3 * i + 2] - hole[2]) / c0; if (d < 1.8) lips.set(i, d < 1 ? 0.02 : (d - 1) / 0.8); }
  const tie = new Float64Array(net.nParticles).fill(0.02), to = x.slice(), near = neighbourhood(f, 2);
  let y: Float64Array = x, ok = true;
  for (const [D, k] of [[0.7, 0.05], [KEPT, 0.02]]) {
    // (the lips of the slit are free to close round the neck)
    tie.fill(k); for (const [q, e] of lips) tie[q] = k * e;
    const r = await settle({ springs: s, apart: new Apart(D * Math.min(w, h), near, f.used, 1.5), tie: { to, k: tie } }, y, { gtol: 2e-3, maxIter: 2500, pause: o.pause }); if (!r) return null; y = r.x; ok = r.ok; o.told?.(D);
  }
  rest(net, f, y);
  return { x: y, ok, fabric: f };
}
