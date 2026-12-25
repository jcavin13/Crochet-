/**
 * A pattern text shown in the terms a reader has chosen. One function for every text the app writes itself (the designers), whose notes are
 * its own words too: the pattern goes through the printer (`rewrite`: the stitches stay the same), the notes (`#` and `notes:`) through
 * `copyIn`. A text that a person wrote or pasted keeps its notes word for word (`features/editor/convertTerms.ts`).
 */
import type { Terms } from '../graph/types';
import { copyIn } from './copyTerms';
import { parse } from './parser';
import { rewrite } from './rewrite';

/** A designer's pattern in `terms`. A text already in them, or one that does not read, comes back as it is. */
export function designInTerms(text: string, terms: Terms): string {
  if (!text) return text;
  const p = parse(text);
  if (p.ast.terms === terms || p.diagnostics.some((d) => d.severity === 'error')) return text;
  const words = (s: string) => copyIn(s, terms), ast = { ...p.ast, headers: p.ast.headers.map((h) => (h.key === 'notes' ? { ...h, value: words(h.value) } : h)) };
  const out = rewrite(text, { terms, ast, words });
  // the printer sets `make` and `seam` lines apart; where the designer did not, they stay together
  return /^(make|seam)\b.*\n\n\1\b/m.test(text) ? out : out.replace(/^((make|seam)\b.*)\n\n(?=\2\b)/gm, '$1\n');
}
