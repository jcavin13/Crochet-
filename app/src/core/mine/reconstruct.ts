/**
 * "After …" reconstructions: a vintage piece rebuilt from designer layers, as closely as the
 * layers allow, and an honest comparison of the result with the source, round by round (same
 * signature = exact; same technique, other numbers; or a different technique).
 *
 *   reconstruct(piece)        → { spec, layers (which source rounds each layer stands for), notes }
 *   compareReconstruction()   → per source round: exact / technique / different / missing
 *
 * The rules read the mined round signatures (signature.ts); numbers are pinned (`params`, and
 * `key@j` for one round of a multi-round layer) so the solver reproduces the source where it can.
 */
import { compilePattern } from '../notation';
import { buildSequences } from '../symmetry';
import { generateDoily } from '../generate/generate';
import { MAX_SYMMETRY, MIN_SYMMETRY } from '../generate/generate';
import type { DoilySpec, Height, RoundParams, RoundSpec, GenerateResult } from '../generate/types';
import type { ParamSet } from '../params';
import { heightClass, roundSignature, plainOf, type GItem, type Token } from './signature';
import type { MinedPattern, MinedPiece, MinedRound } from './corpus';

export interface LayerFrom { spec: RoundSpec; from: number; to: number; how: 'exact' | 'approx' }
export interface Reconstruction {
  slug: string;
  spec: DoilySpec;
  layers: LayerFrom[];
  /** What the reconstruction cannot do, in words. */
  notes: string[];
}

export type Match = 'exact' | 'technique' | 'different' | 'missing';
export interface RoundMatch { label: string; source: string; made?: string; match: Match }
export interface Comparison {
  rounds: RoundMatch[];
  /** Rounds the designer added that are not in the source (transitions). */
  added: number;
  exact: number;
  technique: number;
  total: number;
  /** Generator / compiler warnings worth showing. */
  warnings: string[];
}

/* ------------------------------------------------------------------ helpers */

const H = (base: string): Height => {
  const p = plainOf(base);
  return (p === 'sc' || p === 'hdc' || p === 'dc' || p === 'tr' ? p : p === 'dtr' || p === 'trtr' ? 'tr' : 'dc') as Height;
};
const groups = (u: Token[]) => u.filter((t): t is Extract<Token, { t: 'G' }> => t.t === 'G');
const runs = (u: Token[]) => u.filter((t): t is Extract<Token, { t: 'E' }> => t.t === 'E');
const chains = (u: Token[]) => u.filter((t): t is Extract<Token, { t: 'C' }> => t.t === 'C');
const firstBase = (u: Token[]) => {
  for (const t of u) {
    if (t.t === 'E') return t.base;
    if (t.t === 'G') { const s = t.items.find((i): i is Extract<GItem, { k: 'st' }> => i.k === 'st'); if (s) return s.base; }
  }
  return 'sc';
};
const stitchesIn = (t: Extract<Token, { t: 'G' }>) => t.items.reduce((a, i) => a + (i.k === 'st' ? i.n : 0), 0);
const isLoops = (r: MinedRound) => /^(E\[S\]@st|G\[S\]@sp|G\[S\]@ring) ch$/.test(r.key);
const isFill = (r: MinedRound | undefined) => !!r && (/^FILL\[(S|T)\]$/.test(r.key) || (r.key === 'FILL[ST]' && fanEnds(r) > 0));
/** A fan cover (e sc, dc…, e sc) in one loop: e, or 0 when the fill is not that shape. */
function fanEnds(r: MinedRound): number {
  const g = groups(r.unit)[0];
  if (!g || groups(r.unit).length !== 1) return 0;
  const sts = g.items.filter((i): i is Extract<GItem, { k: 'st' }> => i.k === 'st');
  if (sts.length !== 3 || plainOf(sts[0].base) !== 'sc' || plainOf(sts[2].base) !== 'sc' || sts[0].n !== sts[2].n || plainOf(sts[1].base) !== 'dc') return 0;
  return sts[0].n;
}
/** A petal of layered petals: (sc, k dc, sc) / (dc, k tr, dc) / (sc, hdc, k dc, hdc, sc) or (sc, ch a, sc, …) in a loop. */
function petalOf(r: MinedRound): { form: string; fill: number; a?: number } | null {
  const gs = groups(r.unit);
  if (gs.length !== 1 || gs[0].into !== 'sp' || r.unit.some((t) => t.t === 'C' || t.t === 'P' || t.t === 'E')) return null;
  const its = gs[0].items;
  const sts = its.filter((x): x is Extract<GItem, { k: 'st' }> => x.k === 'st');
  const b = sts.map((x) => plainOf(x.base));
  const chs = its.filter((x) => x.k === 'ch') as { n: number }[];
  if (chs.length) {
    if (b.every((x) => x === 'sc') && sts.every((x) => x.n === 1) && sts.length === chs.length + 1 && new Set(chs.map((c) => c.n)).size === 1) return { form: 'loops', fill: chs.length, a: chs[0].n };
    return null;
  }
  if (sts.length === 3 && sts[0].n === 1 && sts[2].n === 1) {
    if (b[0] === 'sc' && b[1] === 'dc' && b[2] === 'sc') return { form: 'fan', fill: sts[1].n };
    if (b[0] === 'dc' && b[1] === 'tr' && b[2] === 'dc') return { form: 'tall', fill: sts[1].n };
  }
  if (sts.length === 5 && b.join() === 'sc,hdc,dc,hdc,sc' && sts.every((x, q) => q === 2 || x.n === 1)) return { form: 'irish', fill: sts[2].n };
  return null;
}
/**
 * A shell opened by a chain in a space: `(a T, ch g, b T)`, optionally with one sc at each end; the
 * rest of the unit only chain loops and single anchors (sl st / sc). Undefined otherwise.
 */
