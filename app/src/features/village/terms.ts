/** The patterns of the village in US or UK terms, with the words of their notes. */
import { animalInTerms } from '@/core/animal';
import { rewrite } from '@/core/notation';
import type { PieceDesign } from '@/core/village';

const UK: Readonly<Record<string, string>> = { sc: 'dc', hdc: 'htr', dc: 'tr', tr: 'dtr' };
export function inTerms(d: PieceDesign, text: string, terms: 'US' | 'UK'): string {
  if (terms === 'US') return text;
  if (d.what === 'animal') return animalInTerms(text, 'UK');
  try {
    // (the notes are this page's own, so every such word in them is a stitch)
    const out = rewrite(text, { terms: 'UK' });
    return d.what === 'text' ? out : out.split('\n').map((l) => (/^(#|notes:)/.test(l) ? l.replace(/\b(sc|hdc|dc|tr)\b/g, (w) => UK[w]) : l)).join('\n');
  } catch { return text; }
}
