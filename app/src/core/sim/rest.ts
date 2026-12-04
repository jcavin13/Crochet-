/**
 * P12 — an assembled project resting on a table (lab/SPEC_NOTES.md P12; spec/project.md 5). A
 * joined blanket has no bending stiffness across its joins (N13: a seam is a free hinge), so at the
 * reference tolerances a motif can settle rippled at the energy of the flat state — a zero-energy
 * mode about the join lines, which no blanket lying on anything shows. Each piece's class in a
 * project's report is therefore judged on the relaxed assembly laid on a table: levelled
 * (its least-variance direction to +z), the table plane just below its lowest particle, a weak
 * uniform weight and the table's one-sided penalty (table.ts) added to the springs, relaxed again.
 * Floppy (zero-stiffness) modes lie down; a real cup or ruffle still rises, because flattening it
 * would stretch the fabric, which costs far more than the weight pays. The joins, the border and
 * the whole assembly keep the free state's verdicts (a seam's own wave and strain are judged where
 * nothing presses them flat). Line by line in lab/src/crolab/project.py (`rest_on_table`).
 */
import { Lbfgs, springEnergy } from './lbfgs';
import type { Network } from './network';
import { addTableEnergy, type TableOptions } from './table';
import { gather, scatter, subProblem } from './solve';
import { levelled, levelOf } from './projectGrow';

/** The relaxed positions X (not changed) rested on a table; returns new positions. */
export function restOnTable(net: Network, X: Float64Array, opts: { gtol?: number; maxIter?: number; table?: TableOptions } = {}): Float64Array {
  const n = net.nParticles;
  const lev = levelled(X, levelOf(X, net.nNodes));
  let zmin = Infinity;
  for (let p = 0; p < n; p++) if (!Number.isNaN(lev[3 * p + 2])) zmin = Math.min(zmin, lev[3 * p + 2]);
  if (!Number.isFinite(zmin)) return Float64Array.from(X);
  for (let p = 0; p < n; p++) if (!Number.isNaN(lev[3 * p + 2])) lev[3 * p + 2] -= zmin;
  const mask = new Uint8Array(n);
  for (let p = 0; p < n; p++) mask[p] = Number.isNaN(lev[3 * p]) ? 0 : 1;
  const sub = subProblem(net, mask);
  const t = { ...(opts.table ?? {}), z0: opts.table?.z0 ?? 0 };
  const fg = (x: Float64Array, g: Float64Array) => addTableEnergy(x, g, springEnergy(sub.springs, x, g), t);
  const opt = new Lbfgs(fg, gather(lev, sub.idx), { gtol: opts.gtol ?? 1e-8, maxIter: opts.maxIter ?? 50000 });
  opt.run();
  const out = Float64Array.from(lev);
  scatter(out, sub.idx, opt.x);
  return out;
}
