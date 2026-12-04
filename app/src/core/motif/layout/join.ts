/**
 * Joining plans, in words and numbers — the planner's quick estimate and the fallback for joins
 * with no compiled form (flat braid, chain cord, partial sides). The compiled joins come from
 * the project notation (emit.ts, compiled.ts). Below: instructions are generated from the motifs' edges (MotifEdge), yarn is
 * estimated from join stitch counts (core/yarn) or as a multiple of the seam length for sewn
 * seams, and the assembly order is a plan on the layout graph.
 */
import { stitchParam, type ParamSet } from '../../params';
import { estimateYarnFromCounts } from '../../yarn';
import type { MotifDesign, MotifEdge } from '../types';
import { DEG, type Pt } from './geometry';
import type { LayoutContact, Slot } from './model';
import type { JoinMethodId } from './spec';

export interface JoinMethodDef {
  id: JoinMethodId;
  name: string;
  kind: 'sewn' | 'crochet' | 'jayg' | 'cord' | 'none';
  blurb: string;
  /** seam look */
  look: string;
  suits: string;
  avoid: string;
  /** join allowance between motifs, in sc widths */
  gapW: number;
  /** matches the edges stitch for stitch */
  stitchForStitch: boolean;
  /** sewn: yarn = seam length × this */
  lengthFactor?: number;
}

export const JOIN_METHODS: JoinMethodDef[] = [
  { id: 'whip-blo', name: 'Whip stitch (back loops)', kind: 'sewn', blurb: 'Sewn with a tapestry needle through the back loops of both edges.', look: 'flat; the front loops form a fine raised line', suits: 'solid and granny edges; the flattest sewn seam', avoid: 'picot or shell edges (nothing level to sew through)', gapW: 0, stitchForStitch: true, lengthFactor: 3 },
  { id: 'whip-both', name: 'Whip stitch (both loops)', kind: 'sewn', blurb: 'Sewn through both loops of both edges: sturdier, a little more visible.', look: 'flat, visible diagonal stitches', suits: 'anything that gets heavy use (rugs, bags)', avoid: 'very open lace edges', gapW: 0, stitchForStitch: true, lengthFactor: 3.5 },
  { id: 'mattress', name: 'Mattress stitch', kind: 'sewn', blurb: 'Sewn from the right side, ladder-fashion under the stitch posts, pulled closed: invisible.', look: 'invisible', suits: 'solid edges in a matching colour', avoid: 'chain-space (granny) edges and picots', gapW: 0, stitchForStitch: true, lengthFactor: 2.5 },
  { id: 'slst', name: 'Slip-stitch join', kind: 'crochet', blurb: 'Crocheted: sl st through both edges. From the wrong side it lies flat; from the right side it makes a neat chain line.', look: 'flat chain line', suits: 'all straight edges; quick', avoid: 'tight tension (it puckers: keep it loose)', gapW: 0.3, stitchForStitch: true },
  { id: 'sc-ridge', name: 'Single crochet join (ridge)', kind: 'crochet', blurb: 'Crocheted: sc through both edges held wrong sides together, so a ridge stands up on the right side — a design feature in a contrast colour.', look: 'raised ridge', suits: 'granny and solid edges; outlines every motif', avoid: 'picot edges', gapW: 0.5, stitchForStitch: true },
  { id: 'braid', name: 'Flat braid (zig-zag) join', kind: 'crochet', blurb: 'Crocheted: chain loops zig-zag between the two edges, sl st into each side in turn — a lacy gap between motifs.', look: 'open zig-zag lace', suits: 'granny, lace and shell edges; adds width', avoid: 'pieces that must be firm (bags, rugs)', gapW: 1.6, stitchForStitch: false },
  { id: 'jayg', name: 'Join as you go (JAYG)', kind: 'jayg', blurb: 'Each new motif is joined to the finished ones while you work its last round — no sewing afterwards.', look: 'flat, almost invisible', suits: 'edges with chain spaces (granny); solid edges with the drop-loop method', avoid: 'motifs you want to rearrange later (decide the layout first)', gapW: 0, stitchForStitch: true },
  { id: 'cord', name: 'Chain cord', kind: 'cord', blurb: 'For bunting and garlands: a long chain with each motif joined along its top edge.', look: 'hanging string', suits: 'bunting, garlands', avoid: 'anything flat', gapW: 0, stitchForStitch: false },
  { id: 'none', name: 'Not joined', kind: 'none', blurb: 'Separate pieces (coasters, appliqués): each gets its own edging.', look: '—', suits: 'coaster sets', avoid: '—', gapW: 4, stitchForStitch: false },
];
export const JOIN_BY_ID = Object.fromEntries(JOIN_METHODS.map((j) => [j.id, j])) as Record<JoinMethodId, JoinMethodDef>;

