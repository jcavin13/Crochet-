/**
 * Flatness predictor for motif rounds — the closed forms of spec/flatness.md (circle rule, then
 * the polygon rule from the polygon's first round on, with the plain-round window) applied to
 * engine node records, so the solver can score hundreds of candidate rounds without compiling.
 * It mirrors core/flatness/index.ts line for line (the same state is handed from round to round)
 * and the corner detector of core/flatness/corners.ts: in guided mode (`guidedMirror`, what judges
 * every polygon motif now that the generator writes `shape:`) and unguided (`detectMirror`). The
 * generator re-checks the compiled motif with the real `analyzeFlatness`; the tests assert the two
 * agree.
 */
import { simConfig, stitchParam, type ParamSet } from '../params';
import type { NodeRec } from './engine';

const TAU = 2 * Math.PI;

/** What the rules need from one round. */
export interface RoundFacts {
  /** stitch-counting nodes: width, height, corner group (detector's view) or -1 */
  sts: { w: number; h: number; id: number }[];
  /** chain-space chains: node position and chain-space id */
  chains: { id: number; sp: number }[];
  /** corner groups as the detector sees them: [first, last] node positions of their counting nodes */
  corners: [number, number][];
  /** the detector's corner groups: count and whether the round has sides between them */
  cornerCount: number;
  sides: boolean;
  /** evenly spaced (the detector's gap rule) */
  even: boolean;
  stitchCount: number;
  /** round 1 into a ring: chains of the ring (0 = magic ring) */
  ring?: number;
  row?: boolean;
  /** guided detector's view: places (key = list entry worked into), increase mass, position, node positions */
  places: { key: number; ids: number[]; mass: number; pos: number }[];
  /** counting nodes (positions for the gap rule) */
  total: number;
  /** list index (in the list this round hands on) of each node: counting nodes and chain spaces; −1 otherwise */
  listIdx: number[];
}

const counts = (n: NodeRec) => n.kind === 'st' || (n.kind === 'tch' && !!n.countsAs);

/** Facts of a round from its node records (detector mirror included). */
export function roundFacts(nodes: NodeRec[], P: ParamSet, ring?: number, row = false): RoundFacts {
  const sts: RoundFacts['sts'] = [];
  const chains: RoundFacts['chains'] = [];
  nodes.forEach((n, i) => {
    if (counts(n)) {
      const t = n.countsAs ?? n.type ?? 'dc';
      const p = stitchParam(P, t as 'dc');
      sts.push({ w: p.width, h: p.height, id: i });
    } else if (n.kind === 'ch' && n.chain) chains.push({ id: i, sp: n.sp ?? 0 });
  });
  // detector: groups of stitches worked into one place (not the ring), in working order. Like
  // core/flatness/corners.ts it leaves out a counting turning chain (its type is ch): a corner
  // started "ch 3 (counts as dc), (ch 1, dc) in same sp" is then a group of one stitch, not a corner.
  const by = new Map<number, number[]>();
  const order: number[] = [];
  nodes.forEach((n, i) => {
    if (n.kind !== 'st' || n.into < 0) return;
    let l = by.get(n.into);
    if (!l) { l = []; by.set(n.into, l); order.push(n.into); }
    l.push(i);
  });
  const groups = order.map((k) => {
    const ids = by.get(k)!;
    const lo = ids[0], hi = ids[ids.length - 1];
    return { ids, chainInside: ids.length >= 2 && chains.some((c) => c.id > lo && c.id < hi) };
  });
  let cg = groups.filter((g) => g.chainInside);
  if (!cg.length) {
    const max = Math.max(0, ...groups.map((g) => g.ids.length));
    cg = max >= 3 ? groups.filter((g) => g.ids.length === max) : [];
  }
  const corners = cg.map((g) => [g.ids[0], g.ids[g.ids.length - 1]] as [number, number]);
  const plain = sts.filter((x) => nodes[x.id].kind === 'st');
  const total = plain.length;
  const inGroup = new Set(cg.flatMap((g) => g.ids));
  const sides = total - inGroup.size >= cg.length && cg.length > 0;
  let even = false;
  if (cg.length && total) {
    const at = new Map(plain.map((s, i) => [s.id, i] as [number, number]));
    const mid = cg.map((g) => ((at.get(g.ids[0]) ?? 0) + (at.get(g.ids[g.ids.length - 1]) ?? 0)) / 2).sort((a, b) => a - b);
    const want = total / cg.length;
    even = true;
    for (let j = 0; j < cg.length; j++) {
      const gap = j + 1 < cg.length ? mid[j + 1] - mid[j] : mid[0] + total - mid[cg.length - 1];
      if (Math.abs(gap - want) > Math.max(1.5, 0.3 * want)) even = false;
    }
  }
  // guided view (core/flatness/corners.ts guidedPlaces): counting nodes, a counting turning chain
  // included, grouped by the entry they stand on (not the ring); mass = stitches − 1 + chains inside
  const cnt: number[] = [];
  nodes.forEach((n, i) => { if (counts(n)) cnt.push(i); });
  const atC = new Map(cnt.map((id, q) => [id, q] as [number, number]));
  const pBy = new Map<number, number[]>();
  const pOrder: number[] = [];
  for (const i of cnt) {
    const n = nodes[i];
    if (n.into < 0 || n.tog) continue;
    let l = pBy.get(n.into);
    if (!l) { l = []; pBy.set(n.into, l); pOrder.push(n.into); }
    l.push(i);
  }
  const chainAt = new Set(chains.map((c) => c.id));
  const places = pOrder.map((key) => {
    const ids = pBy.get(key)!;
    const lo = ids[0], hi = ids[ids.length - 1];
    let inside = 0;
    for (let i = lo + 1; i < hi; i++) if (chainAt.has(i)) inside++;
    return { key, ids, mass: ids.length - 1 + inside, pos: ((atC.get(lo) ?? 0) + (atC.get(hi) ?? 0)) / 2 };
  });
  // list index of each node in the list the next round works into (engine.ts finish())
  const listIdx: number[] = nodes.map(() => -1);
  let q = 0;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.kind === 'ch' && n.chain) {
      let j = i;
      while (j + 1 < nodes.length && nodes[j + 1].kind === 'ch' && nodes[j + 1].chain && nodes[j + 1].sp === n.sp) j++;
      for (let t = i; t <= j; t++) listIdx[t] = q;
      q++;
      i = j;
      continue;
    }
    if (counts(n)) listIdx[i] = q++;
  }
  return { sts, chains, corners, cornerCount: cg.length, sides, even, stitchCount: sts.length, ring, row, places, total: cnt.length, listIdx };
}

