/**
 * The join points of a motif design's side, from its compiled pattern and core/project's own
 * functions (`seamCount`, `jaygCount`, `jaygMatch`) — the planner's compatibility verdict asks the
 * same question the compiler will, so the two can never disagree (spec/project.md 4).
 */
import { compilePattern } from '../../notation';
import { isMismatch, jaygMatch, seamCount, sidesOf, type Side } from '../../project';
import type { Graph } from '../../graph';
import type { MotifDesign } from '../types';
import { pieceBody } from './emit';

export interface EdgeSide { graph: Graph; side: Side }

const CACHE = new Map<string, EdgeSide | null>();

/** A full side of the design compiled as a piece (a half / quarter motif: its first full side), or null. */
export function edgeSide(d: MotifDesign): EdgeSide | null {
  if (!d.text || d.shape === 'circle') return null;
  const part = d.part === 'half' || d.part === 'quarter' ? d.part : 'whole';
  const body = pieceBody(d, part === 'quarter' ? 'half' : part);
  if (part === 'quarter') body[0] = `shape: quarter ${d.shape}`;
  const key = body.join('\n');
  if (CACHE.has(key)) return CACHE.get(key)!;
  const keys = new Set<string>();
  for (const l of body) for (const m of l.matchAll(/\(([A-Z][A-Z0-9]{0,3})\)|\b(?:change to|with)\s+([A-Z][A-Z0-9]{0,3})\b/g)) keys.add(m[1] ?? m[2]);
  const colors = [...keys].map((k) => `${k} ${k} #888888`).join('; ');
  let out: EdgeSide | null = null;
  try {
    const r = compilePattern(`title: edge\nnotation: 2\n${colors ? `colors: ${colors}\n` : ''}\npiece Def:\n${body.join('\n')}\n\nmake Def 1: Def.\n`);
    if (r.pattern) {
      const S = sidesOf(r.pattern.graph, 0);
      const side = S.shape === 'rows' ? S.sides.find((s) => s.kind === 'full' || s.kind === 'top') : S.shape === 'polygon' ? S.sides[0] : undefined;
      if (side) out = { graph: r.pattern.graph, side };
    }
  } catch { out = null; }
  CACHE.set(key, out);
  return out;
}

/**
 * Join points of side B (the piece made later) against side A, exactly as the compiler counts
 * them: seams `seamCount` of each side; join as you go `jaygMatch` (B's points in its own unit
 * against A's). Undefined when either design has no compiled side.
 */
export function joinPointCounts(A: MotifDesign, B: MotifDesign, method: 'as you go' | 'seam'): { a: number; b: number; unit: string; stitchUnit: boolean } | undefined {
  const ea = edgeSide(A), eb = edgeSide(B);
  if (!ea || !eb) return undefined;
  if (method === 'seam') return { a: seamCount(ea.graph, ea.side), b: seamCount(eb.graph, eb.side), unit: 'stitches and chains', stitchUnit: true };
  const mt = jaygMatch(eb.side, ea.side);
  if (isMismatch(mt)) return { a: mt.countNb, b: mt.countX, unit: mt.unit, stitchUnit: mt.unit === 'stitches' && !mt.reason };
  return { a: mt.countNb, b: mt.countX, unit: mt.unit, stitchUnit: mt.unit === 'stitches' };
}
