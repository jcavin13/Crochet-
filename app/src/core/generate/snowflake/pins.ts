/**
 * The blocking template's pins mapped onto stitches: `snowflakePins(result)` → `{node, x, y}` for
 * the 3D view's blocked solve (core/sim blocking with explicit pins). Coordinates are the template's
 * (mm, centre at the origin, first point straight up, y down); the solver aligns them to the piece.
 *
 * Arm-round stitches are matched to `shape.anchorPins` in working order:
 *  * an arm is `sc, <arm>, sc` worked into one place; its tip is the chain of the spine's tip loop
 *    that reaches furthest out in the spine's reference layout (`armPinNodes`; the last stem chain
 *    when it has none; the picot of a pointed loop or a minor picot); trefoil side picots are the two
 *    picots straight after the tip; branch picots follow, in working order. The template computes
 *    every one of these points from the same reference layout (geometry.ts), node for node; real
 *    (chain) branches are spines of their own, pinned at their tips after the branch picots;
 *  * a valley anchor is a lone sc: marked on the template, not pinned (its two bridges, pinned,
 *    hold it; pinning it too over-constrained the body);
 *  * each valley bridge (`ch k` space of the arm round) is pinned at its middle chain.
 * An element whose stitches do not match the template's (count mismatch) is left unpinned.
 */
import { paramsFor } from '../../params';
import type { Graph } from '../../graph';
import { findSpines, type Spine } from '../../sim/spine';
import type { SnowflakeResult } from './types';

export interface SnowPin { node: number; x: number; y: number; kind: 'tip' | 'branch' | 'valley' | 'minor' }

/**
 * The pinned nodes of a spine: the tip (the tip-loop chain furthest out along the spine in its
 * reference layout — where a pin pulls the loop to a point — else the last stem chain), the
 * trefoil side picots (straight after the stitch closing the tip loop) and the branch picots, both
 * in working order.
 */
export function armPinNodes(g: Graph, sp: Spine): { tip: number; sides: number[]; branches: number[] } {
  let tip = sp.stem[sp.stem.length - 1];
  let best = -Infinity;
  for (const c of sp.tip) { const s = sp.pos.get(c)![0]; if (s > best + 1e-9) { best = s; tip = c; } }
  const r1 = sp.tip.length ? sp.tip[sp.tip.length - 1] + 1 : -1;
  const closes = r1 >= 0 && sp.ret.includes(r1);
  const sides = closes ? sp.picots.filter((p) => p === r1 + 1 || p === r1 + 2) : [];
  const branches = sp.picots.filter((p) => !sides.includes(p));
  void g;
  return { tip, sides, branches };
}

/** Real (chain) side branches of an arm: the other spines that leave it between nodes lo and hi, in working order. */
export function branchSpinesOf(spines: Spine[], main: Spine, lo: number, hi: number): Spine[] {
  return spines.filter((s) => s !== main && s.base > lo && s.base < hi);
}

export function snowflakePins(res: Pick<SnowflakeResult, 'pattern' | 'shape'>): SnowPin[] {
  const pat = res.pattern;
  if (!pat) return [];
  const g = pat.graph;
  const r = res.shape.armRound ?? g.rounds.length - 1;
  const rd = g.rounds[r];
  if (!rd || rd.first < 0) return [];
  const params = paramsFor(pat);
  const w = g.nodes.map((nd) => params.stitches[nd.countsAs ?? nd.type]?.width ?? 0);
  const h = g.nodes.map((nd) => params.stitches[nd.countsAs ?? nd.type]?.height ?? 0);
  const spines = findSpines(g, w, h, params.stitches.ch.width);
  const spineAt = new Map(spines.map((s) => [s.base, s]));
  const ids: number[] = [];
  for (let i = rd.first; i <= rd.last; i++) ids.push(i);
  const lower = (i: number) => {
    const nd = g.nodes[i];
    if (!nd.into.length || nd.type === 'slst' || nd.type === 'ch' || nd.type === 'picot') return false;
    return nd.into.every((a) => ('space' in a ? g.spaces[a.space].round < r : g.nodes[a.node].round < r));
  };
  const key = (i: number) => JSON.stringify(g.nodes[i].into);
  const anchors = ids.filter(lower);
  type Group = { open: number; interior: number[] };
  const groups: Group[] = [];
  for (let k = 0; k < anchors.length; k++) {
    const a = anchors[k], b = anchors[k + 1];
    if (b !== undefined && key(a) === key(b) && b - a > 1) {
      const interior: number[] = [];
      for (let i = a + 1; i < b; i++) interior.push(i);
      groups.push({ open: a, interior });
      k++;
    } else groups.push({ open: a, interior: [] });
  }
  const out: SnowPin[] = [];
  const els = res.shape.anchorPins;
  if (els.length !== groups.length) return [];
  els.forEach((el, q) => {
    const gr = groups[q];
    const push = (node: number, p: { x: number; y: number }, kind: SnowPin['kind']) => out.push({ node, x: p.x, y: p.y, kind });
    // a valley sc is marked on the template but not pinned: the bridges either side hold it
    if (el.kind === 'valley') return;
    const tipKind = el.kind === 'minor' ? 'minor' : 'tip';
    const sp = spineAt.get(gr.open);
    if (!sp) {
      // a pointed loop (or a minor picot): its picot is the tip; a loop crowned by three picots
      // (#21) is pinned at the middle one, its two sides at the others
      const pics = gr.interior.filter((i) => g.nodes[i].type === 'picot');
      if (pics.length === 3 && el.sides.length === 2) {
        push(pics[1], el.tip, tipKind);
        push(pics[0], el.sides[0], 'branch'); push(pics[2], el.sides[1], 'branch');
      } else if (pics.length) push(pics[0], el.tip, tipKind);
      return;
    }
    const { tip, sides, branches: pb } = armPinNodes(g, sp);
    const close = gr.interior.length ? gr.interior[gr.interior.length - 1] + 1 : gr.open + 1;
    const branches = [...pb, ...branchSpinesOf(spines, sp, gr.open, close).map((b) => armPinNodes(g, b).tip)];
    push(tip, el.tip, tipKind);
    const each = (nodes: number[], pts: { x: number; y: number }[], kind: SnowPin['kind']) => {
      if (nodes.length === pts.length) nodes.forEach((v, i) => push(v, pts[i], kind));
    };
    if (el.sides.length) each(sides, el.sides, el.kind === 'minor' ? 'minor' : 'branch');
    each(branches, el.branches, 'branch');
  });
  const inArm = new Set<number>();
  for (const gr of groups) for (const i of gr.interior) inArm.add(i);
  const bridges = g.spaces.filter((s) => s.kind === 'chsp' && s.round === r && !s.chains.some((c) => inArm.has(c)));
  if (bridges.length === res.shape.web.length) {
    bridges.forEach((s, q) => out.push({ node: s.chains[Math.floor(s.chains.length / 2)], x: res.shape.web[q].pin.x, y: res.shape.web[q].pin.y, kind: 'valley' }));
  }
  return out;
}

