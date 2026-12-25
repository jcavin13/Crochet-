/** Whether a pattern is one of the mathematical pieces, known by its `source:` line and its stitches. */
import type { Graph, Pattern } from '@/core/graph';
import { planMaths, readSource, type MathDesign } from '@/core/maths';
import { compilePattern } from '@/core/notation';

const known = new WeakMap<Graph, MathDesign | null>();
const stitches = (g: Graph) => g.nodes.map((n) => `${n.type}${n.into.map((a) => ('node' in a ? `${a.node}${a.part ?? ''}` : `s${a.space}`)).join('+')}`).join(' ');
/** The design a pattern was made from, if its stitches are still the same. */
export function mathsOf(p: Pick<Pattern, 'meta' | 'graph'>): MathDesign | null {
  const had = known.get(p.graph); if (had !== undefined) return had;
  const d = readSource(p.meta.source, p.meta.params); let out: MathDesign | null = null;
  if (d) { const own = compilePattern(planMaths(d).text).pattern; if (own && stitches(own.graph) === stitches(p.graph)) out = d; }
  known.set(p.graph, out); return out;
}
