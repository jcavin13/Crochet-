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