export const NOTATION_NOTE = 'The joins below are the planning estimate in words. The project itself is written in the notation and compiled (Results → Pattern): join as you go, sc seam, sl st seam, whip stitch and mattress are real stitches there, checked side against side; flat braid, chain cord and "not joined" stay in words, not checked.';

/* ------------------------------------------------------------------ edges in words */

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : w.endsWith('ch') ? 'es' : 's'}`;

/** "15 dc along the side, ch-2 corner spaces" */
export function edgeWords(e: MotifEdge): string {
  if (e.sides === 0) return `${e.stitchesPerSide} ${e.stitch} round the edge`;
  const c = e.cornerKind === 'ch-sp' ? `ch-${e.cornerChains ?? 2} corner spaces` : e.cornerKind === 'stitch' ? 'a corner stitch at each corner' : 'no marked corners';
  return `${e.stitchesPerSide} ${e.stitch} along each side, ${c}`;
}

/** The last round's text of a design (for JAYG rewrites), if it can be found. */
export function lastRoundText(d: MotifDesign): string {
  if (d.edge.lastRoundText) return d.edge.lastRoundText;
  const lines = d.text.split('\n').map((l) => l.trim()).filter((l) => /^(rnd|round|r)\s*\d+/i.test(l));
  return lines[lines.length - 1] ?? '';
}

/** Edge with chain spaces along the sides (granny-like), from the last round's text. */
export function spacedEdge(d: MotifDesign): boolean {
  if (d.edge.hasChainSpaces !== undefined) return d.edge.hasChainSpaces;
  const t = lastRoundText(d);
  return /ch-1 sp|ch 1,|\(ch 1/.test(t) || d.bands[d.bands.length - 1]?.texture === 'cluster' || d.bands[d.bands.length - 1]?.texture === 'lace';
}

const cornerIn = (e: MotifEdge) => (e.cornerKind === 'ch-sp' ? `each of the ${e.cornerChains ?? 2} corner ch` : e.cornerKind === 'stitch' ? 'the corner stitch' : 'the end stitch');

/** Per-seam instruction for a method between two edges. */
export function seamText(m: JoinMethodDef, A: MotifDesign, B: MotifDesign, partial = false): string {
  const a = A.edge, b = B.edge;
  const same = A.id === B.id || (a.stitchesPerSide === b.stitchesPerSide && a.stitch === b.stitch);
  const n = a.stitchesPerSide;
  const along = same ? `each of the ${n} ${a.stitch} along the side` : `the ${a.stitchesPerSide} ${a.stitch} of ${A.title} against the ${b.stitchesPerSide} ${b.stitch} of ${B.title}`;
  const ease = a.stitchesPerSide !== b.stitchesPerSide ? ` The counts differ by ${Math.abs(a.stitchesPerSide - b.stitchesPerSide)}: ${Math.abs(a.stitchesPerSide - b.stitchesPerSide) === 1 ? 'once, near the middle' : `${Math.abs(a.stitchesPerSide - b.stitchesPerSide)} times, spread evenly`}, take one stitch of ${a.stitchesPerSide < b.stitchesPerSide ? A.title : B.title} with two of the other.` : '';
  const half = partial ? ' (This side meets two neighbours, half a side each: join to the middle, then carry on into the next motif.)' : '';
  const corners = a.cornerKind === 'ch-sp' && b.cornerKind === 'stitch' ? ` Corners differ: ${A.title} has a ch-${a.cornerChains ?? 2} space, ${B.title} a corner stitch — work into the space and the stitch together.` : '';
  switch (m.id) {
    case 'whip-blo':
    case 'whip-both': {
      const loops = m.id === 'whip-blo' ? 'the back loops only' : 'both loops';
      return `Place the two motifs right sides up, edges touching. With a tapestry needle and the joining yarn, start in ${cornerIn(a)}; whip stitch through ${loops} of each pair of stitches: ${along}, then ${cornerIn(a)} at the far end. Pull each stitch snug, not tight.${ease}${corners}${half}`;
    }
    case 'mattress':
      return `Right sides up, edges side by side. Pass the needle under the top of one stitch on one motif, then under the matching stitch on the other, ladder fashion: ${along}. Every few stitches pull the yarn so the edges close and the seam disappears. Corners: ${cornerIn(a)}.${ease}${corners}${half}`;
    case 'slst':
      return `Hold the motifs right sides together. Join the yarn in ${cornerIn(a)} of both. Working loosely through both edges: 1 sl st in ${cornerIn(a)}, 1 sl st through ${along}, 1 sl st in ${cornerIn(a)} at the far end.${ease}${corners}${half}`;
    case 'sc-ridge':
      return `Hold the motifs wrong sides together (right sides out) so the ridge shows. Join the yarn in the corner of both. Working through both loops of both edges: 1 sc in ${cornerIn(a)}, 1 sc through ${along}, 1 sc in ${cornerIn(a)} at the far end.${ease}${corners}${half}`;
    case 'braid': {
      const k = Math.max(1, Math.round(n / 2));
      return `Both motifs right side up, edges about 1 cm apart. Join the yarn in the corner of the first: sl st in its corner, ch 3, sl st in the corner of the second; *ch 3, skip 1 st on the first motif, sl st in the next st; ch 3, skip 1 st on the second motif, sl st in the next st* ${k} times along the side; end with a sl st in each corner. Keep the chains loose so the zig-zag lies flat.${half}`;
    }
    case 'jayg':
      return 'No separate seam: this side is joined while working the new motif\'s last round (see the rewritten last round below).';
    case 'cord':
      return `Along the top edge of each pennant: sc in each of the ${n} ${a.stitch} and 1 sc in each corner.`;
    default:
      return 'Not joined.';
  }
}

export const POINT_TEXT = 'Circles (and points) touch at a single spot: join each touch point by sewing 4–5 stitches of the two edges together, or join as you go — on the last round of the new motif, at each touch point, remove the hook, insert it through the neighbour\'s stitch, pick up the loop and pull through. The gaps between them stay open (or take small filler motifs).';

/* ------------------------------------------------------------------ yarn */

export interface JoinCost {
  keys: Record<string, number>;
  /** metres for sewn seams and tails (in addition to keys) */
  sewnMeters: number;
  /** total join metres */
  meters: number;
  stitches: number;
  joinPoints: number;
}

const sideOf = (d: MotifDesign) => (d.edge.sides === 0 ? d.edge.sideMm : d.edge.sideMm);

/** Join stitches along one contact. */
function seamStitches(c: LayoutContact, A: MotifDesign, B: MotifDesign): number {
  const f = c.type === 'wrap' ? 1 : Math.min(1, c.length / Math.max(1, sideOf(A)));
  const spp = (A.edge.stitchesPerSide + B.edge.stitchesPerSide) / 2;
  const corner = A.edge.cornerKind === 'ch-sp' ? (A.edge.cornerChains ?? 2) : 1;
  return Math.round(spp * f + corner * Math.max(f, 0.5));
}

export function joinCost(method: JoinMethodDef, contacts: LayoutContact[], designOf: (slot: number) => MotifDesign | undefined, P: ParamSet, seamLines: number, opts: { gapMm?: number; pennants?: number } = {}): JoinCost {
  const keys: Record<string, number> = {};
  const add = (k: string, n: number) => { if (n > 0) keys[k] = (keys[k] ?? 0) + n; };
  let sewnMm = 0, stitches = 0, joinPoints = 0;
  if (method.kind === 'cord') {
    // 30 ch at each end, the gaps, and sc across each pennant top
    const chW = stitchParam(P, 'ch').width;
    const pennants = opts.pennants ?? 0;
    const first = designOf(0);
    const across = first ? first.edge.stitchesPerSide + 2 : 12;
    add('ch', 60 + Math.max(0, pennants - 1) * Math.round((opts.gapMm ?? 30) / chW));
    add('sc', pennants * across);
  } else if (method.kind !== 'none') {
    for (const c of contacts) {
      const A = designOf(c.a), B = designOf(c.b);
      if (!A || !B) continue;
      if (c.type === 'point') {
        joinPoints++;
        if (method.kind === 'sewn') sewnMm += 150; else add('sl st', 4);
        continue;
      }
      const n = seamStitches(c, A, B);
      switch (method.kind) {
        case 'sewn': sewnMm += c.length * (method.lengthFactor ?? 3); break;
        case 'jayg': {
          const pts = spacedEdge(A) ? Math.round(A.edge.stitchesPerSide / 3) + 1 : Math.round(A.edge.stitchesPerSide / 2) + 1;
          add('sl st', pts);
          joinPoints += pts;
          break;
        }
        default:
          if (method.id === 'sc-ridge') add('sc', n);
          else if (method.id === 'slst') add('sl st', n);
          else if (method.id === 'braid') { const k = Math.max(1, Math.round(n / 2)); add('ch', 6 * k + 3); add('sl st', 2 * k + 2); }
      }
      stitches += n;
    }
    // tails: one start and end per continuous seam line
    if (method.kind === 'sewn' || method.kind === 'crochet') sewnMm += seamLines * 2 * 150;
  }
  const crochetM = Object.keys(keys).length ? estimateYarnFromCounts(keys, P).net.meters : 0;
  const knots = Object.values(keys).reduce((a, b) => a + b, 0);
  return { keys, sewnMeters: sewnMm / 1000, meters: crochetM + sewnMm / 1000, stitches: method.kind === 'sewn' ? stitches : knots, joinPoints };
}

/* ------------------------------------------------------------------ assembly order */

export interface JaygEntry {
  slot: number;
  /** 1-based order of making */
  n: number;
  /** sides of this motif joined to finished neighbours */
  joins: { to: number; side: number; name: string }[];
}

export interface AssemblyPlan {
  kind: 'rows-then-columns' | 'strips' | 'spiral' | 'jayg' | 'cord' | 'none';
  /** 1-based number per slot id (0 = not in the plan) */
  order: number[];
  /** numbered steps in words, one per row / motif (the detailed reference) */
  steps: string[];
  /** the same, identical steps compressed ("Rows 1–10: …"), exceptions kept explicit */
  summary: string[];
  jayg?: JaygEntry[];
  /** arrows for the overlay: from a finished neighbour to the motif joined to it */
  arrows: { from: number; to: number }[];
}

/** Compass name of a side from its outward normal. */
export function sideName(s: Slot, side: number): string {
  if (side < 0 || !s.poly.length) return 'edge';
  const p = s.poly[side], q = s.poly[(side + 1) % s.poly.length];
  const mx = (p[0] + q[0]) / 2 - s.cx, my = (p[1] + q[1]) / 2 - s.cy;
  const a = (Math.atan2(my, mx) / DEG + 360) % 360;
  const names = ['right', 'lower right', 'bottom', 'lower left', 'left', 'upper left', 'top', 'upper right'];
  return names[Math.round(a / 45) % 8];
}

/** Rows of slots: by row index, then x. */
function rowsOf(slots: Slot[]): Slot[][] {
  const by = new Map<number, Slot[]>();
  for (const s of slots) { const l = by.get(s.row); if (l) l.push(s); else by.set(s.row, [s]); }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l.sort((a, b) => a.cx - b.cx));
}

export function assemblyPlan(method: JoinMethodDef, slots: Slot[], contacts: LayoutContact[], style: 'grid' | 'strips' | 'spiral'): AssemblyPlan {
  const active = slots.filter((s) => !s.off);
  const order = new Array<number>(slots.length).fill(0);
  const nbrs = new Map<number, { to: number; side: number }[]>();
  for (const c of contacts) {
    (nbrs.get(c.a) ?? nbrs.set(c.a, []).get(c.a)!).push({ to: c.b, side: c.sideA });
    (nbrs.get(c.b) ?? nbrs.set(c.b, []).get(c.b)!).push({ to: c.a, side: c.sideB });
  }
  if (method.kind === 'none') { const steps = ['The pieces are used separately: nothing to join.']; return { kind: 'none', order, steps, summary: steps, arrows: [] }; }
  if (method.kind === 'cord') {
    const seq = active.slice().sort((a, b) => a.cx - b.cx);
    seq.forEach((s, i) => { order[s.id] = i + 1; });
    const steps = [`Make ${seq.length} pennants and weave in the ends.`, 'Chain 30 for the tie.', `Work along the top of pennant 1, then chain the gap, and repeat for pennants 2 to ${seq.length}, left to right.`, 'Chain 30 for the other tie; fasten off.'];
    return { kind: 'cord', order, arrows: [], steps, summary: steps };
  }
  if (method.kind === 'jayg') {
    // serpentine through the rows, always continuing with a motif that touches a finished one
    const rows = rowsOf(active);
    const pref: Slot[] = rows.flatMap((r, i) => (i % 2 ? r.slice().reverse() : r));
    const rank = new Map(pref.map((s, i) => [s.id, i]));
    const done = new Set<number>();
    const seq: Slot[] = [];
    const left = pref.slice();
    while (left.length) {
      let k = left.findIndex((s) => (nbrs.get(s.id) ?? []).some((n) => done.has(n.to)));
      if (k < 0 || !done.size) k = 0;
      // prefer serpentine order among candidates near the front
      const s = left.splice(k, 1)[0];
      done.add(s.id);
      seq.push(s);
    }
    void rank;
    const pos = new Map(seq.map((s, i) => [s.id, i]));
    const entries: JaygEntry[] = seq.map((s, i) => {
      const seen = new Set<number>();
      const joins = (nbrs.get(s.id) ?? []).filter((n) => pos.get(n.to)! < i).filter((n) => { const k = n.side * 100000 + n.to; if (seen.has(k)) return false; seen.add(k); return true; })
        .map((n) => ({ to: n.to, side: n.side, name: sideName(s, n.side) }));
      return { slot: s.id, n: i + 1, joins };
    });
    entries.forEach((e) => { order[e.slot] = e.n; });
    const arrows = entries.flatMap((e) => e.joins.map((j) => ({ from: j.to, to: e.slot })));
    const steps = entries.map((e) => {
      const sides = [...new Set(e.joins.map((j) => j.name))];
      return e.joins.length === 0
        ? `Motif ${e.n}: work it completely${e.n === 1 ? ' (the first motif)' : ' (starts a new piece)'}.`
        : `Motif ${e.n}: join on the last round along its ${sides.join(' and ')} side${sides.length > 1 ? 's' : ''} to motif${e.joins.length > 1 ? 's' : ''} ${[...new Set(e.joins.map((j) => order[j.to]))].join(', ')}.`;
    });
    return { kind: 'jayg', order, steps, summary: jaygSummary(entries, slots), jayg: entries, arrows };
  }
  if (style === 'spiral') {
    const cx = active.reduce((a, s) => a + s.cx, 0) / Math.max(1, active.length), cy = active.reduce((a, s) => a + s.cy, 0) / Math.max(1, active.length);
    const seq = active.slice().sort((a, b) => a.ring - b.ring || Math.atan2(a.cy - cy, a.cx - cx) - Math.atan2(b.cy - cy, b.cx - cx));
    seq.forEach((s, i) => { order[s.id] = i + 1; });
    const rings = [...new Set(seq.map((s) => s.ring))];
    const steps = rings.map((r) => {
      const n = seq.filter((s) => s.ring === r);
      return r === rings[0] ? `Centre: motif${n.length > 1 ? 's' : ''} ${n.map((s) => order[s.id]).join(', ')}${n.length > 1 ? ', joined to each other' : ''}.` : `Ring ${r}: join motifs ${order[n[0].id]}–${order[n[n.length - 1].id]} round the piece, each to the ring inside it and to the motif before it.`;
    });
    return { kind: 'spiral', order, steps, summary: steps, arrows: [] };
  }
  const rows = rowsOf(active);
  let k = 0;
  for (const r of rows) for (const s of r) order[s.id] = ++k;
  const steps: string[] = [];
  const word = style === 'strips' ? 'strip' : 'row';
  const inRow = rows.map((r) => contacts.filter((c) => r.some((s) => s.id === c.a) && r.some((s) => s.id === c.b)).length);
  rows.forEach((r, i) => {
    const inner = inRow[i];
    steps.push(`${cap(word)} ${i + 1}: join motifs ${order[r[0].id]}–${order[r[r.length - 1].id]} into a ${word}${inner ? ` (${inner} seam${inner === 1 ? '' : 's'})` : ''}.`);
  });
  const between: number[] = [];
  for (let i = 1; i < rows.length; i++) {
    between.push(contacts.filter((c) => (rows[i - 1].some((s) => s.id === c.a) && rows[i].some((s) => s.id === c.b)) || (rows[i].some((s) => s.id === c.a) && rows[i - 1].some((s) => s.id === c.b))).length);
    const b = between[i - 1];
    steps.push(`Join ${word} ${i + 1} to ${word} ${i}${b ? ` along one long ${style === 'strips' ? 'zig-zag ' : ''}seam (${b} motif side${b === 1 ? '' : 's'})` : ''}${method.kind === 'sewn' ? ', carrying the yarn across each corner junction' : ''}.`);
  }
  // compressed: runs of identical rows, then runs of identical long seams
  const summary: string[] = [];
  for (const run of runs(rows.map((r, i) => `${r.length}|${inRow[i]}`))) {
    const r = rows[run.from], inner = inRow[run.from];
    const seams = inner ? ` (${inner} seam${inner === 1 ? '' : 's'}${run.to > run.from ? ` per ${word}` : ''})` : '';
    const nums = `motifs ${order[rows[run.from][0].id]}–${order[rows[run.to][rows[run.to].length - 1].id]}`;
    summary.push(run.to > run.from
      ? `${cap(word)}s ${run.from + 1}–${run.to + 1}: join the ${r.length} motifs of each ${word} ${style === 'strips' ? 'end to end' : 'left to right'}${seams} — ${nums}.`
      : `${cap(word)} ${run.from + 1}: join the ${r.length} motif${r.length === 1 ? '' : 's'} ${style === 'strips' ? 'end to end' : 'left to right'}${seams} — ${nums}.`);
  }
  for (const run of runs(between.map(String))) {
    const b = between[run.from];
    const what = b ? ` along one long ${style === 'strips' ? 'zig-zag ' : ''}seam${run.to > run.from ? ' each' : ''} (${b} motif side${b === 1 ? '' : 's'})` : '';
    const carry = method.kind === 'sewn' ? ', carrying the yarn across each corner junction' : '';
    summary.push(run.to > run.from
      ? `Then join ${word} ${run.from + 2} to ${word} ${run.from + 1}, ${word} ${run.from + 3} to ${run.from + 2}${run.to > run.from + 1 ? `, … ${word} ${run.to + 2} to ${run.to + 1}` : ''}${what}${carry} — ${run.to - run.from + 1} long seams.`
      : `Join ${word} ${run.from + 2} to ${word} ${run.from + 1}${what}${carry}.`);
  }
  return { kind: style === 'strips' ? 'strips' : 'rows-then-columns', order, steps, summary, arrows: [] };
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Runs of equal consecutive keys. */
function runs(keys: string[]): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  keys.forEach((k, i) => { const last = out[out.length - 1]; if (last && keys[last.to] === k) last.to = i; else out.push({ from: i, to: i }); });
  return out;
}

/** "2–8, 10, 12–14" (long lists cut short with a count). */
export function numberRanges(nums: number[], max = 6): string {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    parts.push(j > i ? `${s[i]}–${s[j]}` : String(s[i]));
    i = j;
  }
  return parts.length > max ? `${parts.slice(0, max - 1).join(', ')}, … ${parts[parts.length - 1]}` : parts.join(', ');
}

/**
 * JAYG steps grouped by how many sides each motif joins: the first motif (and any that start a
 * new piece), first-row motifs (one side, to the motif before), the first motif of each later row
 * (one side, to the row before), interior motifs (two or more sides) — with counts and numbers.
 */
function jaygSummary(entries: JaygEntry[], slots: Slot[]): string[] {
  const out: string[] = [];
  const by = new Map(slots.map((s) => [s.id, s]));
  const firstRow = Math.min(...entries.map((e) => by.get(e.slot)?.row ?? 0));
  const groups = new Map<string, { label: string; ns: number[]; sides: string[]; joins: number; variants: Map<string, number> }>();
  for (const e of entries) {
    const s = by.get(e.slot);
    const sides = [...new Set(e.joins.map((j) => j.name))].sort();
    const rowsOfJoins = new Set(e.joins.map((j) => by.get(j.to)?.row));
    let label: string;
    if (!e.joins.length) label = e.n === 1 ? 'first' : 'new';
    else if (e.joins.length === 1 && s?.row === firstRow) label = 'row1';
    else if (e.joins.length === 1 && !rowsOfJoins.has(s?.row)) label = 'rowstart';
    else if (e.joins.length === 1) label = 'one';
    else label = `many:${e.joins.length}`;
    // interior motifs are one group whichever sides they join (serpentine rows alternate them)
    const key = label.startsWith('many') ? label : `${label}|${sides.join('+')}`;
    const g = groups.get(key) ?? { label, ns: [], sides, joins: e.joins.length, variants: new Map<string, number>() };
    g.ns.push(e.n);
    const v = sides.join(' and ');
    g.variants.set(v, (g.variants.get(v) ?? 0) + 1);
    groups.set(key, g);
  }
  const rank = (l: string) => (l === 'first' ? 0 : l === 'row1' ? 1 : l === 'rowstart' ? 2 : l === 'one' ? 3 : l.startsWith('many') ? 4 + Number(l.split(':')[1]) : 9);
  const list = [...groups.values()].sort((a, b) => rank(a.label) - rank(b.label) || Math.min(...a.ns) - Math.min(...b.ns));
  const side = (g: { sides: string[] }) => `${g.sides.join(' and ')} side${g.sides.length > 1 ? 's' : ''}`;
  for (const g of list) {
    const c = g.ns.length;
    const nums = numberRanges(g.ns);
    const who = c === 1 ? `Motif ${nums}` : `${c} motifs (${nums})`;
    switch (g.label) {
      case 'first': out.push(`Motif 1, the corner motif: work it completely.`); break;
      case 'new': out.push(`${who}: work completely — each starts a new piece.`); break;
      case 'row1': out.push(`First row — ${who}: join on the last round along the ${side(g)} to the motif before.`); break;
      case 'rowstart': out.push(`First motif of each later row — ${who}: join along the ${side(g)} to the row before.`); break;
      case 'one': out.push(`${who}: join along the ${side(g)} (1 side).`); break;
      default: {
        const vs = [...g.variants.entries()];
        out.push(vs.length === 1
          ? `Interior — ${who}: join along the ${vs[0][0]} sides (${g.joins} sides each).`
          : `Interior — ${who}: join ${g.joins} sides each, to the motif before and the row before — ${vs.map(([k, c]) => `${k}: ${c}`).join('; ')}.`);
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ JAYG last round */

/** The last round rewritten for a motif with `sides` joined sides (1–3), in words. */
export function jaygLastRound(d: MotifDesign, sides: number): string {
  const e = d.edge;
  const last = lastRoundText(d);
  const lead = last ? `Last round as written (${last.replace(/^(rnd|round|r)\s*\d+\s*:\s*/i, '').slice(0, 90)}${last.length > 90 ? '…' : ''}), with these changes. ` : 'Work the last round as written, with these changes. ';
  if (e.sides === 0) return `${lead}At each of the ${sides} touch point${sides > 1 ? 's' : ''} with a finished circle: remove the hook, insert it through the neighbour's stitch from the front, pick up the dropped loop and pull it through, then carry on.`;
  const c = e.cornerChains ?? 2;
  const before = Math.floor(c / 2), after = before;
  const cornerJoin = e.cornerKind === 'ch-sp'
    ? `, instead of ch ${c}: ${before ? `ch ${before}, ` : ''}sl st in the corner space of the finished motif${after ? `, ch ${after}` : ''}`
    : `, work the corner group to its middle stitch, sl st in the corner stitch of the finished motif, then finish the corner group`;
  const sideJoin = spacedEdge(d)
    ? 'along the joined side, instead of each ch 1: sl st in the matching ch-1 space of the finished motif'
    : `along the joined side, after every 2nd ${e.stitch}: remove the hook, insert it from the front through the matching stitch of the finished motif, pick up the dropped loop and pull it through (drop-loop join)`;
  const where = sides === 1 ? 'the one side that meets a finished motif' : sides === 2 ? 'the two sides that meet finished motifs (they share a corner)' : `the ${sides} sides that meet finished motifs`;
  const shared = sides >= 2 ? ` At a corner where three or four motifs meet, sl st into the existing join (the sl st of the earlier corner joins) rather than into a corner space, so all corners meet at one point.` : '';
  return `${lead}On ${where}: at each corner of a joined side${cornerJoin}; ${sideJoin}. Work the other ${e.sides - sides} side${e.sides - sides === 1 ? '' : 's'} as written.${shared}`;
}

/** Distinct continuous seam lines (for tails): contacts grouped by the line they lie on. */
export function seamLineCount(contacts: LayoutContact[]): number {
  const k = new Set<string>();
  for (const c of contacts) {
    if (c.type !== 'side') continue;
    const dx = c.q[0] - c.p[0], dy = c.q[1] - c.p[1];
    let phi = Math.atan2(dy, dx); if (phi < 0) phi += Math.PI; if (phi >= Math.PI - 1e-6) phi -= Math.PI;
    const off = -Math.sin(phi) * c.p[0] + Math.cos(phi) * c.p[1];
    k.add(`${Math.round(phi * 100)}|${Math.round(off / 5)}`);
  }
  return k.size + contacts.filter((c) => c.type === 'wrap').length;
}

export type { Pt };
