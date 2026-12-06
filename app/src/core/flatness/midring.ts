/**
 * Rings made in the middle of a round or row (`Space.mid`, notation.md 3.4 / 3.13 N1): a small
 * closed chain loop on the round's own course, where its first chain is made — not a centre.
 *
 *   midRingCovers(g) → Map<space id, node ids>   the nodes of the ring's own round that cover it
 *   midRingStitches(g) → Set<node id>           every counting stitch worked into a mid ring
 *   midRingStalks(g) → Set<node id>             the chains it stands on: made just before its first
 *                                               chain (its stem) and just after its cover (back down, only
 *                                               when it has a stem), each run's foot (its chain farthest
 *                                               from the ring) left out
 *
 * The cover of a mid ring is the run of nodes of its round from the one made right after its last
 * chain (the slip stitch that closes it) to the last node of that round worked into it (`12 sc in
 * ring`, a picot or `ss in 8th last tr` between them included). A ring worked into only in a later
 * round (Beeton's clover border) has just its closing slip stitch as cover.
 */
import type { Graph, Node } from '../graph';
import { stitchCounting } from '../graph/queries';

/** The mid ring a node is worked into (the ring, or one of its chains), if any. */
function intoMid(g: Graph, nd: Node, chainRing: Map<number, number>): number | undefined {
  for (const a of nd.into) {
    if ('space' in a) { const sp = g.spaces[a.space]; if (sp?.kind === 'ring' && sp.mid && sp.chains.length) return sp.id; }
    else if (!a.part && chainRing.has(a.node)) return chainRing.get(a.node);
  }
  return undefined;
}

function midChains(g: Graph): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of g.spaces) if (s.kind === 'ring' && s.mid) for (const c of s.chains) out.set(c, s.id);
  return out;
}

const cache = new WeakMap<Graph, Map<number, number[]>>();

export function midRingCovers(g: Graph): Map<number, number[]> {
  const hit = cache.get(g);
  if (hit) return hit;
  const out = new Map<number, number[]>();
  const chainRing = midChains(g);
  const anyRingChain = new Set<number>();
  for (const s of g.spaces) if (s.kind === 'ring') for (const c of s.chains) anyRingChain.add(c);
  for (const s of g.spaces) {
    if (s.kind !== 'ring' || !s.mid || !s.chains.length) continue;
    const rd = g.rounds[s.round];
    const end = s.chains[s.chains.length - 1];
    let lastHit = -1;
    for (let id = end + 1; rd && id <= rd.last && id < g.nodes.length; id++) {
      if (anyRingChain.has(id) || g.nodes[id].round !== s.round) break;
      if (intoMid(g, g.nodes[id], chainRing) === s.id) lastHit = id;
    }
    const ids: number[] = [];
    for (let id = end + 1; id <= lastHit; id++) ids.push(id);
    out.set(s.id, ids);
  }
  cache.set(g, out);
  return out;
}

export function midRingStitches(g: Graph): Set<number> {
  const out = new Set<number>();
  const chainRing = midChains(g);
  if (!chainRing.size) return out;
  for (const nd of g.nodes) if (stitchCounting(nd) && intoMid(g, nd, chainRing) !== undefined) out.add(nd.id);
  return out;
}

const stalkCache = new WeakMap<Graph, Set<number>>();

export function midRingStalks(g: Graph): Set<number> {
  const hit = stalkCache.get(g);
  if (hit) return hit;
  const out = new Set<number>();
  const anyRingChain = new Set<number>();
  for (const s of g.spaces) if (s.kind === 'ring') for (const c of s.chains) anyRingChain.add(c);
  const plain = (id: number, r: number) => id >= 0 && id < g.nodes.length && g.nodes[id].round === r && g.nodes[id].type === 'ch'
    && !g.nodes[id].countsAs && !anyRingChain.has(id);
  const covers = midRingCovers(g);
  for (const s of g.spaces) {
    if (s.kind !== 'ring' || !s.mid || !s.chains.length) continue;
    // each run's chain farthest from the ring is its foot: on the course, between the stitches
    const stem: number[] = [], back: number[] = [];
    for (let id = s.chains[0] - 1; plain(id, s.round); id--) stem.push(id);
    const cov = covers.get(s.id) ?? [];
    const end = cov.length ? cov[cov.length - 1] : s.chains[s.chains.length - 1];
    // chains after the cover come back down only a stem the ring went up: after a ring with no stem
    // (`sc in next st, ch 5, sl st in 5th ch from hook to form ring, (…) in ring just made, ch 2,
    // sk 3 sts, …`: the ring stands on its sc) they are the round's own arc along the course
    if (stem.length) for (let id = end + 1; plain(id, s.round); id++) back.push(id);
    for (const run of [stem, back]) for (let k = 0; k + 1 < run.length; k++) out.add(run[k]);
  }
  stalkCache.set(g, out);
  return out;
}

/**
 * Chain loops closed on their own course (notation.md 3.13 N1, "covered loops"): a chain space
 * whose next node is a slip stitch of its round into a node of that round made before its first
 * chain (`ch 7, sl st in 4th last sc`; `ch 9, sl st in 2nd picot of last ch-7 sp`). `foot` is that
 * node, `cover` the closing slip stitch and the nodes after it up to the last of the round worked
 * into the loop (`(2 sc, picot, …) in last ch-7 sp`), as for a mid ring; only the slip stitch when
 * the loop is not covered in its round.
 */
export interface ClosedLoop { space: number; foot: number; cover: number[] }

const loopCache = new WeakMap<Graph, Map<number, ClosedLoop>>();

export function closedLoops(g: Graph): Map<number, ClosedLoop> {
  const hit = loopCache.get(g);
  if (hit) return hit;
  const out = new Map<number, ClosedLoop>();
  for (const s of g.spaces) {
    if (s.kind !== 'chsp' || !s.chains.length) continue;
    const z = s.chains[s.chains.length - 1] + 1;
    const nz = g.nodes[z];
    if (!nz || nz.type !== 'slst' || nz.round !== s.round || nz.into.length !== 1) continue;
    const a = nz.into[0];
    if (!('node' in a) || a.part || a.node >= s.chains[0] || g.nodes[a.node].round !== s.round) continue;
    const rd = g.rounds[s.round];
    let last = z;
    for (let id = z + 1; rd && id <= rd.last && id < g.nodes.length; id++) {
      if (g.nodes[id].into.some((x) => 'space' in x && x.space === s.id)) last = id;
    }
    const cover: number[] = [];
    for (let id = z; id <= last; id++) cover.push(id);
    out.set(s.id, { space: s.id, foot: a.node, cover });
  }
  loopCache.set(g, out);
  return out;
}
