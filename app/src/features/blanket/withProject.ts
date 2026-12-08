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
