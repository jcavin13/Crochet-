// The terms rule (A3; features/README.md "Stitch terms"): pattern text is shown as written, in its
// own terms; the app's own words follow the Settings choice. Where a screen shows both and they
// differ, this one line says which terms each uses.
import { useSettings, type Terms } from '@/store';

/** The terms a pattern text is written in: its `terms:` header, else US (spec/notation.md 1). */
export function textTermsOf(text: string): Terms {
  // headers come before the first round; `terms: UK` anywhere in them decides
  const head = text.split(/\n(?=\s*(?:R(?:n)?d|Round|Row|piece|make)\b)/i)[0] ?? '';
  return /^\s*terms\s*:\s*UK\b/im.test(head) ? 'UK' : 'US';
}

/** The line itself, or undefined when the text's terms and the setting agree. */
export function termsNoteText(written: Terms, setting: Terms, o: { what?: string; editor?: boolean } = {}): string | undefined {
  if (written === setting) return undefined;
  return o.editor
    ? `This pattern is written in ${written} terms, and the checks quote it in those terms. The chart, the counter and the designers use ${setting} terms (Settings).`
    : `The ${o.what ?? 'pattern'} is written in ${written} terms; the app’s own notes and summaries use ${setting} terms (Settings).`;
}

export function TermsNote({ text, terms: given, what, editor }: { text?: string; terms?: Terms; what?: string; editor?: boolean }) {
  const setting = useSettings((s) => s.terms);
  const line = termsNoteText(given ?? textTermsOf(text ?? ''), setting, { what, editor });
  if (!line) return null;
  return <p className="muted small terms-note" data-terms-note style={{ margin: '0 0 var(--s-1)' }}>{line}</p>;
}
