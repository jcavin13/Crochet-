/** What is left to do when the last stitch of a stuffed animal is made: its sewing lines, one step each (spec/project.md 3). */
import type { Pattern } from '../graph/types';
import { parse, sewingText } from '../notation';

export function sewingSteps(pattern: Pattern): string[] {
  if (!pattern.graph.sewing || !pattern.notation) return [];
  return (parse(pattern.notation).ast.project?.sections ?? []).flatMap((s) => {
    if (s.kind !== 'sew' && s.kind !== 'hold' && s.kind !== 'detail') return [];
    const t = sewingText(s).replace(/\.$/, '');
    return [`${t[0].toUpperCase()}${t.slice(1)}`];
  });
}
