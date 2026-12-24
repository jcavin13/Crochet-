// The editor's "Written in" switch: a pattern text in the other stitch terms.
import { compile, stripSrc, type Terms } from '@/core/graph';
import { parse, rewrite } from '@/core/notation';

/**
 * Rewrite notation in US or UK terms, only when it parses without errors and the result compiles to the same graph.
 * Every comment stays where it was, word for word (core/notation/rewrite.ts); the stitch names in it are the writer's own business.
 */
export function convertNotationTerms(text: string, terms: Terms): { ok: true; text: string } | { ok: false; reason: string } {
  const p = parse(text);
  const errs = p.diagnostics.filter((d) => d.severity === 'error');
  if (errs.length) {
    const d = errs[0];
    return { ok: false, reason: `Can't switch to ${terms} terms while the notation has ${errs.length === 1 ? 'an error' : `${errs.length} errors`} (line ${d.line}: ${d.message.replace(/\.$/, '')}). Fix ${errs.length === 1 ? 'it' : 'them'} first.` };
  }
  const out = rewrite(text, { terms, ast: p.ast });
  const before = compile(p.ast);
  if (before.pattern) {
    const after = compile(parse(out).ast);
    if (!after.pattern || JSON.stringify(stripSrc(after.pattern).graph) !== JSON.stringify(stripSrc(before.pattern).graph)) {
      return { ok: false, reason: `Can't switch to ${terms} terms: the converted text would not give the same stitches. The notation is unchanged.` };
    }
  }
  return { ok: true, text: out };
}
