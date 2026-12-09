/**
 * docs/issues.md N21. Until the v7 generator, a cornered crosswise frame writes the 2 sc of its heading
 * row as "2 sc in next 8 row ends" (UK "2 dc in next 8 row ends"). That text compiles as 2 in each row
 * end, the same graph as before, and since open question 1-C (decision 69) it is warned W_COUNT_PLACE
 * as ambiguous. The generator text is pinned (decision 65), so the frames carry the warning. Tests that
 * check a frame compiles clean set aside this one warning, on this one wording, and nothing else.
 */
const HEADING = /^"\d+ (?:sc|dc) in next \d+ row ends" is ambiguous: it is read as \d+ in each place \(\d+ in all\)/;

const isHeading = (code: string | undefined, message: string) => (code === undefined || code === 'W_COUNT_PLACE') && HEADING.test(message);

/** The diagnostics without the frame-heading W_COUNT_PLACE warning. */
export function withoutHeadingWarning<T extends { severity: string; code: string; message: string }>(ds: T[]): T[] {
  return ds.filter((d) => !(d.severity === 'warning' && isHeading(d.code, d.message)));
}

/** The designer's warnings ("Compiler warning: …") without the frame-heading W_COUNT_PLACE warning. */
export function withoutHeadingWarningText(ws: string[]): string[] {
  return ws.filter((w) => !(w.startsWith('Compiler warning: ') && isHeading(undefined, w.slice('Compiler warning: '.length))));
}
