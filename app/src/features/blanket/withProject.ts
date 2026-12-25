// designBlanket plus, for motif blankets, the compiled multi-piece project (worker and fallback).
import { designBlanket, type BlanketDesign, type BlanketSpec } from '@/core/blanket';
import { motifProject } from '@/core/blanket/motifProject';

/** designBlanket, plus the motif blanket as a compiled multi-piece project. */
export function designWithProject(spec: BlanketSpec): BlanketDesign {
  const design = designBlanket(spec);
  if (spec.construction === 'motif') {
    try { design.project = motifProject(spec, design); } catch (e) { console.warn('[blanket] motif project failed', e); }
  }
  return design;
}

/** The text to save / open: a motif blanket's compiled project, else the written pattern. */
export const patternText = (d?: BlanketDesign) => (d?.project?.status === 'ok' ? d.project.text : d?.text ?? '');

/**
 * The stitches of a design, one count for every place that shows it. A motif blanket's are those of
 * the compiled project (the stitch graph: every motif, and the join stitches as they are worked);
 * `design.counts` is the quick estimate from before the project is built: it leaves out the ch 3
 * that counts as a dc in each granny round, and takes the joins from their length.
 */
export function stitchCounts(d: BlanketDesign): { stitches: number; nodes: number; joins?: number; timeMin: number } {
  const t = d.project?.status === 'ok' ? d.project.totals : undefined;
  if (!t) return { stitches: d.counts.stitches, nodes: d.counts.nodes, timeMin: d.timeMin };
  // the same weights as designBlanket: a chain or slip stitch takes 0.4 of a stitch's time
  const quick = d.counts.stitches + (d.counts.nodes - d.counts.stitches) * 0.4;
  return { stitches: t.stitches, nodes: t.nodes, joins: t.joinStitches, timeMin: (d.timeMin * (t.stitches + (t.nodes - t.stitches) * 0.4)) / quick };
}
