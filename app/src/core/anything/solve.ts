/**
 * The pattern put together in 3D, from its text alone: every part stuffed stitch by stitch and set where the sewing lines say
 * (core/sim, the Stuffed view). Nothing here knows the drawing or the model, so what comes out can be compared with them.
 */
import type { Pattern } from '../graph/types';
import { compilePattern } from '../notation';
import { simConfig, type ParamSet } from '../params';
import { ringsOf } from '../project/sewing';
import { bestTurn } from './compare';
import type { P3 } from './cut';
import { buildNetwork, closedParts, setupToy, type ClosedSurface, type Network, type StuffReport } from '../sim';
import { isUneven, stuffAsWorked } from '../sim/bent';
import { puff } from '../sim/puff';
import { flatRing, packedStiffness } from '../sim/stuff';

/** Firmly stuffed, as the app's Stuffed view opens. */
const STUFF = { stretch: 0.08, sewn: true, asWorked: true } as const;
export interface Shape { network: Network; surfaces: ClosedSurface[]; positions: Float64Array; report: StuffReport }
export interface Shaping { run(deadline: number): 'running' | 'done'; result(): Shape }

export interface Read { pattern: Pattern; problems: string[] }
/** The text read by the app's own compiler: the check every pattern goes through. */
export function readBack(text: string): Read {
  const c = compilePattern(text), problems = c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message);
  if (!c.pattern) throw new Error(`The pattern does not come out: ${problems[0] ?? 'unknown reason'}`);
  return { pattern: c.pattern, problems };
}

export function shaping(pattern: Pattern, params: ParamSet, stuff = stuffAsWorked): Shaping {
  const g = pattern.graph, network = buildNetwork(g, params, simConfig), toy = !!g.sewing;
  // a piece by itself that filling makes round everywhere is begun from its outline, which takes a third of the time and ends the same
  const rings = toy || isUneven(g) ? [] : ringsOf(g, { firstRound: 0, lastRound: g.rounds.length - 1 }, params), plain = rings.length > 1 && packedStiffness(flatRing(rings.map((q) => q.r), rings.map((q) => q.z), rings[rings.length - 1].count <= 8)) === 0;
  const job = toy ? setupToy(network, simConfig, STUFF, stuff) : stuff(network, simConfig, plain ? { ...STUFF, mu: 0, from: puff(rings, STUFF.stretch) } : STUFF);
  return {
    run: (d) => job.run(d),
    result: () => {
      const parts = closedParts(network, true, simConfig), X = Float64Array.from(job.positions()), report = job.report();
      // a piece by itself is laid out round x or z: stand it on its first round
      if (!toy) stand(X, report.axis);
      return { network, surfaces: parts.ok ? parts.surfaces.map((s) => s.surface) : [], positions: X, report };
    },
  };
}
/** Turns the axis (the way the work climbs) up, and puts the lowest stitch on the table. */
function stand(X: Float64Array, a: readonly [number, number, number]) {
  const [x, y, z] = a, c = 1 / (1 + z), R = z < -0.999 ? [1, 0, 0, 0, -1, 0, 0, 0, -1] : [1 - x * x * c, -x * y * c, -x, -x * y * c, 1 - y * y * c, -y, x, y, z];
  let low = Infinity;
  for (let i = 0; i < X.length; i += 3) { const [p, q, r] = [X[i], X[i + 1], X[i + 2]]; if (Number.isNaN(p)) continue; for (let d = 0; d < 3; d++) X[i + d] = R[3 * d] * p + R[3 * d + 1] * q + R[3 * d + 2] * r; low = Math.min(low, X[i + 2]); }
  for (let i = 2; i < X.length; i += 3) X[i] -= low;
}
/** The surface of the finished object as triangles: nine numbers each. */
export function skin(s: Pick<Shape, 'surfaces' | 'positions'>): Float64Array {
  const X = s.positions, out: number[] = [], put = (i: number) => out.push(X[3 * i], X[3 * i + 1], X[3 * i + 2]);
  for (const f of s.surfaces) {
    for (const i of f.tri) put(i);
    for (const { rim, turn } of f.lids) { const c = [0, 1, 2].map((d) => rim.reduce((q, i) => q + X[3 * i + d], 0) / rim.length); rim.forEach((i, k) => { const j = rim[(k + 1) % rim.length]; put(turn > 0 ? i : j); put(turn > 0 ? j : i); out.push(...c); }); }
  }
  return Float64Array.from(out);
}

/**
 * A piece made of one part has neither front nor top. It is turned until its stitches lie as near as they can to where they were
 * wished for, so that both can be looked at from the same side.
 */
export function layAsPlanned(s: Shape, at: readonly P3[][] | undefined): Shape {
  if (!at) return s;
  const X = s.positions, { R, a, b } = bestTurn(at.flat().map((p, i) => [[X[3 * i], X[3 * i + 1], X[3 * i + 2]], p] as const)), Y = new Float64Array(X.length);
  for (let i = 0; i < Y.length; i += 3) for (let d = 0; d < 3; d++) Y[i + d] = R[d][0] * (X[i] - a[0]) + R[d][1] * (X[i + 1] - a[1]) + R[d][2] * (X[i + 2] - a[2]) + b[d];
  return { ...s, positions: Y };
}
