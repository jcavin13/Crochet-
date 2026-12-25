/**
 * The page's heavy work: a piece planned, its pattern read, its stitches laid on their form. Done in a Web Worker (village.worker.ts), or on
 * the page where there are none. Pure but for the time it takes.
 */
import { colorOf } from '@/core/graph';
import { compilePattern } from '@/core/notation';
import { paramSetById, simConfig } from '@/core/params';
import { buildNetwork, closedParts, setupStuffing, setupToy, type ClosedSurface, type Network, type ShownDetail } from '@/core/sim';
import { openings, planPiece, raise, type PieceDesign, type Plan, type V3 } from '@/core/village';

export interface Built {
  key: string;
  plan: Plan;
  /** what the check of the written pattern says; nothing when all is well */
  problems: string[];
  network: Network;
  positions: Float32Array;
  /** the yarn's key of every stitch */
  inks: (string | null)[];
  glows: V3[][];
  filling: ClosedSurface[];
  details: ShownDetail[];
  stitches: number;
  /** milliseconds */
  ms: number;
}
export type Answer = { ok: true; built: Built } | { ok: false; message: string };

/** What decides the stitches of a piece: not its name, nor its colours, nor the number it was drawn from. */
export const keyOf = (d: PieceDesign): string => { const { title: _t, colours: _c, seed: _s, ...rest } = d as PieceDesign & { seed?: number }; return JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1))); };

export function build(d: PieceDesign): Answer {
  const t0 = performance.now();
  try {
    const plan = (d as unknown as { raw?: string }).raw ? ({ design: d, params: paramSetById('dk-3_4.0mm')!, text: (d as unknown as { raw: string }).raw, card: [], size: [80, 80, 100] } as Plan) : planPiece(d), c = compilePattern(plan.text), problems = c.diagnostics.filter((x) => x.severity !== 'info').map((x) => x.message);
    if (!c.pattern) return { ok: false, message: `The pattern does not come out: ${problems[0] ?? 'unknown reason'}` };
    const graph = c.pattern.graph, network = buildNetwork(graph, plan.params, simConfig);
    let positions: Float64Array, filling: ClosedSurface[] = [], details: ShownDetail[] = [], glows: V3[][] = [];
    if (plan.poses) { positions = raise(network, plan.poses); glows = openings(network, plan.poses, positions); } else {
      const job = setupToy(network, simConfig, { stretch: 0.08, sewn: true }, (net, cfg, o) => setupStuffing(net, cfg, o));
      while (job.run(performance.now() + 1000) === 'running');
      positions = job.positions(); const parts = closedParts(network, true, simConfig);
      if (parts.ok) filling = parts.surfaces.map((x) => x.surface);
      details = job.report().toy?.details ?? [];
    }
    const drawn = network.project ? ({ ...network, project: { ...network.project, nets: [] } } as Network) : network;
    return { ok: true, built: { key: keyOf(d), plan, problems, network: drawn, positions: Float32Array.from(positions), inks: graph.nodes.map((n) => colorOf(graph, n.id) ?? null), glows, filling, details, stitches: graph.nodes.length, ms: performance.now() - t0 } };
  } catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e) }; }
}
