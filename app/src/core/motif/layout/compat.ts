/**
 * Do the motifs that meet in a layout fit each other? For every pair of designs that share a
 * seam: the join points of their sides, counted by the compiler's own functions (core/project
 * `seamCount` / `jaygMatch`, via edgecount.ts) must agree — else the compiled join is
 * E_JOIN_MISMATCH and the verdict says so (ease up to 10 %, else mismatch); then side lengths
 * (blocked, from MotifEdge.sideMm) must agree — within 4 % the seam lies flat, up to 10 % it can
 * be eased in while joining, beyond that it puckers or ruffles. Corner kinds and circles
 * vs polygons are reported too. Each mismatch carries a concrete fix the UI can hand to the
 * Design tab: "re-solve B to N stitches per side" (stitches scale with the side length).
 */
import { SIDES_OF, type MotifDesign } from '../types';
import type { JoinMethodDef } from './join';
import { easingAllowed } from '../../project/joins';
import { METHOD_MAP } from './emit';
import { joinPointCounts } from './edgecount';
import type { LayoutContact, Slot } from './model';

export type CompatVerdict = 'ok' | 'ease' | 'mismatch' | 'points' | 'shape';

export interface MatchFix {
  /** design to change */
  design: string;
  /** design to match */
  matchTo: string;
  sideMm: number;
  stitchesPerSide: number;
  label: string;
}

export interface CompatPair {
  a: string; b: string;
  titleA: string; titleB: string;
  kinds: [string, string];
  seams: number;
  verdict: CompatVerdict;
  sideA: number; sideB: number;
  stitchesA: number; stitchesB: number;
  /** relative side difference */
  diff: number;
  message: string;
  notes: string[];
  fix?: MatchFix;
}

export interface ShapeIssue { kind: string; design: string; title: string; wants: string; has: string; message: string }

export interface CompatReport {
  pairs: CompatPair[];
  shapes: ShapeIssue[];
  /** worst verdict */
  worst: CompatVerdict;
  ok: boolean;
}

import { JOIN_FIT_OK as TOL_OK, JOIN_FIT_EASE as TOL_EASE } from '../../flatness/joinfit'; export { TOL_OK, TOL_EASE };

const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
const rank: Record<CompatVerdict, number> = { ok: 0, points: 1, ease: 2, mismatch: 3, shape: 4 };

export function checkCompat(slots: Slot[], contacts: LayoutContact[], designOf: (slot: number) => MotifDesign | undefined, kindShape: (kind: string) => string, method: JoinMethodDef, mainKind: string): CompatReport {
  const shapes: ShapeIssue[] = [];
  const seenShape = new Set<string>();
  for (const s of slots) {
    if (s.off) continue;
    const d = designOf(s.id);
    if (!d) continue;
    const want = kindShape(s.kind);
    if (want !== 'any' && s.shape !== d.shape && !seenShape.has(`${s.base}|${d.id}`)) {
      seenShape.add(`${s.base}|${d.id}`);
      shapes.push({ kind: s.base, design: d.id!, title: d.title, wants: s.shape, has: d.shape, message: `These slots want a ${s.shape}; ${d.title} is a ${d.shape}. Pick a ${s.shape} for them, or another tiling.` });
    }
  }
  const pairs = new Map<string, CompatPair>();
  for (const c of contacts) {
    const A0 = designOf(c.a), B0 = designOf(c.b);
    if (!A0 || !B0) continue;
    const sa = slots[c.a], sb = slots[c.b];
    // parts are cut from their own design: same edge
    if (A0.id === B0.id || partOf(A0, B0) || partOf(B0, A0)) continue;
    // the reference is the main kind's design
    const swap = sb.base === mainKind && sa.base !== mainKind;
    const [A, B, ka, kb] = swap ? [B0, A0, sb.base, sa.base] : [A0, B0, sa.base, sb.base];
    const key = `${A.id}|${B.id}`;
    const p = pairs.get(key);
    if (p) { p.seams++; continue; }
    pairs.set(key, judge(A, B, [ka, kb], method, c.type));
  }
  const list = [...pairs.values()].sort((x, y) => rank[y.verdict] - rank[x.verdict]);
  let worst: CompatVerdict = 'ok';
  for (const p of list) if (rank[p.verdict] > rank[worst]) worst = p.verdict;
  if (shapes.length) worst = 'shape';
  return { pairs: list, shapes, worst, ok: worst === 'ok' || worst === 'points' };
}

/** `p` is a half / quarter cut from `whole`. */
const partOf = (p: MotifDesign, whole: MotifDesign) => !!p.part && p.part !== 'whole' && (p.parentTitle === whole.id || p.parentTitle === whole.title);