const gapErr = (pos: number[], total: number, n: number) => {
  if (pos.length !== n) return Infinity;
  const p = [...pos].sort((a, b) => a - b);
  const want = total / n;
  let worst = 0;
  for (let j = 0; j < n; j++) worst = Math.max(worst, Math.abs((j + 1 < n ? p[j + 1] - p[j] : p[0] + total - p[n - 1]) - want));
  return worst;
};

/** Guided corners of a round (core/flatness/corners.ts guidedRound), given the entries that continue the corners below. */
export function guidedMirror(f: RoundFacts, n: number, cont: Set<number> | null): { corners: [number, number][]; plain: boolean; keys: Set<number> } | null {
  const cand = f.places.filter((p) => p.mass >= 1);
  if (cand.length < n || !f.total) return null;
  const score = (p: RoundFacts['places'][number]) => p.mass + (cont && cont.has(p.key) ? 1000 : 0);
  const ranked = [...cand].sort((a, b) => score(b) - score(a) || a.pos - b.pos);
  const next = ranked[n] ? score(ranked[n]) : -Infinity;
  if (!(score(ranked[n - 1]) > next)) return null;
  const chosen = ranked.slice(0, n).sort((a, b) => a.ids[0] - b.ids[0]);
  if (gapErr(chosen.map((p) => p.pos), f.total, n) > Math.max(1.5, 0.3 * (f.total / n))) return null;
  const inG = new Set(chosen.map((p) => p.key));
  const sideMax = Math.max(0, ...f.places.filter((p) => !inG.has(p.key)).map((p) => p.mass));
  return { corners: chosen.map((p) => [p.ids[0], p.ids[p.ids.length - 1]] as [number, number]), plain: Math.min(...chosen.map((p) => p.mass)) <= sideMax, keys: inG };
}

/**
 * Entries of the list this round hands on that continue its corners (corners.ts cornerKeysOf /
 * carryKeys): every node of a corner group's span and its chain spaces; after a round without
 * corners, the stitches it worked into the corners below.
 */
export function cornerContinuation(f: RoundFacts, nodes: NodeRec[], g: { corners: [number, number][] } | null, prevCont: Set<number> | null): Set<number> | null {
  const out = new Set<number>();
  if (g) {
    for (const [lo, hi] of g.corners) for (let i = lo; i <= hi; i++) if (f.listIdx[i] >= 0) out.add(f.listIdx[i]);
    return out;
  }
  if (!prevCont) return null;
  nodes.forEach((n, i) => { if (counts(n) && n.into >= 0 && prevCont.has(n.into) && f.listIdx[i] >= 0) out.add(f.listIdx[i]); });
  return out;
}