function gapShell(u: Token[]): { size: number; gap: number; ends: boolean; anchored: boolean; loop: number } | undefined {
  const gs = groups(u);
  const shells = gs.filter((g) => g.into === 'sp' && g.items.some((x) => x.k === 'ch'));
  if (shells.length !== 1 || u.some((t) => t.t === 'P')) return undefined;
  const its = shells[0].items;
  let a = 0, b = its.length;
  let ends = false;
  const isSt = (x: GItem | undefined, cls: string) => !!x && x.k === 'st' && x.n === 1 && heightOf(x.base) === cls;
  if (isSt(its[0], 'S') && isSt(its[its.length - 1], 'S')) { a = 1; b = its.length - 1; ends = true; }
  const mid = its.slice(a, b);
  if (mid.length !== 3 || mid[0].k !== 'st' || mid[1].k !== 'ch' || mid[2].k !== 'st') return undefined;
  const s0 = mid[0] as Extract<GItem, { k: 'st' }>, s2 = mid[2] as Extract<GItem, { k: 'st' }>;
  if (heightOf(s0.base) !== 'T' || heightOf(s2.base) !== 'T' || s0.n !== s2.n || s0.n < 2) return undefined;
  // everything else: chains and single anchors (a slip stitch or an sc into a stitch or a space)
  let anchored = false;
  for (const t of u) {
    if (t === shells[0] || t.t === 'C') continue;
    if (t.t === 'G' && t.items.length === 1 && t.items[0].k === 'st' && t.items[0].n === 1 && /^(sl|S)$/.test(heightOf(t.items[0].base))) { anchored = true; continue; }
    if (t.t === 'E' && t.n === 1 && /^(sl|S)$/.test(heightOf(t.base))) { anchored = true; continue; }
    return undefined;
  }
  // the loops beside the shell (the longest chain of the unit; a short bar between anchors aside)
  const loop = Math.max(0, ...chains(u).map((c) => c.n));
  return { size: s0.n + s2.n, gap: (mid[1] as { n: number }).n, ends, anchored, loop };
}
const heightOf = (base: string) => heightClass(base);
const isCrest = (r: MinedRound | undefined) => !!r && r.key === 'E[S*]@st p';
const isSpoke = (r: MinedRound | undefined) => !!r && /^(E\[T\]@st|G\[T\]@sp) ch$/.test(r.key);
const isArch = (r: MinedRound | undefined) => !!r && r.key === 'G[S*,p,S*]@sp ch';

