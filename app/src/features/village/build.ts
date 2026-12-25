/**
 * The page's heavy work: a piece planned, its pattern read, its stitches put in their places. Houses and what goes with them are laid on their
 * card (core/village/raise.ts); stuffed pieces and lace on forms go through the app's own solvers. Pure but for the time it takes.
 */
import { parseForms } from '@/core/form/shape';
import { colorOf } from '@/core/graph';
import { compilePattern } from '@/core/notation';
import { simConfig } from '@/core/params';
import { buildNetwork, closedParts, formParts, setupForm, setupStuffing, setupToy, type ClosedSurface, type FormReport, type Network, type ShownDetail } from '@/core/sim';
import { openings, planPiece, raise, type PieceDesign, type Plan, type V3 } from '@/core/village';
import { categoryKey, diameterFor, estimateYarn } from '@/core/yarn';

/** Yarn for one piece, by the pattern's own letter; with the usual allowance. */
export interface YarnUse { key: string; meters: number; grams: number }
export interface Built {
  key: string;
  plan: Plan;
  /** what the check of the written pattern says; nothing when all is well */
  problems: string[];
  network: Network;
  positions: Float32Array;
  /** the yarn's letter of every stitch */
  inks: (string | null)[];
  glows: V3[][];
  filling: ClosedSurface[];
  details: ShownDetail[];
  /** lace on a form: the form */
  forms?: { report: FormReport; names: string[] };
  stitches: number;
  yarn: YarnUse[];
  /** milliseconds */
  ms: number;
}
export type Answer = { ok: true; built: Built } | { ok: false; message: string };
/** Beyond this many stitches a piece is too much to draw among others. */
export const TOO_MANY = 12000;

/** What decides the stitches of a piece: not its name, nor its colours, nor the number it was drawn from. */
export function keyOf(d: PieceDesign): string {
  if (d.what === 'text') return `text ${d.text}`;
  if (d.what === 'animal') { const { title: _t, colours: _c, ...rest } = d.animal; return `animal ${JSON.stringify(Object.entries(rest).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)))}`; }
  const { title: _t, colours: _c, seed: _s, ...rest } = d;
  return JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)));
}
/** The yarns a text names, by letter. */
export function inksOf(text: string): Record<string, { name: string; hex: string }> {
  const out: Record<string, { name: string; hex: string }> = {}, line = /^colou?rs: (.*)$/m.exec(text)?.[1] ?? '';
  for (const c of line.split(';')) { const m = /^\s*(\S+)\s+(.*?)\s*(#[0-9a-fA-F]{6})\s*$/.exec(c); if (m) out[m[1]] = { name: m[2] || 'Yarn', hex: m[3] }; }
  return out;
}

export interface Kept { positions: Float32Array; details: ShownDetail[]; forms?: FormReport }

/** `kept`: how a stuffed piece or lace on a form came out before, so that it is not worked out again. */
export function build(d: PieceDesign, kept?: Kept, until?: (k: Kept) => void): Answer {
  const t0 = performance.now();
  try {
    const plan = planPiece(d), c = compilePattern(plan.text), problems = c.diagnostics.filter((x) => x.severity !== 'info').map((x) => x.message);
    if (!c.pattern) return { ok: false, message: `The pattern does not come out: ${problems[0] ?? 'unknown reason'}` };
    const graph = c.pattern.graph;
    if (graph.nodes.length > TOO_MANY) return { ok: false, message: `This has ${graph.nodes.length.toLocaleString('en')} stitches, too many to draw in a village.` };
    const network = buildNetwork(graph, plan.params, simConfig), said = (c.pattern.meta.extra as Record<string, string> | undefined)?.form, forms = said ? parseForms(said) : undefined;
    let positions: Float32Array, filling: ClosedSurface[] = [], details: ShownDetail[] = [], glows: V3[][] = [], report: FormReport | undefined;
    const old = kept?.positions.length === 3 * network.nParticles ? kept : undefined;
    if (plan.poses) { positions = Float32Array.from(raise(network, plan.poses)); glows = openings(network, plan.poses, positions); }
    else if (forms && formParts(network, forms).ok) {
      if (old?.forms) { positions = old.positions; report = old.forms; } else {
        const job = setupForm(network, simConfig, { forms, thread: diameterFor(categoryKey(plan.params.yarn_weight)), quick: true });
        while (job.run() === 'running');
        positions = Float32Array.from(job.positions()); report = job.report()!; until?.({ positions, details: [], forms: report });
      }
    } else {
      const parts = closedParts(network, true, simConfig);
      if (!graph.sewing && !parts.ok) return { ok: false, message: 'This pattern does not say how it stands: it has no parts to stuff and names no form.' };
      if (old) { positions = old.positions; details = old.details; } else {
        const o = { stretch: 0.08, sewn: true } as const, job = graph.sewing ? setupToy(network, simConfig, o, (n, cfg, x) => setupStuffing(n, cfg, x)) : setupStuffing(network, simConfig, o);
        while (job.run(performance.now() + 5000) === 'running');
        positions = Float32Array.from(job.positions()); details = job.report().toy?.details ?? []; until?.({ positions, details });
      }
      if (parts.ok) filling = parts.surfaces.map((x) => x.surface);
    }
    if (!plan.poses) { const m = measure(positions, network.nNodes); for (let k = 2; k < positions.length; k += 3) positions[k] -= m.low; plan.size = m.size; }
    const y = estimateYarn(c.pattern, plan.params), more = y.net.meters > 0 ? y.total.meters / y.net.meters : 1;
    const yarn = (Object.keys(y.byColor ?? {}).length ? Object.entries(y.byColor!) : [['A', y.net] as const]).map(([key, a]) => ({ key, meters: a.meters * more, grams: (a.grams ?? 0) * more })).filter((u) => u.meters > 0.02);
    const drawn = network.project ? ({ ...network, project: { ...network.project, nets: [] } } as Network) : network;
    return { ok: true, built: { key: keyOf(d), plan, problems, network: drawn, positions, inks: graph.nodes.map((n) => colorOf(graph, n.id) ?? null), glows, filling, details, ...(report ? { forms: { report, names: (graph.pieces ?? []).map((p) => p.name) } } : {}), stitches: graph.nodes.length, yarn, ms: performance.now() - t0 } };
  } catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e) }; }
}
function measure(X: Float32Array, n: number): { low: number; size: V3 } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = X[3 * i + k]; if (Number.isFinite(v)) { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } }
  return { low: lo[2], size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] };
}