/** Mirror of detectPolygon on round facts: { n, from } or null. */
export function detectMirror(rounds: RoundFacts[]): { n: number; from: number } | null {
  if (rounds.length < 3 || rounds.some((r) => r.row)) return null;
  const per = rounds.map((r, k) => (k === 0 || r.cornerCount < 3 || r.cornerCount > 8 || !(r.sides && r.even) ? 0 : r.cornerCount));
  const last = rounds.length - 1;
  const n = per[last];
  if (!n) return null;
  const ks = per.map((c, k) => (c === n ? k : -1)).filter((k) => k >= 0);
  if (ks.length < 2) return null;
  let from = ks[0];
  if (ks.length < 0.6 * (last - from + 1)) return null;
  for (let k = from; k + 1 <= last; k++) if (!ks.includes(k) && !ks.includes(k + 1)) return null;
  while (from - 1 >= 1 && rounds[from - 1].cornerCount === n) from--;
  return { n, from };
}

export interface TrackState {
  k: number;
  rPrev: number; rhoPrev: number; cPrev: number;
  /** polygon track */
  aPrev: number; aTopPrev: number; needPrev: number;
  countPrev: number;
  /** guided detector: entries of the current list that continue the corners below (null: none yet) */
  cont?: Set<number> | null;
  /**
   * After a rose / leaf layer (rounds worked into earlier rounds): how far the v0.3 radii (rPrev,
   * rhoPrev — the polygon rule's track) run beyond the radius the v0.4.1 circle rule hands on (mm).
   * Circle rounds are judged on rPrev − off; 0 / absent otherwise.
   */
  off?: number;
}

export interface RoundPrediction {
  shape: 'circle' | 'polygon';
  e: number; eMin: number; eMax: number;
  cls: 'flat' | 'cup' | 'ruffle';
  /** flat only thanks to chain compliance */
  loose: boolean;
  tol: number;
  rho: number; r: number;
  /** polygon: apothem of the stitch tops and the perimeter needed */
  apothem?: number;
  need: number;
  c: number;
  /** signed stitches over (+) / under (−) per corner, nominal (polygon) or in all (circle) */
  off: number;
  transition?: boolean;
  /** guided mode: the round's corners were found / it is a plain round judged with the window */
  guided?: { found: boolean; plain: boolean; window: boolean };
  next: TrackState;
}

export const startTrack = (P: ParamSet, ringChains = 0): TrackState => {
  const r = (ringChains * stitchParam(P, 'ch').width) / TAU;
  return { k: 0, rPrev: r, rhoPrev: r, cPrev: 0, aPrev: NaN, aTopPrev: NaN, needPrev: NaN, countPrev: -1 };
};

/**
 * One round on top of `s`. `poly`: judge it by the n-gon rule (with `base`: round 1 into a chain
 * ring with n spaces, judged against the n-gon from the centre; `groupsOk`: the detector sees
 * its n corner groups — otherwise every stitch counts as a side stitch).
 */
