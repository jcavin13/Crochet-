/**
 * Clones knots on the chart (notation.md 3.17). In the graph a knot is two nodes: a `ch` tagged
 * `clones` and the slip stitch that catches it down in the chain before it. Drawn as they stand, the
 * loop "ch 5, clones knot, ch 2" read as a snowflake arm (a chain spine with a slip stitch worked
 * back down it). So the layout sees two plain chains of the loop in their place (`plainClones`), and
 * afterwards both are seated on one spot of it (`seatClones`): the ball. The slip stitch is part of
 * the knot and is drawn by it — no dot, no legend entry of its own.
 */
import type { Graph } from '../graph';
import type { ChartNode, SymbolSpec } from './types';

/** The slip stitch closing a Clones knot: drawn as nothing (the ball stands for both). */
export const CLONES_CLOSE: SymbolSpec = { key: 'slst:clones', base: 'slst', legs: 1, cluster: false, hatches: 0, tag: 'clones' };

const isKnot = (g: Graph, id: number) => {
  const c = g.nodes[id + 1];
  return g.nodes[id].type === 'ch' && g.nodes[id].tag === 'clones' && c?.type === 'slst' && c.round === g.nodes[id].round;
};

/**
 * The graph with every knot read as two chains of its loop; the graph itself when it has none. The
 * two chain spaces either side of a knot (3.4) become one loop, drawn as one arch; what is worked
 * into either of them stands on the middle chain of its own half.
 */
export function plainClones(g: Graph): Graph {
  const knots = g.nodes.filter((n) => n.tag === 'clones' && isKnot(g, n.id)).map((n) => n.id);
  if (!knots.length) return g;
  const nodes = g.nodes.slice();
  for (const id of knots) {
    const { tag: _t, wraps: _w, ...ch } = g.nodes[id];
    nodes[id] = ch;
    nodes[id + 1] = { ...g.nodes[id + 1], type: 'ch', into: [] };
  }
  const spaces = g.spaces.slice();
  const spaceOf = new Map<number, number>();
  for (const s of g.spaces) if (s.kind === 'chsp') for (const c of s.chains) spaceOf.set(c, s.id);
  /** halves of a loop: their middle chain, which the stitches worked into them stand on */
  const middle = new Map<number, number>();
  const done = new Set<number>();
  for (const id of knots) {
    if (done.has(id)) continue;
    // the whole run of chains the knot is in, with any other knots of it
    const round = nodes[id].round, inRun = (q: number) => nodes[q]?.type === 'ch' && nodes[q].round === round && !nodes[q].countsAs;
    let a = id, b = id + 1;
    while (inRun(a - 1)) a--;
    while (inRun(b + 1)) b++;
    const chains: number[] = [], halves = new Set<number>();
    for (let q = a; q <= b; q++) {
      chains.push(q);
      done.add(q);
      const sp = spaceOf.get(q);
      if (sp !== undefined) halves.add(sp);
      // (a loop that opens its round: its chains are the loop's, not a turning chain standing up)
      if (nodes[q].role === 'tch') { const { role: _r, ...rest } = nodes[q]; nodes[q] = rest; }
    }
    const [keep, ...rest] = halves;
    if (keep === undefined) continue;
    for (const h of halves) { const c = g.spaces[h].chains; middle.set(h, c[(c.length - 1) >> 1]); }
    spaces[keep] = { ...spaces[keep], chains };
    for (const h of rest) spaces[h] = { ...spaces[h], chains: [] };
  }
  for (const n of nodes) {
    if (!n.into.some((x) => 'space' in x && middle.has(x.space))) continue;
    nodes[n.id] = { ...n, into: n.into.map((x) => ('space' in x && middle.has(x.space) ? { node: middle.get(x.space)! } : x)) };
  }
  return { ...g, nodes, spaces };
}

/** Both nodes of each knot on one spot, midway between the two chains they were laid out as. */
export function seatClones(nodes: ChartNode[], g: Graph): void {
  for (const n of g.nodes) {
    if (n.tag !== 'clones' || !isKnot(g, n.id)) continue;
    const a = nodes[n.id], b = nodes[n.id + 1];
    if (!a || !b) continue;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    a.x = a.cx = b.x = b.cx = x;
    a.y = a.cy = b.y = b.cy = y;
    a.kind = 'chain';
    b.kind = 'slst';
    b.type = 'slst';
    b.legs = [];
    b.symbol = CLONES_CLOSE;
  }
}
