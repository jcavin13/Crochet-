// The written line beside the steps. Steps and written line must speak the same language (F1): when the steps are in other terms than the
// pattern, its text is written again in those of the steps, and this says where in it each step and each round stands. The stored
// text is not touched, and a pattern whose rewritten text would not give exactly the same stitches is shown as it was written.
import { placesIn, type Step, type StepList } from '@/core/counter';
import { stripSrc, type Pattern, type Round } from '@/core/graph';
import { compilePattern, rewrite } from '@/core/notation';
import type { PatternAst } from '@/core/notation/ast';
import type { Terms } from '@/store';

export interface Written { text: string; rounds: Round['src'][]; steps: Pick<Step, 'src' | 'repeatSrc'>[] }

/** The text as it stands, with the places the pattern already has. */
export const asWritten = (pattern: Pattern, list: StepList): Written => ({ text: pattern.notation ?? '', rounds: pattern.graph.rounds.map((r) => r.src), steps: list.steps });

// compiling a large pattern again takes a moment: once for each pattern and language
const again = new WeakMap<Pattern, Partial<Record<Terms, { pattern: Pattern; ast: PatternAst } | null>>>();
function rewritten(pattern: Pattern, terms: Terms, ast: PatternAst): { pattern: Pattern; ast: PatternAst } | null {
  const known = again.get(pattern) ?? {};
  if (known[terms] === undefined) {
    let got: { pattern: Pattern; ast: PatternAst } | null = null;
    try {
      const c = compilePattern(rewrite(pattern.notation!, { terms, ast }));
      if (c.pattern && c.ast && JSON.stringify(stripSrc(c.pattern).graph) === JSON.stringify(stripSrc(pattern).graph)) got = { pattern: c.pattern, ast: c.ast };
    } catch { /* it stays as it was written */ }
    known[terms] = got; again.set(pattern, known);
  }
  return known[terms]!;
}

/** The text in the terms of the steps, or null where that cannot be done without a difference. */
export function writtenIn(pattern: Pattern, list: StepList, terms: Terms, ast: PatternAst | null): Written | null {
  if (!pattern.notation || !ast) return null;
  const other = rewritten(pattern, terms, ast);
  if (!other) return null;
  return { text: other.pattern.notation!, rounds: other.pattern.graph.rounds.map((r) => r.src), steps: placesIn(list, { pattern, ast }, other) };
}