export function predictStep(f: RoundFacts, s: TrackState, P: ParamSet, poly?: { n: number; base?: boolean; groupsOk: boolean; guided?: { nodes: NodeRec[] } }): RoundPrediction {
  const { tol, chain_slack_min: slack, chain_nominal: nominal } = simConfig.flatness;
  const wch = stitchParam(P, 'ch').width;
  const sumW = f.sts.reduce((a, x) => a + x.w, 0);
  const nCh = f.chains.length;
  const spaceIds = new Set(f.chains.map((c) => c.sp));
  const k = s.k + 1;
  const hBar = f.sts.length ? f.sts.reduce((a, x) => a + x.h, 0) / f.sts.length : 0;
  const cMax = sumW + nCh * wch, cMin = sumW + nCh * wch * slack, c = sumW + nCh * wch * nominal;
  const magicStart = k === 1 && s.rPrev === 0;
  const dr = poly ? 0 : s.off ?? 0;
  const rho = magicStart ? Math.max(hBar, c / TAU) : s.rPrev - dr + hBar;
  const riseFor = (need: number) => {
    if (spaceIds.size === 0) return 0;
    const d = Math.max(0, need - sumW) / spaceIds.size;
    const L = (nCh / spaceIds.size) * wch;
    return L > d ? 0.5 * Math.sqrt(L * L - d * d) : 0;
  };
  const rise = riseFor(TAU * rho);
  const wBar = f.sts.length ? sumW / f.sts.length : wch;
  let need = TAU * rho, tolK = tol, a = NaN, polyRise = 0, transition = false;
  const isPoly = !!poly && (!magicStart);
  const base = !!poly?.base && k === 1 && !magicStart;
  // guided mode: the corners as the guided detector finds them (continuing the corners below)
  const gm = isPoly && poly!.guided && !(poly!.base && k === 1) ? guidedMirror(f, poly!.n, s.cont ?? null) : null;
  if (isPoly) {
    const nP = poly!.n, T = Math.tan(Math.PI / nP);
    const first = !Number.isFinite(s.aPrev);
    const groups = poly!.guided ? (gm ? gm.corners : []) : poly!.groupsOk && f.cornerCount === nP ? f.corners : [];
    const sideSts = f.sts.filter((x) => !groups.length || !inCornerExact(groups, x.id));
    const sideH = groups.length && sideSts.length ? sideSts.map((x) => x.h) : [hBar];
    transition = first && k > 2 && !base;
    if (base) { a = rho; need = 2 * nP * a * T; }
    else if (transition) { a = s.rPrev + Math.min(...sideH); need = 2 * nP * a * T; }
    else {
      a = (first ? s.rhoPrev : s.aPrev) + sideH.reduce((x, y) => x + y, 0) / sideH.length;
      need = (first ? s.cPrev : s.needPrev) + 2 * nP * T * (a - (first ? s.rhoPrev : s.aTopPrev));
    }
    tolK = Math.max(tol, (nP * wBar) / need);
    const sideSp = new Set<number>();
    let sideCh = 0, cornerCh = 0;
    for (const ch of f.chains) {
      if (groups.some(([lo, hi]) => ch.id > lo && ch.id < hi)) cornerCh++;
      else { sideCh++; sideSp.add(ch.sp); }
    }
    if (sideSp.size) {
      const d = Math.max(0, need - sumW - cornerCh * wch * nominal) / sideSp.size;
      const L = (sideCh / sideSp.size) * wch;
      polyRise = L > d ? 0.5 * Math.sqrt(L * L - d * d) : 0;
    }
  }
  const eMax = cMax / need - 1, eMin = cMin / need - 1, e = c / need - 1;
  // the plain-round window (core/flatness/index.ts): no corner groups that stand out, grew by less
  // than half its own requirement, and only where it decides the verdict
  let cupTol = tolK, window = false;
  // (declared polygons only: the unguided path is judged exactly as before)
  const noCornerInc = isPoly && !!poly!.guided && (!gm || gm.plain);
  if (noCornerInc && !transition && !base && Number.isFinite(s.needPrev) && need > s.needPrev && eMax < -tolK) {
    const own = need - s.needPrev;
    if (c - s.cPrev < 0.5 * own && eMax >= -(tolK + own / need)) { cupTol = tolK + own / need; window = true; }
  }
  const cls: RoundPrediction['cls'] = eMax < -cupTol ? 'cup' : eMin > tolK ? 'ruffle' : 'flat';
  const loose = cls === 'flat' && (e > tolK || e < -cupTol);
  const off = ((c - need) / wBar) / (isPoly ? poly!.n : 1);
  const next: TrackState = {
    k, rPrev: rho + rise + dr, rhoPrev: rho + dr, cPrev: c, countPrev: f.stitchCount,
    aPrev: s.aPrev, aTopPrev: s.aTopPrev, needPrev: s.needPrev,
    ...(dr ? { off: dr } : {}),
  };
  if (isPoly) {
    next.aTopPrev = a;
    next.aPrev = a + (base ? 0 : polyRise);
    next.needPrev = transition || base ? c : need;
    if (poly!.guided) next.cont = poly!.base && k === 1 ? null : cornerContinuation(f, poly!.guided.nodes, gm, s.cont ?? null);
  }
  return {
    shape: isPoly ? 'polygon' : 'circle', e, eMin, eMax, cls, loose, tol: tolK, rho: rho + dr, r: rho + rise + dr, apothem: isPoly ? a : undefined, need, c, off, transition, next,
    ...(isPoly && poly!.guided ? { guided: { found: !!gm, plain: !!gm?.plain || !gm, window } } : {}),
  };
}

/** A counting node is in a corner group when its id is one of the group's nodes (by position range of counting nodes). */
function inCornerExact(groups: [number, number][], id: number): boolean {
  for (const [lo, hi] of groups) if (id >= lo && id <= hi) return true;
  return false;
}

/** Score of a prediction for the solver: flat first, then |e| (loose loops ranked after truly flat). */
export function shapeScore(p: RoundPrediction): number {
  if (p.cls === 'flat') return Math.abs(p.e) + (p.loose ? 5 : 0);
  return 10 + (p.cls === 'cup' ? -p.tol - p.eMax : p.eMin - p.tol);
}
