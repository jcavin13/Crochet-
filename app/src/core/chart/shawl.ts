/**
 * The chart of a shawl worked in turned rows from the middle of its long edge (spec/physics.md 7.9): drawn as it lies pinned out,
 * the long edge along the top and the rows going down, each stitch from the place it is worked into to its top. The rows layout,
 * which draws rows one above the other as wide as their stitches, is made first and its places are then replaced.
 */
import type { Graph } from '../graph';
import { stitchParam, type ParamSet } from '../params';
import { countsAsStitch, effectiveType, resolveAnchorParticles } from '../sim/network';
import { shawlLayout, type Shawl } from '../sim/shawl';
import type { Bounds, ChartLayout } from './types';

/** What the drawing of a shawl is made from: for every node its width, its height, whether it counts. */
export const measuresOf = (g: Graph, params: ParamSet) => {
  const of = (key: 'width' | 'height') => g.nodes.map((n) => stitchParam(params, effectiveType(n) as Parameters<typeof stitchParam>[1])[key]);
  return { w: of('width'), h: of('height'), counting: g.nodes.map(countsAsStitch) };
};
/** The flat drawing of a shawl, or null when the pattern is none: the same, bit for bit, as the network's (sim/network.ts), without its springs. */
export function planShawlChart(g: Graph, params: ParamSet, m?: ReturnType<typeof measuresOf>): Shawl | null {
  if (g.pieces?.length || g.rounds.length < 2 || g.rounds.some((r) => r.kind !== 'row')) return null;
  const rings = new Map(g.spaces.filter((s) => s.kind === 'ring' && !s.chains.length).map((s, k) => [s.id, g.nodes.length + k]));
  return shawlLayout({ g, ...(m ?? measuresOf(g, params)), anchors: resolveAnchorParticles(g, rings) });
}

export function applyShawl(out: ChartLayout, g: Graph, s: Shawl, unit: number): void {
  const at = (i: number) => ({ x: s.qx[i] / unit, y: -s.qy[i] / unit });
  const all: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const grow = (b: Bounds, x: number, y: number, r: number) => { b.minX = Math.min(b.minX, x - r); b.minY = Math.min(b.minY, y - r); b.maxX = Math.max(b.maxX, x + r); b.maxY = Math.max(b.maxY, y + r); };
  /** the place a leg stands on: a stitch, the middle of a loop where several share it, the ring */
  const foot = (a: Graph['nodes'][number]['into'][number]) => {
    if ('node' in a) return at(a.node);
    const c = g.spaces[a.space].chains;
    if (!c.length) return { x: 0, y: 0 };
    const p = at(c[c.length >> 1]), q = at(c[(c.length - 1) >> 1]);
    return { x: 0.5 * (p.x + q.x), y: 0.5 * (p.y + q.y) };
  };
  for (const m of out.nodes) {
    const nd = g.nodes[m.id], p = at(m.id), chain = nd.type === 'ch';
    if (Number.isNaN(p.x)) continue;
    m.x = p.x; m.y = p.y; m.r = -p.y; m.fan = undefined; m.incRow = undefined; m.scale = undefined;
    if (chain) {
      // along the way from the chain before it to the one after
      const near = (i: number) => (g.nodes[i]?.round === nd.round && s.has[i] ? at(i) : p), a = near(m.id - 1), b = near(m.id + 1);
      m.rot = Math.atan2(b.y - a.y, b.x - a.x); m.legs = []; m.cx = p.x; m.cy = p.y;
      if (m.kind === 'chain') m.scale = Math.min(1, Math.hypot(b.x - a.x, b.y - a.y) / 1.25);
    } else if (nd.type === 'picot') {
      const a = at(m.id - 1); m.rot = Math.atan2(p.y - a.y, p.x - a.x); m.x = a.x; m.y = a.y; m.cx = 0.5 * (a.x + p.x); m.cy = 0.5 * (a.y + p.y); m.legs = [];
    } else {
      const feet = nd.into.map(foot), n = feet.length || 1, f = feet.reduce((t, q) => ({ x: t.x + q.x / n, y: t.y + q.y / n }), { x: 0, y: 0 });
      m.rot = Math.atan2(p.y - f.y, p.x - f.x); m.legs = feet;
      const back = Math.min(0.4, Math.hypot(p.x - f.x, p.y - f.y) / 2);
      m.cx = p.x - Math.cos(m.rot) * back; m.cy = p.y - Math.sin(m.rot) * back;
    }
  }
  for (const sp of out.spaces) {
    const c = g.spaces[sp.id]?.chains ?? [];
    if (c.length) { const pts = [c[0] - 1, ...c, c[c.length - 1] + 1].filter((i) => g.nodes[i]?.round === sp.round).map(at); sp.d = `M${pts.map((p) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join('L')}`; }
  }
  for (const R of out.rounds) {
    if (R.first < 0) continue;
    const b: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }, start = at(R.first), left = start.x < 0;
    for (let i = R.first; i <= R.last; i++) { const m = out.nodes[i]; m.s = R.dir * (i - R.first); grow(b, m.x, m.y, 0.5); }
    // its number beside the end it starts at, over the long edge
    R.labelAt = { x: start.x + (left ? -0.35 : 0.35), y: start.y - 0.9 };
    R.r0 = 0; R.r = s.d[R.index] / unit; R.rOuter = R.r; R.lobed = true; R.frame = undefined; R.bounds = b;
    grow(b, R.labelAt.x, R.labelAt.y, 0.5);
    grow(all, b.minX, b.minY, 0); grow(all, b.maxX, b.maxY, 0);
  }
  out.bounds = all;
}
