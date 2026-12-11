// The Editor's "Pattern details" fold (app pass E5). A built-in's first screen was its header lines
// ("# Canonical fixture: …", "params: thread-10_1.5mm", "source: …", "license: …", "notation: 2").
// The stored text keeps every one of them (decision 65): this is display only. While folded the
// editor shows the text from the first round line on, and every edit is joined back onto the
// header unchanged, so `join(fold(t)) === t` for every text.
import type { Diagnostic } from '@/app/coreApi';
import { splitHeader } from '@/app/PatternAbout';

export type Fold = { header: string; body: string; /** lines above the body */ offset: number };

/** Split `text` at its first round line. No header → offset 0 and the whole text as body. */
export function foldHeader(text: string): Fold {
  const { header, body } = splitHeader(text);
  if (!header) return { header: '', body: text, offset: 0 };
  return { header, body, offset: header.split('\n').length };
}

/** The whole text again from the header and an edited body. */
export function joinHeader(header: string, body: string): string {
  return header ? `${header}\n${body}` : body;
}

/** Diagnostics moved to the body's line numbers; those inside the header are dropped. */
export function shiftDiagnostics(diags: Diagnostic[], offset: number): Diagnostic[] {
  if (!offset) return diags;
  return diags.filter((d) => d.line > offset).map((d) => ({ ...d, line: d.line - offset, endLine: d.endLine ? d.endLine - offset : d.endLine }));
}

/** Does any diagnostic (other than the checker-pending note) point into the header lines? */
export const headerHasProblems = (diags: Diagnostic[], offset: number) =>
  offset > 0 && diags.some((d) => d.code !== 'I_NO_COMPILER' && d.line >= 1 && d.line <= offset);

export { headerDetails, type Detail } from '@/app/patternDetails';
