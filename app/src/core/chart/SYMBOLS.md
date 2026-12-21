# Chart symbols

The chart draws every symbol **structurally** from the stitch graph (`symbols.ts`); there is no
table of hand-drawn glyphs. The default set follows the Craft Yarn Council (CYC) chart symbols
(`docs/literature_review.md` §6.2). Glyphs are generated, not copied, so no CYC artwork is bundled.
Publications that use the symbols should credit "Source: Craft Yarn Council www.YarnStandards.com".

## How a symbol is built

| Part | Rule | Source of the rule |
|---|---|---|
| Stem | a line from the **anchor point** (the top of the stitch below, the chain the stitch is worked into, or the ring) to the stitch's **top**; it is as long as the stitch is tall in the layout, so it points outward | CYC: hdc/dc/tr/dtr are a "T" |
| Top bar | a short bar across the top, for hdc and taller | CYC "T" |
| Hatches | **one slash across the stem per yarn-over** drawn: `hatches = tch − 2` from `spec/stitches.json` (hdc 0, dc 1, tr 2, dtr 3) | CYC: "T with one / two / three slashes"; literature review §6.2 "one hatch per yarn-over" |
| sc | `×` (default) or `+` (option `sc: 'plus'`), centred between anchor and top | CYC lists both |
| Decrease (`dc2tog`, `sc3tog`, …) | one leg per anchor, each with its own hatches (sc legs get a small ×), **joined at the top** under one bar | CYC "legs joined at top" |
| Cluster / bobble (`3-dc cl`, `bobble`) | the legs start at one place, bow out and **rejoin at the top** (a lens), hatches on each leg, one bar | CYC cluster |
| Puff (`N-loop puff`) | N curved strokes forming a closed lens from base to top, short bar on top | stitches.json `cyc`: "closed oval of hdc legs joined top and bottom" |
| Popcorn (`N-dc pc`) | N straight legs fanned from one point, closed by an arc on top | stitches.json `cyc`: "5 dc fanned from one point, closed by an oval/arc on top" |
| Chain | open oval along the course (tangent to the arc it lies on; tangential when stacked as a turning chain) | CYC |
| Slip stitch | filled dot | CYC |
| Picot | small loop sitting on top of the previous stitch, closed by a dot at its base; its size grows with the chain count (`ch-5 picot` is larger) | CYC: "small loop of 3 chains closed with a dot" |
| Picot on an arm | on a snowflake / pointed-doily arm (a chain spine worked back along): a pointed loop leaving the spine at about 50°, rooted beside the spine between two chain ovals (not on one); single fronds alternate sides, a pair made together ("picot, picot") is one frond each side, mirror images about the spine; the returning sl st dots keep to the side away from a single frond. Beside a tip loop at about 88° (trefoil leaves) | drawn the way the picot blocks; leaflet charts draw the same thing as a loop of chain ovals |
| Cluster / bobble at an arm tip | the cluster stands on the spine's last chain pointing out along the arm; the chains skipped before it are its turning chain, stacked beside it in line with the spine | as a 3-dc cluster with its ch-3 is charted |
| Valley bridge (pointed round) | the chains from arm base to arm base drawn as they are pinned out: a V to a pin on the bisector (the designer Preview's pin), apex softened; through a valley anchor sc when there is one. A long bridge is drawn as a compact V with its ovals closer together (and smaller), never overlapping | the chart shows the count; the Preview and template show the length |
| Pointed round outline | no tint (a filled star reads as a flower): a faint dashed line through the arm tips and the valley pins — what the round is pinned out to | — |
| Reverse sc (`rsc`, crab stitch) | the sc's `×` inside a half circle that curls over it, ending in an arrowhead turned back down beside it (the stitch is worked backwards); drawn large enough to tell from a plain sc at phone width, and at the far zoom tiers its stroke is hooked back at the top; its round is `reversed` (notation.md 3.14), laid out walking the round below backwards but not turned | there is no single CYC symbol; Japanese charts draw the × with a curved arrow — this follows that idea (**unverified** against JIS) |
| Clones knot (`tag: 'clones'`, notation.md 3.17) | one filled ball on its chain loop, about 3½ times a slip stitch's dot across. The slip stitch that closes it is part of the ball: no dot, no legend entry. The loop (the chains before and after the knot) is laid out as one arch (`clones.ts`), and stitches worked into either half stand on that half | no CYC symbol; stitches.json: "charts draw a small filled ball on the chain loop" (drawing convention) |
| Worked over a cord or a ring (`over`, 3.17) | a line along the base of the stitches, under them, in the theme's quiet ink: **dashed** and open at its ends for a cord, **unbroken** (and closed, under a whole round) for a ring (`cords.ts`). It passes under chains, picots and slip stitches; it stops at a stitch not worked over it. A cord put down and taken up again with only chains between is drawn as one line: the graph does not tell the two apart | no published symbol found (drawing convention) |
| Join worked over a chain space (`around: true`, 3.17) | nothing extra: the stitch already stands on that chain, or is tied to it in an assembled chart | — |
| FLO / BLO | a small arc under the stem: FLO `⌣` (opening outward), BLO `⌢` (opening inward) | CYC front-/back-loop marks |
| FP / BP | a hook at the foot of the stem, curling to one side for FP and to the other for BP | CYC post-stitch hooks (the side the hook curls to is a drawing convention; **unverified** against the CYC artwork) |
| Magic ring | a circle with a short tail at the centre | CYC "adjustable ring" |
| Chain ring | its chains as ovals on a circle, the joining slip stitch as a dot | — |
| Join-as-you-go slip stitch (multi-piece pattern) | the slip-stitch dot, a little larger, **on the seam line** between the two pieces, with a short tie to the stitch or space it works into in the neighbour; several meeting at a corner are fanned out towards their targets | the dot is the CYC slip stitch; its place is where the join is made |
| sc seam / sl st seam | the sc's × (or the sl st's dot) on the seam line, a thin leg into each of the two stitches it joins (legend "sc seam" / "sl st seam") | worked through both pieces |
| Sewn seam (whip stitch, mattress; `tag: 'sewn'`) | a short oblique tick across the seam line per stitch, so the seam reads as a row of slanted ticks (legend "sewn seam") | not a crochet stitch: sewn with a needle |

