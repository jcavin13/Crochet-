// Where somebody stopped, in words: the counter keeps "Rnd 2 · 2 / 12" (with the piece before it, in a pattern of several).
const PLACE = /^(?:(.+) · )?(Rnd|Round|Row) (\d+)((?: \([^)]*\))?) · (\d+) \/ (\d+)$/;

/** "Rnd 2 · 2 / 12" → "Round 2, stitch 2 of 12"; "Head · Rnd 5 · 0 / 30" → "Head, round 5, just begun". Anything else as it is. */
export function whereWords(where: string): string {
  const m = PLACE.exec(where);
  if (!m) return where;
  const [, piece, kind, n, , done, of] = m, name = kind === 'Row' ? 'row' : 'round', step = Number(done) === 0 ? 'just begun' : Number(done) >= Number(of) ? 'done' : `stitch ${done} of ${of}`;
  return `${piece ? `${piece}, ${name}` : name[0].toUpperCase() + name.slice(1)} ${n}, ${step}`;
}
