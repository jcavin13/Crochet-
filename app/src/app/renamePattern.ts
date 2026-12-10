// Rename a saved pattern (app pass H5). A saved pattern IS its text (seed contract, decision 65), so
// the new name is written into the text's `title:` header line, found by the notation parser, and
// nothing else in the text moves: no line is inserted or removed, so every stitch keeps its source
// line. The result is compiled and compared with the original; if the stitch graph is not identical
// (or the text no longer reads the same way), the rename is refused and the text is left alone.
import { compilePattern, parseHeaders } from './coreApi';

export type RenameResult = { ok: true; text: string; title: string } | { ok: false; reason: string };

/** The longest title accepted. */
export const TITLE_MAX = 120;

/** A title as it can stand on one header line: whitespace collapsed, trimmed. */
export function cleanTitle(title: string): string {
  return title.replace(/\s+/g, ' ').trim();
}

const isComment = (l: string) => /^\s*#/.test(l);

export function renamePatternText(text: string, wanted: string): RenameResult {
  const title = cleanTitle(wanted);
  if (!title) return { ok: false, reason: 'Give the pattern a name.' };
  if (title.length > TITLE_MAX) return { ok: false, reason: `A name can be at most ${TITLE_MAX} characters.` };
  // `#` starts a comment in pattern text, so the rest of the name would be lost
  if (title.includes('#')) return { ok: false, reason: 'A name cannot contain “#”: in pattern text it starts a comment.' };

  const headers = parseHeaders(text);
  const titles = headers.filter((h) => h.key === 'title');
  if (titles.length > 1) return { ok: false, reason: 'This pattern has more than one “title:” line. Rename it in the Editor.' };
  const lines = text.split('\n');
  if (titles.length === 1) {
    // the header as the parser read it: replace "title: <value>" on its line, keeping anything around it
    const { span } = titles[0];
    if (span.line !== span.endLine) return { ok: false, reason: 'The “title:” line could not be changed safely. Rename it in the Editor.' };
    const l = lines[span.line - 1];
    lines[span.line - 1] = `${l.slice(0, span.col - 1)}title: ${title}${l.slice(span.endCol - 1)}`;
  } else {
    // no title line: write it on a blank line among the header lines, so that no line moves
    const headerLines = new Set(headers.map((h) => h.span.line));
    let blank = -1;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.trim()) { blank = i; continue; }
      if (isComment(l) || headerLines.has(i + 1)) continue;
      break;
    }
    if (blank < 0) return { ok: false, reason: 'This pattern has no “title:” line, and adding one would move its rounds. Add a “title:” line in the Editor.' };
    lines[blank] = `title: ${title}`;
  }
  const next = lines.join('\n');
  return sameStitches(text, next, title) ? { ok: true, text: next, title } : { ok: false, reason: 'Renaming would change how the pattern reads, so it was not renamed. Change the “title:” line in the Editor.' };
}

/** The two texts compile to the identical stitch graph (or both fail the same way), and the new one carries the title. */
export function sameStitches(before: string, after: string, title: string): boolean {
  if (after.split('\n').length !== before.split('\n').length) return false;
  const read = parseHeaders(after).filter((h) => h.key === 'title');
  if (read.length !== 1 || read[0].value !== title) return false;
  const a = compilePattern(before), b = compilePattern(after);
  const diag = (r: typeof a) => JSON.stringify(r.diagnostics.map((d) => [d.severity, d.code, d.line, d.col, d.message]));
  if (!a.pattern || !b.pattern) return !a.pattern && !b.pattern && diag(a) === diag(b);
  const { title: _ta, ...metaA } = a.pattern.meta as Record<string, unknown>;
  const { title: _tb, ...metaB } = b.pattern.meta as Record<string, unknown>;
  return JSON.stringify(a.pattern.graph) === JSON.stringify(b.pattern.graph) && JSON.stringify(metaA) === JSON.stringify(metaB) && diag(a) === diag(b);
}