Shells, V-stitches and increases are **not separate symbols**: their stitches fan out from the
shared anchor because the layout spreads stitches worked into one place symmetrically round it.
A turning chain is drawn as its chains stacked from the base to the top of the round (ch 3 = three
ovals); it does not use the stitch symbol it counts as.

### Why `×` for sc by default

The CYC chart page shows sc as either `+` or `×`. We default to `×` because (1) it is the form in
Japanese charts and in most current international pattern books, so a chart reads the same in both
symbol sets; (2) at small sizes a `+` is easily confused with the `T` of an hdc whose bar sits near
its top, while a `×` has no vertical stroke; (3) inc/dec fans of `×` stay legible when rotated.
Users who learned on `+` can switch (Display → `sc +`).

## Symbol sets: `cyc` (default) and `jis`

`symbolSet: 'jis'` follows Japanese chart conventions where they are known to differ. The
literature review (§6.4, unverified §3) could **not confirm** that JIS L 0201 defines crochet
symbols at all, nor obtain an authoritative CYC-vs-Japanese comparison. Every difference below is
therefore marked **unverified**: it reflects common practice in Japanese-published charts and the
notes in `spec/stitches.json` (`jis` field), not the text of the standard.

| Symbol | CYC (default) | JIS set | Status |
|---|---|---|---|
| Slip stitch | filled round dot | filled flattened oval along the course (stitches.json: "filled oval or dot") | unverified |
| Puff | open lens of N strokes | **filled** lens of N strokes (stitches.json: "drawn as a filled lens of 3 strokes") | unverified |
| Popcorn | fan closed by an arc | fan closed by a **filled** cap | unverified |
| Picot | one small loop + dot | a ring of N tiny chain ovals + dot (the picot's chains drawn individually) | unverified |
| BLO | `⌢` arc under the stem | a straight bar under the stem (as for すじ編み in Japanese charts) | unverified |
| FLO | `⌣` arc | same as CYC (no Japanese equivalent found) | unverified |
| sc | `×` / `+` option | `×` (the option still applies) | — |
| ch, hdc, dc, tr, dtr, decreases, clusters | as CYC | same (stitches.json: "same") | stitches.json says "same"; unverified against JIS |

Not implemented (no source found): JIS variants for increases drawn as joined V-shapes with a
short base bar. The reverse sc (crab stitch) is drawn the same in both sets (the table above).

## Legend names

The legend and tooltips use the app's US/UK setting. Abbreviations come from `stitches.json`
(`nameOf`); full names: US sc *single crochet*, hdc *half double crochet*, dc *double crochet*,
tr *treble crochet*, dtr *double treble crochet*; UK dc *double crochet*, htr *half treble crochet*,
tr *treble crochet*, dtr *double treble crochet*, trtr *triple treble crochet*.

## One arm / one repeat view

An n-fold piece (core/symmetry) can be shown as one repeat wedge enlarged, "work it ×n"
(`wedgeView`): one arm of a snowflake (the longest arms; the one nearest 12 o'clock that does not
hold a round's start), or one repeat of a doily, rotated so its axis points up (the glyphs are
regenerated from the rotated positions, so an sc's × stays upright). The repeat itself is drawn
in full ink, its neighbours in the wedge (the previous bridge, stitches on the wedge's edges) in
half-tone, the rest ghosted. The Chart page and the designer's Chart tab open on it for pointed
pieces on narrow screens; SVG / PNG export follows the view shown.

## Multi-piece patterns (assembled chart)

A project (spec/project.md) is charted piece by piece (`assembly.ts`): every motif in its own frame
by the single-piece rules above, placed so that its joined sides meet; seams, join stitches and
the border round the assembled outline are drawn with the symbols in the table. At low zoom the
app draws each piece as its rounds' outlines in their yarn colours (the symbols appear when zoomed
in); the round numbers restart in each piece, the pieces carry their numbers (or, as an option,
the order they are made in), and the border rounds are numbered B1, B2…
