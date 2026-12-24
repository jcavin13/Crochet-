/**
 * A quick drawing of a finished piece from its stitch counts alone, for small cards: a hat, a ball or a bowl from the side, a blanket as its
 * rows, a large flat piece as its rounds, each in its own colour. It is a sketch and nothing is simulated: every round is as wide as its
 * stitches lie side by side, and goes down as far as its stitches are tall. Pure; millimetres in, polygons out.
 */
import type { Graph, Pattern } from '@/core/graph';
import { roundColors } from '@/core/graph/queries';
import { paramsFor, stitchParam } from '@/core/params';

export interface Band { d: string; color?: string }
export interface Quick { kind: 'side' | 'rows' | 'disc'; box: [number, number, number, number]; /** from the back to the front */ bands: Band[]; /** thin lines where rounds end */ lines: string; /** the inside of an open piece that stands on its closed end */ mouth?: string }

/** How far above the edge the eye is, as in the drawing of the hats. */
const SIN = Math.sin(0.27), COS = Math.cos(0.27);
type Pt = [number, number];
const f = (n: number) => String(Math.round(n * 10) / 10), poly = (ps: Pt[]) => `M${ps.map((p) => `${f(p[0])} ${f(p[1])}`).join('L')}Z`;
interface Ring { r: number; z: number }
const circle = (g: Ring, n = 44): Pt[] => Array.from({ length: n }, (_, k) => { const a = (2 * Math.PI * k) / n; return [g.r * Math.sin(a), g.z * COS + g.r * SIN * Math.cos(a)]; });
function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Pt[]) => { const h: Pt[] = []; for (const q of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}

/** Width and height of the stitch that most of a round is worked in. */
function sizeOf(g: Graph, from: number, to: number, params: ReturnType<typeof paramsFor>) {
  const n = new Map<string, number>(); for (let i = from; i <= to; i++) { const t = g.nodes[i].type; if (t !== 'ch' && t !== 'slst') n.set(t, (n.get(t) ?? 0) + 1); }
  const most = [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'sc', p = stitchParam(params, most as Parameters<typeof stitchParam>[1]), sc = stitchParam(params, 'sc');
  return { w: p.width > 1 ? p.width : sc.width, h: p.height > 1 ? p.height : sc.height };
}

const DEEP = 0.6;
/** Things that stand on the end they were begun at. */
const STANDS = /\b(bowl|basket|cup|pot|vase|cosy|bag)\b/i;

export function quickShape(p: Pattern): Quick | null {
  const g = p.graph, params = paramsFor(p);
  if (g.pieces?.length || !g.rounds.length || !g.nodes.length) return null;
  const colors = roundColors(g), rs = g.rounds.map((r, i) => ({ ...r, color: colors[i] })).filter((r) => r.first >= 0 && r.stitchCount > 0);
  const chains = g.nodes.filter((n) => n.type === 'ch').length / g.nodes.length, turned = rs.filter((r) => r.kind === 'row'), round = rs.filter((r) => r.kind === 'round');
  if (!rs.length) return null;

  if (turned.length > round.length) {
    // rows from the bottom up, then the border round them
    // (as wide as its stitches and chains lie side by side; of all rows the middle one, for shells and meshes are not of a width)
    const across = (r: (typeof turned)[number]) => { let w = 0; for (let i = r.first; i <= r.last; i++) if (g.nodes[i].type !== 'slst') w += stitchParam(params, g.nodes[i].type).width; return w; }, W = [...turned.map(across)].sort((a, b) => a - b)[turned.length >> 1];
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0; const bands: Band[] = [], rect = (a: number, b: number, c: number, d: number, color?: string) => bands.push({ d: `M${f(a)} ${f(b)}H${f(c)}V${f(d)}H${f(a)}Z`, color });
    for (const r of turned) { const s = sizeOf(g, r.first, r.last, params); x1 = W; rect(0, -y1 - s.h, W, -y1, r.color); y1 += s.h; }
    const rim: { color?: string }[] = [], a = y1;
    for (const r of round) { const s = sizeOf(g, r.first, r.last, params); x0 -= s.h; y0 -= s.h; x1 += s.h; y1 += s.h; rim.unshift({ color: r.color }); bands.unshift({ d: `M${f(x0)} ${f(-y1)}H${f(x1)}V${f(-y0)}H${f(x0)}Z`, color: r.color }); }
    return a > 0 && x1 > 0 ? { kind: 'rows', box: [x0, -y1, x1 - x0, y1 - y0], bands, lines: '' } : null;
  }

  let r0 = 0, z = 0; const rings: (Ring & { color?: string; steep: boolean })[] = [];
  // (half of a round's width is its neighbours': yarn does not make corners)
  const sizes = round.map((r) => sizeOf(g, r.first, r.last, params)), raw = round.map((r, i) => (r.stitchCount * sizes[i].w) / (2 * Math.PI)), soft = raw.map((R, i) => (i && i < raw.length - 1 ? (raw[i - 1] + 2 * R + raw[i + 1]) / 4 : R));
  round.forEach((r, i) => { const dr = soft[i] - r0, h = sizes[i].h, dz = Math.sqrt(Math.max(0, h * h - dr * dr)); z += dz; rings.push({ r: soft[i], z, color: r.color, steep: dz > h / 2 }); r0 = soft[i]; });
  const wide = Math.max(...rings.map((x) => x.r));
  let wall = 0, run = 0; rings.forEach((x, i) => { run = i > 0 && x.r <= rings[i - 1].r * 1.01 ? run + 1 : 0; wall = Math.max(wall, run); });
  // How deep it is beside its half width: of the patterns in the app 0.77 and more for balls, bowls and hats, 0.45 and less for what lies flat.
  // A hat with a wide brim is not deep, but it has a wall: rounds one after another that do not grow. Nothing flat has four of them.
  // (Lace is counted in loops as much as in stitches, so its counts say nothing about its shape.)
  if (chains < 0.2 && (z > DEEP * wide || wall >= 4)) {
    const stands = STANDS.test(p.meta.title ?? ''), all = stands ? [...rings].reverse().map((x) => ({ ...x, z: z - x.z })) : rings;
    const bands: Band[] = [], lines: string[] = [];
    // seen from a little above: the lowest first, every one above it covers what is behind
    for (let i = all.length - 1; i >= 0; i--) { const a = all[i], b = all[i - 1] ?? { r: 0, z: a.z }; bands.push({ d: poly(hull([...circle(a), ...circle(b)])), color: (stands ? all[i - 1] ?? a : a).color }); if (i % 2 === 0 && a.steep) lines.push(`M${f(-a.r)} ${f(a.z * COS)}A${f(a.r)} ${f(a.r * SIN)} 0 0 0 ${f(a.r)} ${f(a.z * COS)}`); }
    const top = Math.min(...all.map((x) => x.z * COS - x.r * SIN)), foot = Math.max(...all.map((x) => x.z * COS + x.r * SIN));
    return { kind: 'side', box: [-wide, top, 2 * wide, foot - top], bands, lines: lines.join(''), ...(stands && all[0].r > 0.35 * wide ? { mouth: poly(circle(all[0])) } : {}) };
  }
  // flat: its rounds as rings, as wide as the stitches are tall
  let R = 0; const discs: Band[] = [];
  for (const r of round) { R += sizeOf(g, r.first, r.last, params).h; discs.unshift({ d: `M${f(-R)} 0A${f(R)} ${f(R)} 0 1 1 ${f(R)} 0A${f(R)} ${f(R)} 0 1 1 ${f(-R)} 0Z`, color: r.color }); }
  return { kind: 'disc', box: [-R, -R, 2 * R, 2 * R], bands: discs, lines: discs.map((b) => b.d).join('') };
}
