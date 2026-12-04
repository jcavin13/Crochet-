/**
 * Blocking pins of a project (viewer, SPEC_NOTES "Blocking an outline piece" for assemblies): with a
 * border, its outermost round at its reference positions round the assembly (outlinePins); without
 * one, the assembly's outline points — every outer corner and the middle of every free side of the
 * boundary pieces (core/project `assemblyPerimeter`) — at their positions in the assembly frame
 * (the pieces' reference layouts put together, project.ts `assemblyReference`). The pieces'
 * interiors relax. Null when the pieces have no layout (circles, pieces without an outline).
 */
import { entryAnchor } from '../graph/targets';
import { assemblyPerimeter } from '../project/perimeter';
import type { Network } from './network';
import { outlinePins } from './outline';
import type { BlockPin } from './blocking';

export function projectPins(net: Network): BlockPin[] | null {
  const pr = net.project;
  if (!pr) return null;
  if (net.outline) return outlinePins(net);
  const g = net.graph;
  let per;
  try { per = assemblyPerimeter(g); } catch { return null; }
  if (per.problems.length || !per.entries.length) return null;
  const pick = new Set<number>();
  const nodeOf = (k: number): number[] => {
    const a = entryAnchor(per.entries[k]);
    if ('space' in a) return g.spaces[a.space].chains;
    return [a.node];
  };
  per.entries.forEach((e, k) => { if (e.corner) for (const i of nodeOf(k)) pick.add(i); });
  for (const sd of per.sides) for (const i of nodeOf(Math.round((sd.from + sd.to) / 2))) pick.add(i);
  const pins: BlockPin[] = [];
  for (const i of [...pick].sort((a, b) => a - b)) if (pr.hasQ[i]) pins.push({ node: i, x: pr.qx[i], y: pr.qy[i] });
  return pins.length >= 3 ? pins : null;
}
