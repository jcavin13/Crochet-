/** A pattern of the village on its card form, wherever it is opened: known by its `source:` line, and only while its stitches are still the ones written then. */
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { simConfig } from '../params';
import { buildNetwork, type Network } from '../sim';
import { designOf } from './code';
import { planPiece } from './plan';
import { openings, raise } from './raise';
import type { Plan, V3 } from './types';

export interface Laid { plan: Plan; network: Network; positions: Float32Array; glows: V3[][] }
const known = new WeakMap<object, Laid | null>();
/** Null for every other pattern, and for one whose rounds somebody has changed. */
export function laidOut(p: Pick<Pattern, 'meta' | 'graph'>): Laid | null {
  const had = known.get(p.graph); if (had !== undefined) return had;
  let out: Laid | null = null;
  try {
    const design = designOf(p.meta.source, p.meta.params), plan = design ? planPiece(design) : null, own = plan?.poses ? compilePattern(plan.text).pattern?.graph : undefined, g = p.graph;
    const same = !!own && own.nodes.length === g.nodes.length && own.rounds.length === g.rounds.length && own.nodes.every((n, i) => { const m = g.nodes[i]; return m.type === n.type && m.round === n.round && m.loop === n.loop && m.into.length === n.into.length && m.into.every((a, k) => { const b = n.into[k]; return 'node' in a ? 'node' in b && a.node === b.node : 'space' in b && a.space === b.space; }); });
    if (same && plan?.poses) { const network = buildNetwork(g, plan.params, simConfig), X = raise(network, plan.poses); out = { plan, network, positions: Float32Array.from(X), glows: openings(network, plan.poses, X) }; }
  } catch { out = null; }
  known.set(p.graph, out);
  return out;
}