/** The symmetry order the designer works at: the piece's order if usable, else the order most rounds allow. */
export function symmetryFor(piece: MinedPiece): number {
  // the order most rounds' repeats divide into, larger orders favoured (√n): a 16-fold doily whose
  // second round happens to have 20 repeats is worked 16-fold, not 4-fold
  let best = -1, bestN = 6;
  // the designer cannot have fewer repeats than its symmetry (it can only double outwards): no
  // more than the fewest repeats of a clean lace round
  const lace = piece.rounds.filter((r) => !/^(SOLID|RING|FILL)\[/.test(r.key) && r.coverage === 1).map((r) => r.repeats);
  const maxN = Math.max(MIN_SYMMETRY, Math.min(MAX_SYMMETRY, ...lace));
  for (let n = maxN; n >= MIN_SYMMETRY; n--) {
    const ok = piece.rounds.filter((r) => (r.key.startsWith('RING') ? r.stitches % n === 0 : r.repeats % n === 0)).length;
    const score = ok * Math.sqrt(n) + (n === piece.order ? 0.5 : 0);
    if (score > best + 1e-9) { best = score; bestN = n; }
  }
  return bestN;
}

/* ------------------------------------------------------------------ rules */

export function reconstruct(pattern: MinedPattern): Reconstruction | null {
  const piece = pattern.pieces[0];
  if (!piece || !piece.rounds.length || pattern.project) return null;
  const rs = piece.rounds;
  const n = symmetryFor(piece);
  const layers: LayerFrom[] = [];
  const notes: string[] = [];
  const per = (r: MinedRound, mult = 1): RoundParams => (r.repeats % n === 0 ? { per: (r.repeats / n) * mult } : {});
  const perNote = (r: MinedRound) => { if (r.repeats % n) notes.push(`${r.label}: ${r.repeats} repeats around do not divide into ${n}; the designer spreads its own count.`); };
  const push = (spec: RoundSpec, from: number, to: number, how: LayerFrom['how'] = 'exact') => layers.push({ spec, from, to, how });

  if (piece.rows) notes.push('Worked in rows (open rows on a foundation chain, not rounds round a centre): the designer works every row as a closed round round a centre ring, so the first row becomes the centre and the rest are rounds.');
  let i = 0;
  while (i < rs.length) {
    const r = rs[i], u = r.unit, nx = rs[i + 1], nx2 = rs[i + 2];
    const L = chains(u)[0]?.n ?? 0;
    // ---- centre
    if (i === 0 && r.key.startsWith('RING')) {
      const h = H(firstBase(u));
      const params: RoundParams = { style: 'solid', st: h, ...(r.stitches % n === 0 ? { per: r.stitches / n } : {}), ...(piece.ringChains ? { ring: 'chain', ringCh: piece.ringChains } : { ring: 'mr' }) };
      if (r.stitches % n) notes.push(`${r.label}: ${r.stitches} stitches into the ring do not divide into ${n}.`);
      push({ motif: 'centre', params }, 0, 0);
      i++; continue;
    }
    // ---- covered arches: loops, then each loop worked over (optionally a picot crest) — not the
    // first tier of layered petals (a round of loops behind follows)
    if (isLoops(r) && isFill(nx) && (i > 0 || r.key === 'G[S]@ring ch') && nx2?.behind === undefined) {
      const fill = nx!.unit;
      const g = groups(fill)[0];
      const fan = nx!.key === 'FILL[ST]' ? fanEnds(nx!) : 0;
      const params: RoundParams = {
        ch: L, ...per(r), st: fan ? 'dc' : H(firstBase(fill)), form: fan ? 'fan' : 'solid', ...(fan ? { ends: fan } : {}),
        anchor: runs(fill).length ? 1 : 0, fill: g ? stitchesIn(g) : 0,
        ...(i === 0 && piece.ringChains ? { ringCh: piece.ringChains } : {}),
      };
      perNote(r);
      let to = i + 1;
      if (isCrest(nx2)) { params.crest = 1; params.picot = (nx2!.unit.find((t) => t.t === 'P') as { n: number } | undefined)?.n ?? 3; to = i + 2; }
      push({ motif: 'covered', params }, i, to);
      i = to + 1; continue;
    }
    // a ring start of groups with chains between (`3 sc in ring, ch 2`): the granny centre makes it
    if (i === 0 && /^G\[[ST]\*\]@ring ch$/.test(r.key) && (groups(u)[0] ? stitchesIn(groups(u)[0]) : 0) >= 2 && L >= 1 && r.repeats % n === 0) {
      const params: RoundParams = { style: 'granny', st: H(firstBase(u)), per: stitchesIn(groups(u)[0]), ch: L, ...(piece.ringChains ? { ring: 'chain', ringCh: piece.ringChains } : { ring: 'mr' }) };
      push({ motif: 'centre', params }, 0, 0);
      i++; continue;
    }
    if (i === 0) {
      // a ring start the rules above did not take: a spoked centre
      const h = H(firstBase(u));
      const g = groups(u)[0];
      const params: RoundParams = { style: 'spoked', st: h, ...(L ? { ch: L } : {}), ...(g && r.repeats % n === 0 ? { per: r.repeats / n } : {}), ...(piece.ringChains ? { ring: 'chain', ringCh: piece.ringChains } : { ring: 'mr' }) };
      const exact = /^G\[[ST]\]@ring ch$/.test(r.key);
      if (!exact) notes.push(`${r.label}: ${r.words} — started as a spoked ring (the designer's centres put one stitch, or a solid ring, between chains).`);
      push({ motif: 'centre', params }, 0, 0, exact ? 'exact' : 'approx');
      i++; continue;
    }
    // ---- wedge star (Priscilla Fig. 80): sc in each loop with a chain corner, the sc wedges growing
    // by 2 a round (sk 1, sc in the rest, 3 sc in the corner), then traded stitch for loop into mesh
    const GROW = /^E\[S\*\]@st G\[S\*\]@sp ch$/, TAPER = /^E\[S\*?\]@st ch (G\[S\]@sp ch|\(G\[S\]@sp ch\)\+)$/;
    if (i > 0 && r.key === 'G[S*]@sp ch' && nx && GROW.test(nx.key)) {
      let g = 1;
      while (i + g < rs.length && g < 12 && GROW.test(rs[i + g].key)) g++;
      let t = 0;
      while (i + g + t < rs.length && t < 12 && TAPER.test(rs[i + g + t].key)) t++;
      const g0 = groups(u)[0];
      const params: RoundParams = { grow: g, taper: t, form: 'spiral', q: g0 ? stitchesIn(g0) : 3, c: L || 3 };
      if (t) params.ch = chains(rs[i + g].unit)[0]?.n ?? 5;
      push({ motif: 'wedgestar', params }, i, i + g + t - 1);
      i += g + t; continue;
    }
    // ---- deep net: three or more rounds of loops on loops
    if (isLoops(r)) {
      let k = 1;
      while (i + k < rs.length && k < 6 && rs[i + k].key === 'G[S]@sp ch') k++;
      if (k >= 3) {
        const params: RoundParams = { ch: L, ...per(r), rounds: k };
        for (let j = 1; j < k; j++) params[`grow@${j}`] = (chains(rs[i + j].unit)[0]?.n ?? L) - (chains(rs[i + j - 1].unit)[0]?.n ?? L);
        perNote(r);
        push({ motif: 'net', params }, i, i + k - 1);
        i += k; continue;
      }
    }
    // ---- star-point wedges: blocks, then blocks with a growing net
    if (/^E\[[ST]\*\]@st ch$/.test(r.key) && nx && /^E\[[ST]\*\]@st ch (G\[S\]@sp ch|\(G\[S\]@sp ch\)\+)$/.test(nx.key)) {
      const W = (rr: MinedRound) => runs(rr.unit)[0]?.n ?? 0;
      let k = 1;
      while (i + k < rs.length && k < 5 && /^E\[[ST]\*?\]@st ch (G\[S\]@sp ch|\(G\[S\]@sp ch\)\+)$/.test(rs[i + k].key)) k++;
      const params: RoundParams = { st: H(firstBase(u)) === 'sc' ? 'sc' : 'dc', width: W(r), ch: L, rounds: k };
      for (let j = 1; j < k; j++) params[`taper@${j}`] = W(rs[i + j - 1]) - W(rs[i + j]);
      push({ motif: 'wedges', params }, i, i + k - 1);
      i += k; continue;
    }
    // ---- widening wedges: groups in loops, Vs over the gaps, closed solid
    if (/^G\[T\*\]@sp ch$/.test(r.key) && nx && /^E\[T\*\]@st G\[T,c,T\]@sp$/.test(nx.key)) {
      let k = 1;
      while (i + k < rs.length && /^E\[T\*\]@st G\[T,c,T\]@sp$/.test(rs[i + k].key)) k++;
      const closing = isFill(rs[i + k]) ? 1 : 0;
      const g = groups(u)[0];
      const params: RoundParams = { st: H(firstBase(u)), size: g ? stitchesIn(g) : 5, ch: L, ...per(r), gap: 'v', rounds: Math.min(4, k + closing) };
      if (closing) { const cg = groups(rs[i + k].unit)[0]; if (cg) params.close = stitchesIn(cg); }
      push({ motif: 'widen', params }, i, i + k - 1 + closing);
      i += k + closing; continue;
    }
    // ---- web & picot arches
    if (isSpoke(r) && isArch(nx)) {
      const pairs = isSpoke(nx2) && isArch(rs[i + 3]) ? 2 : 1;
      const params: RoundParams = { st: H(firstBase(u)), pairs, ...per(r) };
      for (let j = 0; j < 2 * pairs; j++) {
        const rr = rs[i + j];
        if (j % 2 === 0) params[`ch@${j}`] = chains(rr.unit)[0]?.n ?? 5;
        else {
          const g = groups(rr.unit)[0];
          params[`fill@${j}`] = g ? Math.floor(stitchesIn(g) / 2) : 3;
          params[`bar@${j}`] = chains(rr.unit)[0]?.n ?? 4;
          params.picot = (g?.items.find((x) => x.k === 'picot') as { n: number } | undefined)?.n ?? 3;
        }
      }
      push({ motif: 'webarches', params }, i, i + 2 * pairs - 1);
      i += 2 * pairs; continue;
    }
    // ---- layered petals (notation 3.13): petals in loops, then loops worked behind them into the
    // round under the petals, a petal in each — tier on tier
    if (i > 0 && petalOf(r) && nx?.behind !== undefined && /^E\[S\]@st ch$|^E\[T\]@st ch$/.test(nx.key)) {
      const first = petalOf(r)!;
      const params: RoundParams = { petal: first.form };
      let k = 0;
      while (i + k < rs.length) {
        const rr = rs[i + k];
        if (k % 2 === 0) {
          const pt = petalOf(rr);
          if (!pt || pt.form !== first.form) break;
          params[`fill@${k}`] = pt.fill;
          if (pt.a) params[k ? `a@${k}` : 'a'] = pt.a;
        } else {
          if (rr.behind === undefined || !/^E\[[ST]\]@st ch$/.test(rr.key)) break;
          params[`ch@${k}`] = chains(rr.unit)[0]?.n ?? 6;
        }
        k++;
      }
      // a tier is a petal round and the loops behind it; the layer ends on petals or on loops
      const back = k % 2 === 0 ? 1 : 0;
      params.tiers = Math.ceil(k / 2);
      params.back = back;
      if (params.tiers as number >= 2) {
        push({ motif: 'rose', params }, i, i + k - 1);
        i += k; continue;
      }
    }
    // ---- two-sided leaves (notation 3.13): a chain worked back from the hook, finished up its other
    // side in the next round; a second ring into the same round; the tips joined
    if (i > 0 && /^G\[S\]@sp G\[c,(S\*,)?T\*\]@own$|^\(G\[S\]@sp\)\+ G\[c,(S\*,)?T\*\]@own$/.test(r.key) && nx && nx.leaf === r.index) {
      const own = groups(u).find((g) => g.into === 'own');
      const L = (own?.items.find((x) => x.k === 'ch') as { n: number } | undefined)?.n ?? 10;
      const graded = !!own?.items.some((x) => x.k === 'st' && plainOf(x.base) === 'sc');
      const finish = /E\[sl\*\]/.test(nx.key) ? 'slst' : 'sc';
      const twoAnchors = r.key.startsWith('(');
      const g0 = groups(u)[0];
      const every = twoAnchors ? 2 : Math.max(1, g0?.skip ?? 1);
      let to = i + 1;
      let tiers = 1;
      const r2 = rs[i + 2], r3 = rs[i + 3];
      if (r2 && r2.behind !== undefined && r2.key === r.key && r3 && r3.leaf === r2.index) { tiers = 2; to = i + 3; }
      const j = rs[to + 1];
      const join = j && j.leaf !== undefined && /^E\[S\]@st ch$/.test(j.key) ? 1 : 0;
      const params: RoundParams = { ch: L, shape: graded ? 'graded' : 'even', finish, tiers, join, every };
      if (join) { params.cj = chains(j!.unit)[0]?.n ?? 7; to++; }
      if (twoAnchors) notes.push(`${r.label}: each leaf is anchored in two places (in the front, then the back loops of the round below); the designer anchors a leaf in one.`);
      push({ motif: 'leaves', params }, i, to, twoAnchors ? 'approx' : 'exact');
      i = to + 1; continue;
    }
    // ---- a picot crown and the round worked into its picots
    if (/^G\[S\]@sp ch G\[T\]@sp (\(p\)\+|p p p) ch$/.test(r.key) && nx && /^G\[[ST]\]@picot ch$/.test(nx.key)) {
      const pics = u.filter((t) => t.t === 'P') as { n: number }[];
      const tallG = groups(u)[1];
      const params: RoundParams = {
        crown: 1, tall: H(firstBase(tallG ? [tallG] : u)), picots: pics.length, picot: pics[0]?.n ?? 4, a: chains(u)[0]?.n ?? 2, ...per(r),
        st: H(firstBase(nx.unit)), ch: chains(nx.unit)[0]?.n ?? 7,
      };
      push({ motif: 'picotjoin', params }, i, i + 1);
      i += 2; continue;
    }
    // ---- leaves made in two rounds: a point chain worked back from the hook, then the next round
    // up its other side (and down the first half). The designer's chain points are the first half;
    // nothing in the designer works along the base side of a chain, so the pair is one points layer
    // and the second round has no made round of its own (it compares as missing). A round that a
    // designer layer does make (loops up one side of each point and down the other: a mesh) keeps it.
    if (/@own/.test(r.key) && nx && nx.leaf === r.index && single(nx, r, n, []).how === 'approx') {
      const one = single(r, rs[i - 1], n, notes);
      const pch = (groups(u).find((g) => g.into === 'own')?.items.find((x) => x.k === 'ch') as { n: number } | undefined)?.n;
      notes.push(`${r.label}–${nx.label}: a leaf made in two rounds (${r.label} works back along a ${pch ?? ''}-chain, ${nx.label} finishes it up the chain's other side); the designer's chain points make the first half only, as single points.`);
      push(one.spec, i, i + 1, 'approx');
      i += 2; continue;
    }
    // ---- a pinwheel (HNM 1915, Pin-Wheel Centrepiece): a solid band opened into arms, then arms that
    // grow by 2 (sc on the arm, 2 sc in the space), move round a stitch (the first passed over, 1 sc
    // in the space) and move and grow by 1 (2 sc in the space), in that order
    const ARMS = /^E\[S\*?\]@st ch G\[S\*\]@st$|^G\[S\*\]@st (E\[S\*?\]@st )?ch$/;
    if (i > 0 && ARMS.test(r.key) && /^(SOLID|RING)\[/.test(rs[i - 1].key) && nx && /^E\[S\*\]@st G\[S\*?\]@sp ch$/.test(nx.key)) {
      const phaseOf = (rr: MinedRound) => {
        const e = runs(rr.unit)[0], g = groups(rr.unit)[0];
        if (!e || !g || rr.repeats !== r.repeats || (chains(rr.unit)[0]?.n ?? 0) !== L) return null;
        const inSp = stitchesIn(g);
        if (e.skip === 0 && inSp === 2) return 0;
        if (e.skip === 1 && inSp === 1) return 1;
        if (e.skip === 1 && inSp === 2) return 2;
        return null;
      };
      const ph: number[] = [];
      while (i + 1 + ph.length < rs.length) {
        const p = phaseOf(rs[i + 1 + ph.length]);
        if (p === null || (ph.length && p < ph[ph.length - 1])) break;
        ph.push(p);
      }
      const w = r.stitches / r.repeats - 1;
      const params: RoundParams = {
        st: H(firstBase(u)), ...(Number.isInteger(w) && w >= 1 ? { width: w } : {}), ch: L, rounds: ph.length + 1,
        grow: ph.filter((x) => x === 0).length, shift: ph.filter((x) => x === 1).length,
      };
      push({ motif: 'pinwheel', params }, i, i + ph.length);
      i += ph.length + 1; continue;
    }
    // ---- fans widening into the gaps (Mee 1846, Fifth Doily): a group in the middle chain of each
    // loop, then a tall stitch on each of the fan and one in the first and last chain of each gap,
    // perhaps closed by a plain round into every stitch and chain
    const WIDEN = /^E\[T\*\]@st G\[T\]@ch ch G\[T\]@ch$/;
    if (i > 0 && r.key === 'G[T*]@ch ch' && nx && WIDEN.test(nx.key) && nx.repeats === r.repeats) {
      let k = 1;
      while (i + k < rs.length && k < 5 && rs[i + k].repeats === r.repeats && WIDEN.test(rs[i + k].key)) k++;
      const close = i + k < rs.length && k < 5 && rs[i + k].key === 'FILL[S]' ? 1 : 0;
      const g = groups(u)[0];
      const params: RoundParams = { st: H(firstBase(u)), fan: g ? stitchesIn(g) : 3, ch: L || 3, rounds: k + close, ...(close ? { close: 1 } : {}) };
      push({ motif: 'widefan', params }, i, i + k + close - 1);
      i += k + close; continue;
    }
    // ---- a solid star eaten by net (Orr 1915, Plate No. 10): sc wedges growing by 2 between ch gaps,
    // then each round two end stitches of each wedge become posts of a growing net
    const STAR_GROW = /^E\[S\]@st G\[S\*\]@st ch G\[S\*\]@st$|^E\[S\*\]@st G\[S\*\]@st ch G\[S\*\]@st$/;
    const STAR_TRADE = /^E\[S\*\]@st ch (E\[S\]@st ch|\(E\[S\]@st ch\)\+)$/;
    if (i > 0 && STAR_GROW.test(r.key) && nx && (STAR_GROW.test(nx.key) || STAR_TRADE.test(nx.key))) {
      let g = 1;
      while (i + g < rs.length && rs[i + g].repeats === r.repeats && STAR_GROW.test(rs[i + g].key)) g++;
      let t = 0;
      while (i + g + t < rs.length && rs[i + g + t].repeats === r.repeats && STAR_TRADE.test(rs[i + g + t].key)) t++;
      // the last trade leaves single-sc points: the net is all the round has (the same key as a mesh)
      if (t && i + g + t < rs.length && rs[i + g + t].key === 'E[S]@st ch' && rs[i + g + t].repeats % r.repeats === 0) t++;
      if (t) {
        push({ motif: 'meshstar', params: { ch: L || 2, grow: g, rounds: g + t } }, i, i + g + t - 1);
        i += g + t; continue;
      }
    }
    // ---- Corticelli No. 449's open star: a fan of dc on each spoke, then wedges widened by 2 dc at
    // both ends a round while the bars between shorten (the first time: 2 dc in each stitch), the
    // last round perhaps opening a ch-2 hole in each wedge
    const LONE = /^E\[T\]@st ch$/;
    const DOUBLE = /^\(G\[T\*\]@st G\[T\*\]@st\)\+ ch$/, WIDER = /^E\[T\*\]@st \(G\[T\*\]@st\)\+ ch \(G\[T\*\]@st\)\+$/;
    const HOLE = /^E\[T\*\]@st \(G\[T\*\]@st\)\+ ch \(G\[T\*\]@st\)\+ E\[T\*\]@st ch$/;
    if (i > 0 && r.key === 'G[T*]@st ch' && LONE.test(rs[i - 1].key) && nx && (DOUBLE.test(nx.key) || WIDER.test(nx.key)) && nx.repeats === r.repeats) {
      let k = 1;
      while (i + k < rs.length && k < 6 && rs[i + k].repeats === r.repeats && (DOUBLE.test(rs[i + k].key) || WIDER.test(rs[i + k].key))) k++;
      const hole = i + k < rs.length && k < 6 && rs[i + k].repeats === r.repeats && HOLE.test(rs[i + k].key) ? 1 : 0;
      const g = groups(u)[0];
      const params: RoundParams = { fan: g ? stitchesIn(g) : 4, rounds: k + hole, ...(hole ? { hole: 1 } : {}) };
      for (let j = 0; j < k + hole; j++) params[`ch@${j}`] = chains(rs[i + j].unit)[0]?.n ?? 4;
      push({ motif: 'wedgefan', params }, i, i + k + hole - 1);
      i += k + hole; continue;
    }
    // ---- stacked spokes (Corticelli No. 449, Rnds 3–6): each spoke into the spoke below, as many as
    // below — the spokes layer would put them in the spaces
    if (i > 0 && LONE.test(r.key) && LONE.test(rs[i - 1].key) && r.repeats === rs[i - 1].repeats && runs(u)[0]?.skip === 0) {
      push({ motif: 'stackspokes', params: { st: H(firstBase(u)), ch: L } }, i, i);
      i++; continue;
    }
    // ---- one round each
    const one = single(r, rs[i - 1], n, notes);
    push(one.spec, i, i, one.how);
    i++;
  }
  const spec: DoilySpec = {
    symmetry: n, rounds: layers.map((l) => l.spec), terms: pattern.terms === 'UK' ? 'UK' : 'US',
    title: `After ${pattern.short}`,
    notes: `A reconstruction, by the designer's layers, of ${pattern.credit} (corpus: ${pattern.slug}); not the original pattern.`,
  };
  // a spoked centre of several spokes a repeat (Beeton's 8-, 10- and 12-spoke wheels) is written
  // with every spoke only by engine 2; before it, one spoke a repeat and a transition round to make
  // up the count. Rows read as rounds keep the old writing (their first row is no real centre).
  const c0 = spec.rounds[0];
  if (!piece.rows && c0?.motif === 'centre' && c0.params?.style === 'spoked' && Number(c0.params.per ?? 1) > 1) spec.engine = 2;
  return { slug: pattern.slug, spec, layers, notes };
}

function single(r: MinedRound, prev: MinedRound | undefined, n: number, notes: string[]): { spec: RoundSpec; how: LayerFrom['how'] } {
  const u = r.unit;
  const L = chains(u)[0]?.n ?? 0;
  const h = H(firstBase(u));
  // A tier worked behind the round before (into an earlier round, notation.md 3.13: layered
  // petals) is anchored on that earlier round, so its count per repeat says nothing about the round
  // the designer will work it on: the designer stacks every round on the one before, so the loops
  // go on top of the petals, spread by the designer.
  const behind = r.behind !== undefined && prev !== undefined;
  if (behind) notes.push(`${r.label}: worked behind the round before, into the stitches of an earlier round (a layered tier); the designer works it on top of the round before, with its own number of anchors.`);
  const per: RoundParams = r.repeats % n === 0 && !behind ? { per: r.repeats / n } : {};
  const approx = (spec: RoundSpec, why: string) => { notes.push(`${r.label}: ${r.words} — ${why}.`); return { spec, how: 'approx' as const }; };
  const k = r.key;
  // shells set in the gaps of a solid round, a slip stitch in the gap between (Priscilla Fig. 67 Rnd 4)
  if (/^SOLID\[[A-Z]+sl\]/.test(k) && /sl st in next st/.test(r.words) && /\b(7|8|9|1[0-2]) (dc|tr) in next st/.test(r.words) && prev && /^(SOLID|RING|FILL)\[/.test(prev.key) && r.repeats % n === 0) {
    const size = r.stitches / r.repeats;
    if (Number.isInteger(size) && size >= 7 && size <= 12) return { spec: { motif: 'gapshells', params: { st: h === 'tr' ? 'tr' : 'dc', size, per: r.repeats / n } }, how: 'exact' };
  }
  if (/^SOLID\[/.test(k)) {
    const inc = prev && /^(SOLID|RING|FILL)\[/.test(prev.key) ? (r.stitches - prev.stitches) / n : NaN;
    if (k.endsWith('+colour')) notes.push(`${r.label}: worked in two colours; the doily designer has one colour (the Mandala mode has a colour per round).`);
    return Number.isInteger(inc) && inc >= 0 ? { spec: { motif: 'solid', params: { st: h, inc } }, how: 'exact' } : approx({ motif: 'solid', params: { st: h } }, 'a solid band with the increases the solver chooses');
  }
  if (/^FILL\[ST\]/.test(k)) {
    const g = groups(u)[0];
    // a band worked into every chain of the loops and every stitch between (not one fan per loop):
    // the size of its one group says nothing about a fan, so the solver chooses the scallops
    if (!fanEnds(r) && u.some((t) => (t.t === 'E' || t.t === 'G') && t.into === 'ch')) {
      notes.push(`${r.label}: a band worked into each chain of the loops and each stitch between; the designer's scallops stand in (it works into the loops, not into their chains).`);
      return { spec: { motif: 'fans', params: { form: 'scallop', ch: 0 } }, how: 'approx' };
    }
    return { spec: { motif: 'fans', params: { form: 'scallop', size: g ? stitchesIn(g) : 7, ch: 0 } }, how: 'approx' };
  }
  if (/^FILL\[/.test(k)) {
    const prevCh = prev ? chains(prev.unit).reduce((a, c) => a + c.n, 0) * prev.repeats : 0;
    const prevSt = prev?.stitches ?? 0;
    const f = prevCh ? Math.round(((r.stitches - prevSt) / prevCh) * 100) / 100 : 1;
    return approx({ motif: 'solid', params: { st: h, fill: f } }, 'a solid band over the loops (the designer\'s band also works into the stitches between)');
  }
  if (k === 'E[S]@st ch' || k === 'G[S]@sp ch') {
    // the designer's anchors pass over at most 3 stitches: loops spread wider than that keep the
    // technique, with as many loops as the round below takes (pinning the count would not fit)
    const wide = runs(u).some((t) => t.skip > 3);
    if (wide) notes.push(`${r.label}: ${r.words} — the loops pass over more stitches than the designer's mesh does (at most 3); the designer chooses how many loops.`);
    return { spec: { motif: 'mesh', params: { ch: L, ...(wide ? {} : per) } }, how: wide ? 'approx' : 'exact' };
  }
  if (isSpoke(r)) return { spec: { motif: 'spokes', params: { st: h, ch: L, ...per } }, how: 'exact' };
  if (k === 'G[T,c,T]@sp ch' || k === 'G[T,c,T]@st ch') {
    const g = groups(u)[0];
    const inner = (g?.items.find((x) => x.k === 'ch') as { n: number } | undefined)?.n ?? 1;
    return { spec: { motif: 'vstitch', params: { gap: inner, ch: L, ...per } }, how: 'exact' };
  }
  if (k === 'G[T*]@sp ch' || k === 'G[T*]@sp') {
    const g = groups(u)[0];
    return { spec: { motif: 'shells', params: { size: g ? stitchesIn(g) : 5, gap: 0, ch: L, alt: 0, ...per } }, how: 'exact' };
  }
  if (k === 'G[S*,p,S*]@sp ch') {
    const g = groups(u)[0]!;
    const p = (g.items.find((x) => x.k === 'picot') as { n: number } | undefined)?.n ?? 3;
    return { spec: { motif: 'picot', params: { fill: Math.floor(stitchesIn(g) / 2), picot: p, ch: L, ...per } }, how: 'exact' };
  }
  if (k === 'E[S*]@st p') {
    const p = (u.find((t) => t.t === 'P') as { n: number } | undefined)?.n ?? 3;
    return { spec: { motif: 'picot', params: { picot: p, ch: 0, ...per } }, how: 'exact' };
  }
  // picot-studded loops: one short stitch anchors each loop (not a shell between the loops)
  if (/\(ch p\)\+|ch p ch/.test(k) && [...groups(u), ...runs(u)].every((t) => (t.t === 'E' ? t.n === 1 && heightOf(t.base) === 'S' : t.items.length === 1 && t.items[0].k === 'st' && t.items[0].n === 1 && heightOf(t.items[0].base) === 'S'))) {
    const pics = u.filter((t) => t.t === 'P') as { n: number }[];
    const anchors = Math.max(1, u.filter((t) => t.t === 'G' || t.t === 'E').length);
    const cs = chains(u).map((c) => c.n);
    const a = Math.min(...cs), mid = Math.max(...cs) > a ? Math.max(...cs) : 0;
    // one sc per loop: the loops around are the round's stitches
    const perAll: RoundParams = r.stitches % n === 0 ? { per: r.stitches / n } : {};
    return { spec: { motif: 'picotloops', params: { picots: pics.length / anchors, ch: a, mid, picot: pics[0]?.n ?? 5, ...perAll } }, how: 'exact' };
  }
  if (/G\[T\]@sp (\(p\)\+|p p p)/.test(k)) {
    const pics = u.filter((t) => t.t === 'P') as { n: number }[];
    return { spec: { motif: 'trefoil', params: { st: H(firstBase(groups(u).length ? [groups(u)[0]] : u)), picots: pics.length, picot: pics[0]?.n ?? 5, ch: L || 3 } }, how: 'exact' };
  }
  if (/@own/.test(k)) {
    const g = groups(u).find((x) => x.into === 'own');
    const ch = (g?.items.find((x) => x.k === 'ch') as { n: number } | undefined)?.n ?? 7;
    const tall = g?.items.some((x) => x.k === 'st' && /^(tr|dtr)/.test(plainOf(x.base))) ? 'tr' : 'dc';
    return { spec: { motif: 'points', params: { ch, tall, ...per } }, how: 'exact' };
  }
  if (/^G\[[ST]\]@picot ch$/.test(k)) return { spec: { motif: 'picotjoin', params: { crown: 0, st: h, ch: L } }, how: 'exact' };
  if (/^E\[tog\]@st ch$/.test(k)) {
    const e = runs(u)[0];
    const m = /^([a-z]+)(\d+)tog/.exec(e.base);
    return { spec: { motif: 'gathered', params: { base: m?.[1] === 'tr' || m?.[1] === 'dtr' ? 'tr' : 'dc', legs: Number(m?.[2] ?? 3), ch: L, ...per } }, how: 'exact' };
  }
  if (/^G\[S,c,S\]@sp ch (G\[S\]@sp ch|\(G\[S\]@sp ch\)\+)$/.test(k)) {
    const g = groups(u)[0];
    const point = (g?.items.find((x) => x.k === 'ch') as { n: number } | undefined)?.n ?? 5;
    return { spec: { motif: 'pointmesh', params: { point, bar: L || 1, every: groups(u).length } }, how: 'exact' };
  }
  // a pair of tall stitches, a chain window, a stitch passed over (Fig. 80 Rnd 28): the pair mesh
  if (k === 'E[T*]@st ch' && runs(u).length === 1 && runs(u)[0].n === 2 && (h === 'dc' || h === 'tr')) {
    const sk = runs(u)[0].skip;
    return { spec: { motif: 'pairmesh', params: { st: h, ch: L, ...(sk === 1 || sk === 2 ? { skip: sk } : {}) } }, how: 'exact' };
  }
  if (/^E\[[ST]\*\]@st ch$/.test(k)) return { spec: { motif: 'wedges', params: { st: h === 'sc' ? 'sc' : 'dc', width: runs(u)[0]?.n ?? 5, ch: L, rounds: 1 } }, how: 'exact' };
  // a shell opened by a chain, `(3 tr, ch 3, 3 tr)` in a space — on its own (the designer's shells
  // with a gap make exactly this), with sc ends (a petal with a chain tip, `(sc, 2 dc, ch 3, 2 dc,
  // sc)`), or between chain loops anchored by a slip stitch or sc (shell points on loops)
  const sh = gapShell(u);
  if (sh) {
    const shellSpec: RoundSpec = { motif: 'shells', params: { size: sh.size, gap: sh.gap, ch: sh.loop, alt: sh.anchored ? 1 : 0, ...(sh.anchored ? {} : per) } };
    if (k === 'G[T*,c,T*]@sp ch' || k === 'G[T*,c,T*]@sp') return { spec: shellSpec, how: 'exact' };
    return approx(shellSpec, sh.ends
      ? 'a shell opened by a chain stands in for the petal (the designer\'s shells have no sc at their ends)'
      : 'shells opened by a chain, with chain loops between (the designer anchors the loops with sc, not with a slip stitch or a loop)');
  }
  if (r.family === 'rings') return approx({ motif: prev && /^(SOLID|RING|FILL)/.test(prev.key) ? 'mesh' : 'solid' }, 'rings made mid-round (a chain closed on itself), filled in a later round: no designer layer makes them (the tatting ring round covers each ring as it is made); a plain round stands in');
  if (r.family === 'loops' || r.family === 'mesh-variant') return approx({ motif: 'mesh', params: { ...(L ? { ch: L } : {}) } }, 'a plain chain-loop mesh');
  if (r.family === 'shells') return approx({ motif: 'shells' }, 'shells chosen by the solver');
  if (r.family === 'picot-loops' || r.family === 'picot-arches' || r.family === 'picot-band') return approx({ motif: 'picot' }, 'a picot edge');
  if (r.family === 'clusters') return approx({ motif: 'clusters' }, 'a round of clusters');
  if (r.family === 'fans') return approx({ motif: 'fans', params: { form: 'scallop' } }, 'scallops');
  return approx({ motif: prev && /^(SOLID|RING|FILL)/.test(prev.key) ? 'mesh' : 'solid' }, 'no designer layer makes this round; a plain round stands in');
}

/* ------------------------------------------------------------------ comparison */

export function compareReconstruction(rec: Reconstruction, piece: MinedPiece, params: ParamSet, result?: GenerateResult): Comparison {
  const r = result ?? generateDoily(rec.spec, params);
  const out: RoundMatch[] = [];
  const warnings = r.warnings.filter((w) => /skipped|could not|Compiler/.test(w));
  if (!r.pattern) return { rounds: piece.rounds.map((x) => ({ label: x.label, source: x.words, match: 'missing' as const })), added: 0, exact: 0, technique: 0, total: piece.rounds.length, warnings };
  const g = r.pattern.graph;
  const seqs = buildSequences(g);
  const made = r.rounds.map((gr, i) => ({ gr, sig: roundSignature(g, i, seqs) }));
  let added = 0;
  rec.layers.forEach((layer, li) => {
    const mine = made.filter((m) => m.gr.source === li && !m.gr.auto);
    added += made.filter((m) => m.gr.source === li && m.gr.auto).length;
    for (let k = layer.from; k <= layer.to; k++) {
      const src = piece.rounds[k];
      const m = mine[k - layer.from];
      if (!m?.sig) { out.push({ label: src.label, source: src.words, match: 'missing' }); continue; }
      // colour is not a stitch structure: the same round in one colour is the same technique
      const same = m.sig.key === src.key || m.sig.key === src.key.replace(/\+colour$/, '');
      const exact = same && m.sig.key === src.key && m.sig.repeats === src.repeats && JSON.stringify(m.sig.numbers) === JSON.stringify(src.numbers);
      out.push({ label: src.label, source: src.words, made: m.sig.words, match: exact ? 'exact' : same ? 'technique' : 'different' });
    }
  });
  return {
    rounds: out, added, warnings,
    exact: out.filter((x) => x.match === 'exact').length,
    technique: out.filter((x) => x.match === 'exact' || x.match === 'technique').length,
    total: out.length,
  };
}

/** Mine one pattern text's first piece without the rest of the corpus (for tests and the app). */
export function sourceSignatures(text: string) {
  const c = compilePattern(text);
  if (!c.pattern) return [];
  const g = c.pattern.graph;
  const s = buildSequences(g);
  return g.rounds.map((_, i) => roundSignature(g, i, s));
}
