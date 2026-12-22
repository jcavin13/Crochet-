// Q3: how much room a round has in the blocked state, against what its stitches need at their nominal size.
// Two independent measures, both read off a finished state (nothing is solved here):
//   ring  = sum of nominal stitch widths / perimeter of the convex hull of the round's stitch tops
//   area  = sum of nominal stitch areas (height x mean of top and base width) / area between this round's outline and the one below
//   both  = the smaller of the two (scallops lengthen a round beyond its hull but take area; a thin ring takes little area but little length)
//   rest  = mean rest length of the stitches' wales / nominal height (rows, borders, polygons take them from the drawing)
import { countsAsStitch, roundLayers, ringRounds, travelNodes } from '../../../../app/src/core/sim/index';
export interface Room { round: number; n: number; ring: number | null; area: number | null; rest: number; row: boolean; ringRound: boolean; tier: boolean; arms: boolean; both: number | null }
const hullPerim = (p: [number, number][]) => { p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o: any, a: any, b: any) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const h = (q: any[]) => { const o: any[] = []; for (const x of q) { while (o.length > 1 && cr(o[o.length - 2], o[o.length - 1], x) <= 0) o.pop(); o.push(x); } o.pop(); return o; }; const H = [...h(p), ...h([...p].reverse())]; return H.reduce((s, a, k) => s + Math.hypot(H[(k + 1) % H.length][0] - a[0], H[(k + 1) % H.length][1] - a[1]), 0); };
export function room(net: any, X: ArrayLike<number>, stride = 3): Room[] {
  const g = net.graph, ok = (i: number) => X[stride * i] !== null && !Number.isNaN(X[stride * i]); const at = (i: number): [number, number] => [X[stride * i], X[stride * i + 1]];
  const trav = travelNodes(g), rings = ringRounds(net); const layer: number[] = g.pieces?.length ? [] : roundLayers(g).layer;
  // stitches worked back along a chain (leaves, arms) stand on their own stem, not side by side along the round
  const arm = new Set<number>(); for (const sp of net.spines ?? []) for (const x of sp.pos.keys()) arm.add(x);
  const share = new Map<string, number>(); const key = (a: any) => ('space' in a ? `s${a.space}` : `n${a.node}${a.part ?? ''}`);
  for (const nd of g.nodes) if (countsAsStitch(nd)) for (const a of nd.into) share.set(key(a), (share.get(key(a)) ?? 0) + 1 / nd.into.length);
  const wales = new Map<number, [number, number]>();
  for (let q = 0; q < net.m; q++) if (net.kind[q] === 1) { const a = net.I[q], b = net.J[q], i = a < net.nNodes && b < net.nNodes ? Math.max(a, b) : Math.min(a, b); if (i < net.nNodes && countsAsStitch(g.nodes[i])) { const w = wales.get(g.nodes[i].round) ?? [0, 0]; w[0] += net.L[q]; w[1] += net.height[i]; wales.set(g.nodes[i].round, w); } }
  const poly = (r: number) => { const R = g.rounds[r], v: [number, number][] = []; for (let i = R.first; i >= 0 && i <= R.last; i++) if (ok(i) && !trav.has(i) && g.nodes[i].type !== 'slst') v.push(at(i)); let s = 0; v.forEach((p, k) => { const q = v[(k + 1) % v.length]; s += p[0] * q[1] - q[0] * p[1]; }); return Math.abs(s) / 2; };
  const out: Room[] = [];
  g.rounds.forEach((R: any, r: number) => {
    if (R.first < 0) return; const st: number[] = []; for (let i = R.first; i <= R.last; i++) if (countsAsStitch(g.nodes[i]) && ok(i) && !trav.has(i)) st.push(i);
    if (st.length < 3) return; // of a project only a border round the assembly is measured: the motifs' rounds are measured on the piece alone
    const pc = g.pieces?.find((x: any) => r >= x.firstRound && r <= x.lastRound), border = !!pc && g.pieces.length > 1 && pc.role === 'border'; const row = R.kind === 'row' || (!!g.pieces?.length && !border), start = border && r === pc.firstRound; const w = wales.get(r);
    let need = 0, dem = 0;
    for (const i of st) { need += net.width[i]; let base = 0; for (const a of g.nodes[i].into) { const c = share.get(key(a)) ?? 1, wa = 'space' in a ? g.spaces[a.space].chains.reduce((s: number, c2: number) => s + net.width[c2], 0) : net.width[a.node]; base += wa / Math.max(1, c) / g.nodes[i].into.length; } dem += net.height[i] * 0.5 * (net.width[i] + Math.min(base, net.width[i])); }
    const arms = st.some((i) => arm.has(i)), tier = (layer[r] ?? 0) > 0; let area: number | null = null;
    if (!row && !tier && !rings.has(r) && r > 0 && !start) { const A = poly(r) - poly(r - 1); if (A > 0) area = dem / A; }
    const ring = row || rings.has(r) || tier ? null : need / hullPerim(st.map(at));
    out.push({ round: r, n: st.length, ring, area, arms, both: ring !== null && !arms ? (area !== null ? Math.min(ring, area) : start ? ring : null) : null, rest: w ? w[0] / w[1] : 1, row, ringRound: rings.has(r), tier });
  });
  return out;
}
