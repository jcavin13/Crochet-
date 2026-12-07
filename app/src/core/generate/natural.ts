/**
 * Natural notation-2 round starts (issue N7). The generators write notation 1 and convert it
 * (`generatedNotation2`), which keeps the graph identical but reads clumsily where a round's first
 * use takes the join stitch J:
 *
 *   `ch 1, 2 sc in same st, 2 sc in each st around`  →  `ch 1, 2 sc in each st around`
 *   `sl st in same st, sl st in next 4 sts, …`        →  `sl st in next 4 sts, …`
 *
 * The natural forms are how a crocheter writes it in notation 2 (notation.md 3.3.1): `each st
 * around` works J last instead of first (the round starts one stitch on: the same stitches into the
 * same stitches, rotated), and the travel no longer slips into J, which the hook is already on (a
 * travel slip stitch is no element of the fabric). Applied under engine 3 only, and only where the
 * rewritten round compiles to the same structure — the caller checks (`sameStructure`).
 */

/** Rewrite one round body (the text after `Rnd N: `); unchanged when no rule applies. */
export function naturalStart(body: string): string {
  // `ch 1, X in same st, X in each st around` (a start chain that does not count)
  let m = /^(ch \d+), ((?:\d+ )?[a-z]+) in same st, \2 in each st around(.*)$/.exec(body);
  if (m) return `${m[1]}, ${m[2]} in each st around${m[3]}`;
  // travel: `sl st in same st, sl st in next …` — the hook is on J already
  m = /^(sl st|ss) in same st, (sl st|ss) in next (.*)$/.exec(body);
  if (m) return `${m[2]} in next ${m[3]}`;
  return body;
}

/** A whole generated text with `naturalStart` applied to every round line; `line` maps a line. */
export function naturalText(text: string): { text: string; line: (s: string) => string } {
  const line = (l: string) => {
    const m = /^((?:Rnd|Round) \d+(?: \([^)]*\))?: )(.*)$/.exec(l);
    return m ? m[1] + naturalStart(m[2]) : l;
  };
  return { text: text.split('\n').map(line).join('\n'), line };
}
