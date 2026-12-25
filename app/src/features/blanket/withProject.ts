// designBlanket plus, for motif blankets, the compiled multi-piece project (worker and fallback).
import { designBlanket, type BlanketDesign, type BlanketSpec } from '@/core/blanket';
import { copyIn, designInTerms } from '@/core/notation';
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

/** The parts of a blanket's own pattern (`design.text`: each under a line `# Body`, `# Border` …) as they stand in its text in these terms. */
export function sectionsIn(design: BlanketDesign, terms: 'US' | 'UK'): BlanketDesign['sections'] {
  if (terms === 'US') return design.sections;
  const lines = designInTerms(design.text, terms).split('\n'), parts = design.sections.filter((s) => s.kind !== 'header' && s.kind !== 'joining');
  let from = 0;
  const starts = parts.map((s) => (from = lines.indexOf(`# ${s.title}`, from) + 1));
  const text = (a: number, b?: number) => lines.slice(a, b).join('\n').trim();
  return design.sections.map((s) => {
    if (s.kind === 'joining') return { ...s, text: copyIn(s.text, terms) };
    if (s.kind === 'header') return { ...s, text: text(0, (starts[0] || 1) - 1) };
    const k = parts.indexOf(s);
    return starts[k] ? { ...s, text: text(starts[k], starts[k + 1] ? starts[k + 1] - 1 : undefined) } : s;
  });
}