export function judge(A: MotifDesign, B: MotifDesign, kinds: [string, string], method: JoinMethodDef, type: LayoutContact['type'] = 'side'): CompatPair {
  const notes: string[] = [];
  const base = {
    a: A.id!, b: B.id!, titleA: A.title, titleB: B.title, kinds, seams: 1,
    sideA: A.edge.sideMm, sideB: B.edge.sideMm, stitchesA: A.edge.stitchesPerSide, stitchesB: B.edge.stitchesPerSide,
  };
  if (A.shape === 'circle' || B.shape === 'circle' || type === 'point') {
    return { ...base, diff: 0, verdict: 'points', message: `${A.title} and ${B.title} touch at points only: join at the touch points (or join as you go there); the gaps stay open.`, notes };
  }
  const diff = Math.abs(A.edge.sideMm - B.edge.sideMm) / Math.max(A.edge.sideMm, B.edge.sideMm);
  // join points as the compiler counts them (core/project seamCount / jaygMatch), when both designs compile
  const compiled = METHOD_MAP[method.id]?.method;
  const pts = compiled ? joinPointCounts(A, B, compiled === 'as you go' ? 'as you go' : 'seam') : undefined;
  const ptsOff = pts ? pts.a - pts.b : 0;
  const target = pts && ptsOff && pts.stitchUnit
    ? Math.max(1, B.edge.stitchesPerSide + ptsOff)
    : Math.max(1, Math.round((B.edge.stitchesPerSide * A.edge.sideMm) / Math.max(1, B.edge.sideMm)));
  if (method.stitchForStitch && A.edge.stitchesPerSide !== B.edge.stitchesPerSide) {
    notes.push(`${A.title} has ${A.edge.stitchesPerSide} ${A.edge.stitch} per side, ${B.title} ${B.edge.stitchesPerSide} ${B.edge.stitch}: a stitch-for-stitch join has to ease ${Math.abs(A.edge.stitchesPerSide - B.edge.stitchesPerSide)} stitch${Math.abs(A.edge.stitchesPerSide - B.edge.stitchesPerSide) === 1 ? '' : 'es'} in along each side.`);
  }
  if (A.edge.cornerKind !== B.edge.cornerKind && A.edge.cornerKind !== 'none' && B.edge.cornerKind !== 'none') {
    notes.push(`Corners differ (${A.edge.cornerKind === 'ch-sp' ? `ch-${A.edge.cornerChains ?? 2} space` : 'corner stitch'} vs ${B.edge.cornerKind === 'ch-sp' ? `ch-${B.edge.cornerChains ?? 2} space` : 'corner stitch'}): join into the space and the stitch together.`);
  }
  if (SIDES_OF[A.shape] && SIDES_OF[B.shape] && A.edge.stitch !== B.edge.stitch) notes.push(`Edge stitches differ (${A.edge.stitch} vs ${B.edge.stitch}); fine for joining, but the seam heights differ.`);
  const fix: MatchFix | undefined = diff > TOL_OK || ptsOff ? { design: B.id!, matchTo: A.id!, sideMm: A.edge.sideMm, stitchesPerSide: target, label: `Re-solve ${B.title} to ${target} stitches per side` } : undefined;
  if (pts && ptsOff) {
    // the compiler would refuse this join (E_JOIN_MISMATCH) unless it is eased: never "they match"
    const how = compiled === 'as you go' ? 'joined as you go' : `seamed (${compiled})`;
    const ease = easingAllowed(pts.a, pts.b);
    const said = `${A.title}'s side offers ${pts.a} join points (${pts.unit}), ${B.title}'s ${pts.b} when ${how}`;
    if (diff <= TOL_EASE) {
      return {
        ...base, diff, fix, notes,
        verdict: ease ? 'ease' : 'mismatch',
        message: `${said}: ${ease ? `ease the difference in ("easing") or ${fix!.label.toLowerCase()}` : `${fix!.label.toLowerCase()} (or join them with another method)`}.`,
      };
    }
    notes.push(`${said}.`);
  }
  if (diff <= TOL_OK) {
    return { ...base, diff, verdict: notes.length && method.stitchForStitch && A.edge.stitchesPerSide !== B.edge.stitchesPerSide && Math.abs(A.edge.stitchesPerSide - B.edge.stitchesPerSide) > 2 ? 'ease' : 'ok', message: `${A.title} and ${B.title}: sides ${cm(A.edge.sideMm)} and ${cm(B.edge.sideMm)} — they match.`, notes };
  }
  const longer = A.edge.sideMm > B.edge.sideMm ? A.title : B.title;
  if (diff <= TOL_EASE) {
    return { ...base, diff, verdict: 'ease', fix, notes, message: `${A.title}'s side is ${cm(A.edge.sideMm)}, ${B.title}'s is ${cm(B.edge.sideMm)} (${Math.round(diff * 100)} % apart): ease ${longer} in while joining, or ${fix!.label.toLowerCase()}.` };
  }
  return { ...base, diff, verdict: 'mismatch', fix, notes, message: `${A.title}'s side is ${cm(A.edge.sideMm)}, ${B.title}'s is ${cm(B.edge.sideMm)}: the seam will pucker; ${fix!.label.toLowerCase()}.` };
}
