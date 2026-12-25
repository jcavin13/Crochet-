/** The patterns of the village in US or UK terms, with the words of their notes. */
import { textTermsOf } from '@/app/TermsNote';
import { animalInTerms } from '@/core/animal';
import { designInTerms, rewrite } from '@/core/notation';
import type { PieceDesign } from '@/core/village';

export function inTerms(d: PieceDesign, text: string, terms: 'US' | 'UK'): string {
  if (d.what === 'animal') return animalInTerms(text, terms);
  if (d.what !== 'text') return designInTerms(text, terms);
  // a pattern of one's own: its notes are its writer's, word for word
  if (textTermsOf(text) === terms) return text;
  try { return rewrite(text, { terms }); } catch { return text; }
}
