// A pattern in the other stitch terms keeps its notes: every comment where it was, word for word (rewrite.ts).
import { describe, expect, it } from 'vitest';
import { compile, stripSrc } from '../graph';
import { parse, print, rewrite } from './index';

const uk = (t: string) => rewrite(t, { terms: 'UK' }), us = (t: string) => rewrite(t, { terms: 'US' });
const graph = (t: string) => { const c = compile(parse(t).ast); expect(c.diagnostics.filter((d) => d.severity === 'error')).toEqual([]); return JSON.stringify(stripSrc(c.pattern!).graph); };
/** There is as written here; back again nothing has moved, and the stitches are the same all the way. */
function check(text: string, want: string) {
  const there = uk(text), back = us(there);
  expect(there).toBe(want); expect(uk(back)).toBe(there); expect(us(back)).toBe(back);
  expect(graph(there)).toBe(graph(text)); expect(graph(back)).toBe(graph(text));
}

describe('a pattern in the other terms keeps its comments', () => {
  it('above, between and after the rounds, with the empty lines round them', () => {
    check(`# for Anna, sc = one loop
title: Coaster
terms: US
notes: A small one.

# Work loosely.

# The start
Rnd 1: mr, 6 sc in ring. (6)
# now it grows
Rnd 2: 2 sc in each st around. (12)

# the rim, in dc
Rnd 3: *sc in next st, 2 sc in next st* x6. (18)

# Weave the ends in.
# Block it.
`, `# for Anna, sc = one loop
title: Coaster
terms: UK
notes: A small one.

# Work loosely.

# The start
Rnd 1: mr, 6 dc in ring. (6)
# now it grows
Rnd 2: 2 dc in each st around. (12)

# the rim, in dc
Rnd 3: *dc in next st, 2 dc in next st* x6. (18)

# Weave the ends in.
# Block it.
`);
  });
  it('a note that stands free keeps the empty line below it as well as the one above', () => {
    check(`# My notebook, page 4

title: Coaster
terms: US

# Work loosely.

Rnd 1: mr, 6 sc in ring. (6)

# Now it grows.

Rnd 2: 2 sc in each st around. (12)
`, `# My notebook, page 4

title: Coaster
terms: UK

# Work loosely.

Rnd 1: mr, 6 dc in ring. (6)

# Now it grows.

Rnd 2: 2 dc in each st around. (12)
`);
  });
  it('at the end of a line, with the space before them; a header value cut by a # keeps its tail', () => {
    check(`title: X   # my own
terms: US
colors: A Cream #f4f1ea; B Sage #a3b18a  # leftovers
notes: after a border in the catalogue (no. #11).

Rnd 1 (A): mr, 6 sc in ring. (6)  # tight
Rnd 2 (B): 2 sc in each st around. (12) # in sc, not dc
`, `title: X   # my own
terms: UK
colors: A Cream #f4f1ea; B Sage #a3b18a  # leftovers
notes: after a border in the catalogue (no. #11).

Rnd 1 (A): mr, 6 dc in ring. (6)  # tight
Rnd 2 (B): 2 dc in each st around. (12) # in sc, not dc
`);
  });
  it('inside a round that runs over several lines: between the same two steps', () => {
    check(`Rnd 1: mr, 6 sc in ring. (6)
Rnd 2: # slowly
  2 sc in next st, sc in next st,  # one
  # a line of its own
  2 sc in next st, # two
  # three
  sc in next st, 2 sc in next st, sc in next st. # nearly
  (9) # done
Rnd 3: *sc in next 2 sts, # in the middle of a repeat
  2 sc in next st* x3. (12)
`, `terms: UK

Rnd 1: mr, 6 dc in ring. (6)
Rnd 2: # slowly
  2 dc in next st, dc in next st,  # one
  # a line of its own
  2 dc in next st, # two
  # three
  dc in next st, 2 dc in next st, dc in next st. # nearly
  (9) # done
Rnd 3: *dc in next 2 sts, 2 dc in next st* x3. # in the middle of a repeat
  (12)
`);
  });
  it('round a "Fasten off." on a line of its own, after a range of rounds and after a single one', () => {
    check(`Rnd 1: mr, 6 sc in ring. (6)
Rnds 2-3: sc in each st around. (6)
# leave a long tail
Fasten off. # 20 cm
# sew it shut
`, `terms: UK

Rnd 1: mr, 6 dc in ring. (6)
Rnds 2-3: dc in each st around. (6)
# leave a long tail
Fasten off. # 20 cm
# sew it shut
`);
    check(`Rnd 1: mr, 6 sc in ring. (6)
Rnd 2: sc in each st around. (6)
# the last one
Fasten off.
`, `terms: UK

Rnd 1: mr, 6 dc in ring. (6)
Rnd 2: dc in each st around,
# the last one
  fasten off. (6)
`);
  });
  it('a round that would read differently if it were broken at its note is not broken: the note goes before it', () => {
    // "fasten off." on a line of its own would end the piece after the last round of the range, not each of them
    const t = 'Rnd 1: mr, 6 sc in ring. (6)\nRnds 2-3: sc in each st around, # cut\n  fasten\n  off.\n', there = uk(t);
    expect(there).toBe('terms: UK\n\nRnd 1: mr, 6 dc in ring. (6)\n# cut\nRnds 2-3: dc in each st around, fasten off.\n');
    expect(print(parse(there).ast, { terms: 'US' })).toBe(print(parse(t).ast, { terms: 'US' }).replace(/^/, 'terms: US\n\n'));
  });
  it('in a pattern of several pieces: before the piece, its header, its rounds, the make lines, and at the end', () => {
    check(`title: Pair
notation: 2

# Make both alike.
piece Disc: # the round one
# as flat as you can
notes: small
Rnd 1: mr, 8 sc in ring, join. (8)
# one of these is the back
make Front: Disc.

make Back: Disc. # wrong side out

# Sew them together.
`, `title: Pair
terms: UK
notation: 2

# Make both alike.
piece Disc: # the round one
# as flat as you can
notes: small
Rnd 1: mr, 8 dc in ring, join. (8)

# one of these is the back
make Front: Disc.

make Back: Disc. # wrong side out

# Sew them together.
`);
  });
  it('a header written after the rounds goes to the top as before; the notes round it stay at the end', () => {
    check(`Rnd 1: mr, 6 sc in ring. (6)
# before the note
notes: written late # and this
# after it
`, `terms: UK
notes: written late # and this

Rnd 1: mr, 6 dc in ring. (6)
# before the note
# after it
`);
  });
  it('without comments: byte for byte what the printer writes; the words of a comment change only where they are asked to', () => {
    for (const t of ['Rnd 1: mr, 6 sc in ring. (6)', 'title: a\n\n\nRnd 1:  mr,6 sc in ring.(6)\n\n\nRnd 2: inc around. (12)', 'title: only a header\n']) for (const terms of ['US', 'UK'] as const) expect(rewrite(t, { terms })).toBe(print(parse(t).ast, { terms }));
    expect(rewrite('# 3 dc\nRnd 1: mr, 6 sc in ring. (6) # sc\n', { terms: 'UK', words: (c) => c.toUpperCase() })).toBe('# 3 DC\nterms: UK\n\nRnd 1: mr, 6 dc in ring. (6) # SC\n');
  });
  it('line ends of other systems, tabs and signs in a comment', () => {
    const t = 'title: x\r\n#\tÄ — “dc” #2\r\nRnd 1: mr, 6 sc in ring. (6)\r\n#\r\n', there = uk(t);
    expect(there).toBe('title: x\nterms: UK\n\n#\tÄ — “dc” #2\nRnd 1: mr, 6 dc in ring. (6)\n#\n'); expect(us(there)).toContain('#\tÄ — “dc” #2\nRnd 1: mr, 6 sc in ring. (6)\n#\n');
  });
});
