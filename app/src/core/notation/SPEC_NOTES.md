# Spec notes — decisions where `spec/notation.md` v0.1 is ambiguous or silent

notation.md says disagreements belong in `docs/decisions.md`. This list is where they wait until the
spec owner moves them there. Each item says what the implementation does and why.

## Semantics

1. **`next ch-N sp` skips spaces of other lengths.** (Now in notation.md 3.3.) 3.3 used to say a
   different-length next space is `E_SPACE_LENGTH`. Read that way, `simple_doily` Rnd 6 fails: `next ch-2 sp` has a ch-1 sp in
   between each time. Crocheters read it as "the next ch-2 sp". So the cursor searches forward for a
   space of length N, passing over other spaces. `E_SPACE_LENGTH` ("the next space is a ch-5 sp")
   is raised only when no ch-N sp is left but some other space is.
2. **Chain arcs span trailing targets — a few, not any number** (review R6; notation.md 4a). If the
   last thing before the closing join (or the end of the round) is a chain run, the targets after
   the cursor count as passed over, so there is no `W_UNWORKED` — provided the stretch the arc
   spans is plausible for one arc. With u₁ < … < u_m the target-list positions this round consumed
   or skipped and n the list length, the arc spans n − u_m + u₁ entries (wrapping round to the first
   target used); it is accepted when that is ≤ max(3, max_i (u_{i+1} − u_i)). So an arc may be as
   wide as the widest step between two anchors inside the same round, and always covers up to two
   unworked entries. This is the usual lace finish, e.g. `simple_doily` Rnd 6: "…ch 4, join" leaves
   a dc and a ch-1 sp of Rnd 5 under the last arc. Previously any number of targets was covered, so a
   round working 2 of 8 loops and joining gave no warning (review `adv/b02`). Since 2026-12-09
   (open question 10b) the arc also spans at most its own chain count + 2 entries.
   **Unworked spaces.** `W_UNWORKED` also counts trailing *space* targets whose chain length is one
   the round worked into. `hexagon-motif-6` Rnd 5 works into ch-3 sps and passes over the ch-1 side
   spaces everywhere (by design), so its trailing ch-1 sp stays silent; a round that works ch-3 sps
   and leaves the last ones is warned. All fixtures, all 16 corpus patterns and the designer and
   amigurumi generators' outputs give zero warnings under this rule (tests in `review.test.ts`,
   `generate.test.ts`, `revolve.test.ts`, `gauge.test.ts`).
3. **`W_UNWORKED` applies to rows too.** (Now in notation.md 3.3.) 3.3 used to say "(rounds only;
   in rows a trailing unworked turning chain is normal and is an info)". The implementation warns in
   rows as well. The one
   exception: if everything left unworked is counting turning-chain tops, it emits the info
   `I_UNWORKED_TCH`. That code is now in section 4's list.
4. **The cursor starts just before the join stitch (so `next st` may be the join stitch itself), and
   `next dc` matches a counting tch.** notation.md 3.3 and 4a now say this in the same words. This
   follows 3.3 literally: the first entry is the stitch the join went into, and `next dc` matches a
   turning chain that `countsAs: "dc"`, which is consistent with 3.8 counts. One consequence: in
   `simple_doily` Rnd 4, `sl st in next dc` goes into the top of Rnd 3's ch-3, where the join is,
   not into the dc after it, which is where a crocheter would put it. Counts are unaffected and the
   difference is one slip stitch's position. The spec now states that `next` at the start of a
   joined round may be the join stitch.
5. **Foundation-round chains are "plain".** They are not a turning chain and not a chain space. A
   chain run addressed one chain at a time (`Nth ch from hook`, `next ch`, `each ch across`) never
   forms a space. With `Nth ch from hook`, the N−1 chains skipped at the hook end get
   `role: "tch"`. That also happens after the fact when the chain belongs to the previous round
   (`Foundation: ch 11` then `Row 1: sc in 2nd ch from hook`).
6. **Stitches without a target while working along a chain.** If a chain cursor is active and no
   stitch targets remain (Row 1 off a foundation chain), an untargeted stitch goes into the next
   chain. So `sc in 2nd ch from hook, 9 sc` works.
7. **`next ch` / `each ch` with no chain cursor.** These start on the previous round's unaddressed
   foundation chain, counting from the hook end. Otherwise they enter the next chain space of the
   previous round and walk its chains, reversed if the round is turned.
8. **Counts-as split.** `ch n (counts as S, ch m)` gives n−m turning chains, the last of which
   counts as S, followed by an m-chain space; 3.4 says the same since 2026-12-09 (open question
   12-A; it used to name the `tch` height from stitches.json for the first part, which agrees only
   when n − m is that height). If n−m < 1 the result is `E_SYNTAX`.
9. **`declaredCount`.** It comes from `(N)` / `(N sts)`. A typed list (`(4 dc, 4 ch-1 sps)`)
   sets it only when the stitch parts are a complete total: their sum equals the round's stitch
   count, and there are no shell, v-st or unknown units. Otherwise the field is omitted.
10. **Count units.** A typed stitch unit such as `16 dc` counts nodes of that type, including tog
    nodes and counting turning chains, but excluding cluster-tagged nodes, which `cl` counts.
    `ch` and `sl st` units are not stitch-counting, so they give `I_COUNT_UNVERIFIED`, as do
    unknown units (`6 incs`).
11. **Round numbering.** The first numbered round must be 1, possibly after a Foundation round. A
    switch between Row and Rnd may restart at 1, for an edging after rows. `R N:` means a Rnd.
    Labels are normalised to `Rnd N` / `Row N` / `Foundation`.
12. **Headers after rounds** (any `key: value` line that is not a label) are accepted as headers.
    1 says "until the next label, header or end of file", but the EBNF puts headers first.
13. **`joined`.** A round is joined when its last node is a sl st into a stitch-counting node of
    the same round. That covers `join`, `sl st in first st` and `sl st in top of ch-3`.
14. **`turn`.** As the first item of a Rnd, it turns that round. Anywhere else, it turns the next
    round. In a Row it has no effect; it is `I_REDUNDANT_TURN` only when stitches other than
    chains follow it in the same row (E4, 2026-12-10: `ch 1, turn, …` and `…, turn.` draw no note).
15. **`*…* around` termination.** The repeat stops when none of the units the body consumes has a
    match left. A body that consumes nothing (`*ch 3* around`) is `E_REPEAT_UNEVEN` ("would never
    end"). A repetition that runs out part-way is `E_REPEAT_UNEVEN`, and later target errors in
    that round are suppressed.
16. **Repeat totals.** `rep from * N times` means N in total (3.7). `N more times` and
    `N times more` mean N+1.
17. **`same st` / `same sp` before anything was used.** These take the next stitch (or space for
    `sp`) and consume it. This applies in every round, not only joined ones.
18. **`in ring`** is the most recent ring of any round. `first ch` is the first chain of the most
    recent chain run.
19. **Cascade guard.** After a round with an error, the next round's target-family diagnostics
    are dropped while that round is also unreliable (it hit a would-be error of its own). These are
    E_NO_TARGET / NO_SPACE / SPACE_LENGTH / NO_CHAIN / REPEAT_UNEVEN / COUNT_MISMATCH,
    W_UNWORKED and I_UNWORKED_TCH. A parse-broken round suppresses its own count and unworked
    checks.
20. **`Diagnostic.round`** is the graph round index (`node.round`), not the label number.
21. **`fasten off` after the count** (review R3). The parser cuts a trailing `fasten off` /
    `finish off` / `fo` (optionally "and weave in (the) (yarn) ends") off the round before looking
    for the count annotation, then puts it back as the last item. A line that is only "Fasten off."
    after a header line that follows the rounds is attached to the last round. Before the first
    round it is still the "expected a header line or a round label" `E_SYNTAX`.
22. **Empty rounds and absurd sizes** (review R15). A round with no items is `E_SYNTAX`; the next
    round's target diagnostics are suppressed (cascade guard). A pattern growing past `MAX_NODES`
    (50 000) is `E_SYNTAX` at the item that crosses the limit, and compilation stops.
23. **A bare count mid-round** (`mr, (6) 6 sc in ring`) is `E_SYNTAX` "a count annotation like
    "(6)" must come last in the round", not "empty group". Only plain `(N)` / `(N sts)` are treated
    so; `(2 dc) in next sp` is still a group.
24. **"has none left"** is said only when the previous round had targets of that kind; otherwise
    "has none" (stitches) or "made none" (spaces) (review N2).
25. **After fasten off**, a further round is one `E_AFTER_FASTEN_OFF`; its count annotation is not
    checked (it would be a 0-stitch cascade, review N1).

## Grammar leniencies (accepted beyond the EBNF)

`3 ch` == `ch 3`; `ch` alone == `ch 1`; `ch-3` as an item; prepositions `over` (decreases) and
`to` (joins only); `around post of next dc`; `same st as join`; `(counts as dc here and
throughout)` / `(… throughout)`; `puff st`, `slip st`, `N-dc bobble`, `magic loop`, `p` = picot;
`dc in next st x3` repeats the whole item; `sc in blo` == `sc in blo of next st`; `every` ==
`each`; plural stitch units (`each dcs`). Under UK terms the US single-word slip-stitch spellings
`slst` / `sl` are also accepted (unambiguous). A picot with a target is `E_SYNTAX`.

## Hints

- The task brief mentioned a hint for "unknown stitch `dc` under `terms: UK`", but `dc` is valid in
  UK (= US sc). Hints are given the other way round instead: for US-only words (`sc`, `hdc`, `trc`
  and their compounds) under UK, and UK-only words (`htr`, `trtr`, `ttr`) under US. Everything else
  gets a "did you mean" (edit distance ≤ 1 for words of up to 3 letters, ≤ 2 otherwise).

## Fixtures and corpus

- All `spec/fixtures/*.expected.json` stitch counts are hit exactly; no fixture `.cro` needed a
  change.
- `data/corpus/hexagon-motif-6.cro` Rnd 5 once declared `(102 sc)`, but the instructions make 90
  (15 per side × 6). Its author has since fixed it.

## Border extension (notation.md 3.9, odd/even ranges, `colors:`)

26. **A `Rnd` after `Row`s sees the perimeter**, not the last row's list (3.9). Before this change
    such a round saw the last row's stitches in working order (not turned). No fixture, corpus
    pattern or test used that combination, and the fixture graphs are byte-identical; the old reading
    ("work across the top only") is still available by writing the rows as rows.
27. **Corners are derived, not stored.** The compiler marks corners on the target lists (perimeter:
    ends of the top and of the bottom; later rounds: the chain space inside each corner group, else
    its middle stitch, the later middle one for an even group). `graph/targets.ts → borderLists`
    recomputes them from a finished graph with the same code, for `describeNode` and other tools.
28. **`across` in a round with corners stops at the next corner**; a corner the cursor stands on is
    part of the side. This makes `*sc in each st across to corner, 3 sc in corner* x4, sc in each st
    across` valid in every border round, and leaves `across` in rows (no corners) unchanged.
29. **Passing rules in border rounds.** A corner is never passed over (`E_NO_TARGET`); a row end or
    foundation chain passed over by another unit is `E_NO_TARGET`; stitches left before a *stitch*
    corner are `W_UNWORKED`; a corner that is a chain space is reached like any space.
30. **Row-end anchor = the row's edge stitch**: the first or last stitch-counting node of the row
    (a counting turning chain counts), with `part: "side"`. The first side alternates start/end
    edges from the last row down (rows alternate direction), so the bottom starts at whichever end
    of the foundation chain that side reaches.
31. **Foundation-chain targets** of a border are all chains between the first and the last chain the
    first row worked into (skipped ones too), so a mesh bottom has one target per column.
32. **`working along the other side of the chain`** runs back along the chains addressed one by one
    in this round, excluding the last one (the end that was turned round), as `part: "base"`.
33. **Odd/even ranges** (`Rows 2-120 (even):`) are interleaved with the neighbouring odd/even labels
    of the same kind by row number; numbering is checked per block.
34. **`colors:`** is a known header (`meta.colors`), so colour plans written by generators do not
    raise `W_UNKNOWN_HEADER`. Since 3.10 it is also read as a palette (`meta.palette`), and a `#`
    that starts a hex colour in that line is part of the value (before, `meta.colors` was cut at
    the first `#`: "A Oatmeal").
35. **Colour changes (3.10)** are a pending colour applied to the next node made (`node.color`
    only where the colour actually changes). A label colour (`Rnd 3 (B):`) is pending from the
    start of the round, before its first node (a turning chain included). After `change to`,
    `with`, `colour`, `color` any word followed by a separator is read as a key (and checked
    against the palette, `E_UNKNOWN_COLOR`); after `join` only an upper-case key (`A`, `MC`), so
    `join`, `join with sl st`, `join to form ring` are unchanged. The lexer keeps an upper-case `A`
    after `to`, `with`, `colour`, `color`, `join` (elsewhere `a` is an article). A label like
    `Row 2 (RS):` marks the right side, never a colour (the lexer drops `RS` / `WS` as label
    colours); a `colors:` key `RS` / `WS` is `W_UNKNOWN_HEADER` (open question 13-A, 2026-12-09).
36. **Declared shape (3.11)**: `graph.shape` is set from `shape:`; `shape-from: Rnd N` resolves to
    the index of the round labelled `Rnd N` worked in the round. The W_SHAPE "declaration does not
    fit" warning is added by `compilePattern` (it needs the flatness module's `shapeVerdict`), not
    by `compile`.
37. **Issue M9 (re-checked)**: `ch 3 (counts as dc), ch 1, …` and `ch 4 (counts as dc, ch 1), …`
    compile to the same graph, and `sc in each of next 2 ch-1 sps` to the same graph as two `sc in
    next ch-1 sp` — and did so before 3.10 as well (the v0.1 compiler gives identical graphs for
    the generator's repros, `app/scratch`-style checks against commit 914f025). The oddities are
    not reproducible in the compiler; the generator's guard against merging (`solo`) is gone, its
    fused `ch 4 (counts as dc, ch 1)` stays as the usual style. Pinned in `colors.test.ts`;
    notation.md 3.3 / 3.4 now say so explicitly.

## Projects (spec/project.md, notation.md 3.12)

* Project lines are recognised before header lines (`seam:`, `assembly:`, `border:` would
  otherwise be headers); `join:` is a project header only in a file with project lines (in a
  single-piece file it stays an unknown header, as before).
* Make / seam / assembly lines are tokenized with articles kept (a piece may be called `A`).
* `of it` / `of <piece>` is read after any place except `ring`, `top of …`, `Nth ch from hook`;
  `Nth <unit>` and `last <unit>` need it.
* A copy's last round changed by join-as-you-go skips chain-space count checks (the definition's
  own compile checked them); stitch counts are still checked.

## Earlier rounds, picots, single chains (notation.md 3.13)

32. **Picot entries only where asked.** A round's target lists include picots only when the round
    itself works into or skips a picot (`itemsUsePicots`). Every other round sees the lists exactly
    as before, so positions (closing-arc rule, W_UNWORKED) of existing patterns are unchanged.
33. **`of Rnd N` swaps the cursor.** The compiler resolves the place with the round's cursor fields
    replaced by that round's own cursor (`withCursor`), so every unit and extent works unchanged;
    `same st` afterwards is the place just used, wherever it was. The round just finished named
    explicitly is the ordinary cursor, except for `first`.
34. **Spine stack.** `Nth ch from hook` on a new chain run of the round, while the chain cursor has
    chains left, pushes that cursor; it is popped when the branch is used up, and dropped as soon as
    the round takes a target from its list again. A run closed by a picot and then addressed from
    the hook (`ch 9, ch-3 picot, sl st in 2nd ch from hook`) was a chain space before; now it is a
    plain chain (no corpus file or fixture had this).

## Vintage batch 3 follow-up (NOTATION_FEEDBACK K1-K6; notation.md 3.4, 3.13, 4a)

42. **`sk … of Rnd N`.** A skip takes a round reference and skips on that round's cursor
    (`withCursor`), like any place. `N rnds below` after a skip is `E_SYNTAX`. A round that opens with
    such a skip (nothing made, nothing used yet) remembers the stitch skipped (`earlierSkip`): a
    counting turning chain made next stands on it, so "ch 3, 1 tr over each tr" written
    `sk next st of Rnd 2, ch 3 (counts as dc), …` keeps the round's symmetry. When the counting
    chain comes first, its base is the first stitch of the round just finished as before, and that
    single list entry (`tchBase`) does not count against a round that otherwise works only into
    earlier rounds (no `W_UNWORKED`, when that round goes all the way round an earlier one: 10c).
43. **`same sp` after chains of a space** resolves to the space the last-used chain belongs to
    (chain spaces and chain rings), when the unit is a space unit and its length (if given) is that
    space's. `same st` / `same ch` and the `… ch of same sp` form are unchanged. No corpus file or
    fixture used `same sp` after a chain, so no graph changed.
44. **Slip-stitch loop rounds (`slipLoops`).** Decided before the round is compiled, from its
    items: no stitch item other than `sl st`, no counting chain, picot, ring or `along`, and at
    least two chain runs (adjacent chain items are one run; a run inside a repeat or a repeated
    group counts twice). Every chain run is then a loop (`tchCandidate` false), and the first loop
    sets `loopBase` exactly like `ch N (loop)`, so a plain `join` closes the round at the base of
    its first loop. A look-ahead rather than a fix-up at the end of the round, so spaces are made
    in working order. No existing file had such a round without `(loop)` notes (graphs identical).
45. **Hook-worked chains of a round worked onto another are plain to the tip.** Before, the
    chains skipped at the hook end of a chain run were marked `tch` when the run opened its round
    (`tchCandidate`), so `*ch 4, sc in 2nd ch from hook, …* x8` marked the tip of the first petal
    only (K4). Marking every tip would have changed `vintage-beeton-doyley-star-16`,
    `spec/fixtures/extra/blocking/vintage_star_16`, `extra/snowflake_fern` (both with lab
    references: `*.blocking.json`, `snowflake_fern.network.json`) and `extra/earlier/branched_snowflake`,
    whose mid-round tips are plain. So the rule went the other way: only a foundation chain keeps
    its skipped chains as a turning chain — one made in the round before (`fromHook`, unchanged) or
    one that opens the piece's first round (`Row 1: ch 11, sc in 2nd ch from hook`, `Rnd 1: ch 2,
    6 sc in 2nd ch from hook`; `prevLabel` undefined). The only graph that changed is
    `vintage-beeton-doyley-star-petals-8` (its first petal of Rounds 2, 4, 6, 8, 10 lost the `tch`
    on its tip chain; the symmetry report now reads C8).
46. **Other side of an earlier round's chains (`OtherSide` cursor).** Built on first use per
    round: the round's plain chains (type ch, no role, no countsAs, in no space or ring), grouped
    in runs of consecutive ids (a picot at the tip does not split a run), runs and chains in
    creation order, all reversed when this round runs against that round. `each ch [across]`
    takes the rest of the current run. Skips with `other side of` use the same cursor. A repeat's
    progress check counts these cursors. Anchors reuse `part: "base"` (no schema change beyond the
    description).
47. **`last picot` / `Nth last ch-N sp`** (no `of it`): looked up backwards among this round's
    picot nodes / closed chain spaces. Excluded from `itemsUsePicots`, so target lists are as before.
    Previously `last <unit>` without `of it` was `E_SYNTAX`; it still is for other units.
48. **Between two stitches (K6, resolved by 49).** Formerly deferred: `{node: a, part: "gap"}` was
    rejected because many consumers read `!a.part` as "top of node a" and would misplace or drop a
    new part value. See 49 for the form adopted.
49. **Gap anchors: `{node: a, between: b}`.** An optional field on a node anchor, not a new part, so
    a consumer that ignores it still sees an ordinary anchor on a real stitch (`a`) and places the
    leg half a stitch off instead of crashing. Checked read-only on k6 repro graphs: chart layout +
    SVG, sim `buildNetwork` + `simulate`, flatness, counter `buildSteps`, yarn `estimateYarn` and the
    lab's `build_network` give results identical to the same graph with `between` stripped.
    Canonical order: `a` precedes `b` in their round's working order; at the join (`a` the last
    stitch, `b` the first) the compiler detects the wrap as "a counting node lies between the two
    ids". `between next 2 sts` = take (passes nothing, uses up the first; the second stays next);
    `between Nth and N+1th <unit>` = N − 1 takes without `lastUsed`, then the N-th. The stitch after
    must be the very next stitch-or-space entry (picots and slip-stitch entries passed over).
    Not in border rounds (perimeter/corner cursors have no simple neighbour notion).
    For full placement, chart and sim should place a gap leg at the midpoint of the tops of `a` and
    `b` (course position a + 1/2); symmetry's `Leg` would need a half-position flag (the mirror
    centre of a gap leg is `pos(a) + pos(b) + 1`, not `2·pos(a)`), otherwise e.g. Clark's coaster
    Rnd 6 is read as worked into stitch 3 and keeps C11 instead of D11 (a scratch copy of
    symmetry with exactly that change gives D11 for Clark and D8 for the gap_flower example).
50. **`last st` / `last <stname>` / `top of last dc` (L2).** Looked up backwards among this round's
    nodes like `last picot` (47): `st` = any counting node, a stitch name via `entryMatches`, `sl st`
    any slip stitch. `top of` before a `last` place sets `top` on the AST (printer round-trip only).
    Excluded from `itemsUsePicots` / `itemsUseSlsts` so the target lists stay as before.
51. **Slip stitches as targets (L1).** `itemsUseSlsts` (a place whose unit is `sl st`, outside
    `last`) turns on `slst` entries for that round's lists via `buildTargetsWithSlsts`. Eligible:
    no `joinAt`, not a seam, every anchor outside the slip stitch's own round (so joins, ring joins,
    picot closures and travel back into the round are not targets). The exported `Entry` type and
    `buildTargets` are unchanged (other modules narrow `Entry` exhaustively); the wider
    `TargetEntry` is internal to the compiler. `W_UNWORKED` counts trailing slst entries only in a
    round that actually took one.
52. **Counting chain over a loop round (L3).** A counting turning chain whose round just finished
    left no stitch target (only spaces) stands on `yarnBase` (the join slst of that round, else this
    round's last leading slst) — before, it was `E_NO_TARGET`. Not applied inside `of Rnd N`.
53. **trtr / qtr (item 5).** New types in `stitches.json` (tch 6 / 7; UK `qtr`/`quadtr` → trtr,
    `quintr` → qtr), `stitch_params.json` (height = dtr + one / two tr→dtr steps, width = dtr's),
    `yarn_defaults.json` (b = 2 + 2k/(k+1), events = 3 + 2k for k yarn-overs). All nominal
    extrapolations, not measurements. The app's yarn model and the lab now read tch and the
    simple-stitch list from the shared tables instead of their own copies.
54. **Reverse sc rounds (3.14, B1).** `rsc` (US `rsc`/`reverse sc`, UK `rdc`/`reverse dc`, both
    `crab st`/`crab stitch`; the AST keeps the spelling as `alias` for the printer). `scanReverse`
    looks at a round's items before it is compiled: any `rsc` makes the round reversed. Internally
    the compiler runs it as a turned round (`c.turned = true`: the cursor walks the reversed list,
    the same code path), but the `Round` record says `turned: false, reversed: true` (the key is
    written only when true, after `turned`, so older graphs are byte-identical). A round with no
    previous round in its piece (a project border) reverses its start list. The perimeter round
    (3.9) keeps its list. `targets.ts borderLists` treats `reversed` like `turned` for the corner
    lists of the next border round (only for later consumers; nothing may be worked onto it yet).
55. **Reverse sc errors.** All `E_SYNTAX`, checked once at the round start (`checkReverse`): a
    round worked onto a reversed round (and that round is not compiled further), a counting
    forward stitch in a reversed round (sl st, ch, joins and picots are fine), `turn` in it (then
    `compileTurn` does nothing more), the previous round ending in `turn`, a leading `do not turn`
    in a turned non-reversed round (rows: "rows are turned automatically"), a trailing `do not
    turn` followed by a turned round. `do not turn` / `don't turn` / `without turning` is a
    `noTurn` item: no nodes (counter `NO_NODES`), printed back as written.
56. **Counting turning chain that is a space (C2C, 3.14).** `CountsAs.counts.space`: the counts-as
    note takes `, sp`, `and sp`, `+ ch-3 sp`, `, ch-3 sp`, `space` (tried before and after the
    `ch m` extra-chain branch, so `+ ch-3 sp` is not read as extra chains). With `space`,
    `compileChain` adds a `chsp` over exactly the chains of that item (still `role: tch`, last one
    `countsAs`). The validator's "space lists a turning chain" `G_SPACE` is waived when all the
    space's chains are tch and the last counts.
57. **Skipped-chain note (C2C increase tile).** `Nth ch from hook (skipped ch count as X[, sp])`
    on the place (`skipped` on the fromHook AST place). The N−1 skipped chains become `tch`, the
    top one `countsAs: X` with `into: [{node: the chain worked into}]` (the stitch it stands on),
    plus a `chsp` with `sp`. Only for a chain made in this round (`E_SYNTAX` for a foundation chain
    of an earlier round: its round would get the counting node) and not already tch or a space.
    `describeNode` adds ", ch-N sp" to a tch that is also a space: "ch 3 (counts as dc, ch-3 sp)".
58. **The other side of this round's own chain (3.13, leaves worked up both sides in one round).**
    `fromHook` on a run made in this round sets `RoundState.hookRun` (the run's chains, base to tip;
    a new run worked back from the hook replaces it and resets its cursor `ownSide`). From then on,
    `otherSideRound` returns this round for an `other side of …` place or skip without `of Rnd N`;
    the cursor walks `hookRun` from its base and runs out at its tip (`E_NO_CHAIN`). Before that (and
    in rounds without `… ch from hook`) nothing changed: the round just finished. In a round whose
    items use `… ch from hook` (`usesHook`), an unqualified other-side request never gates `*…*
    around` (`reqRemaining` false). Not an earlier round: `usedEarlier` is not set. Every committed
    `.cro` compiles to the same graph and diagnostics as before (checked by hash).
59. **Skipped-chain note, extended (3.4, NOTATION_FEEDBACK M3b/M4).** The AST note is now
    `SkippedNote { type?, space?, extraCh? }`. `(skipped ch count as X, ch m)`: of the N−1 skipped
    chains (made order) the first N−1−m−h stay plain (foundation chains under the first mesh), the
    next h = `tch(X)` are `tch` (top `countsAs: X`, `into` the last plain one, else the chain worked
    into), the last m (nearest the hook) are a `chsp`. Parser: N−1 < m+h and `ch m` with `sp` are
    `E_SYNTAX`. `(skipped ch form a [ch-N] sp)` / `(skipped ch as sp)` / `… loop`: no `type`, the
    chains are one `chsp`, no role, no count. `ChainRun.skipNote` stops `closeRun` (and the
    closed-foundation branch of `fromHook`) from marking those chains `tch` again; a second note on
    the same run is `E_SYNTAX`. The printer writes `(skipped ch form a sp)` for the space form.
    Existing `(…, sp)` / plain forms compile as before (hash-checked).
60. **Counting chain on a foundation chain (3.4, M3a).** `compileChain`: when no target was used,
    no ring applies, the round below left no stitch / base / row-end target and `foundationRun()`
    is an unaddressed plain chain run, the counting chain stands on its last chain (marked
    addressed, pushed on `chainsWorked`) and the chain cursor walks the rest from the hook. Was
    `E_NO_TARGET`, so no earlier pattern changes.
61. **`same st as join` in a turned joined round (3.5, M5).** The parser keeps `asJoin: true` on a
    `same` place written `as join` / `as sl st` / `as ss` (printer: `same st as join`). In the
    compiler only `startAtJoin()` reads it: when `same` has nothing to repeat yet (`lastUsed`
    undefined) in a turned `Rnd` (not a row, reversed, perimeter or corner list, not inside
    `of Rnd N`) with nothing used, and the round below is `joined` with a slip stitch into a node,
    the target list is rotated so that node's entry comes first (cyclic; the rest stays in the
    turned order). `same st` without the words is unchanged.
62. **Leg lists (3.6, M6).** `StitchItem.legs: LegItem[]` (a `{kind: 'leg', n, target}` or a
    `SkipItem`), parsed after a `tog` / `cluster` name with no target when `(` is followed by
    `N leg(s)`, `leg in` or `in`/`into`; legs must add up to the spec's n and the list must start
    and end with a leg (`E_SYNTAX`). `compileLegs` resolves each leg in order (`N legs in next st`
    repeats the single slot; `N legs in next N sts` takes N slots; other counts are `E_SYNTAX`),
    skips via `compileSkip`, and pushes one node with all the anchors; a cluster keeps
    `tag: 'cluster'` only when every leg names the same place (`G_CLUSTER`). `requests()` expands
    the legs so `*…* around` gates on them.
63. **Rows not turned (3.14, M7).** `compileRound`: a row after a row (`autoTurn`) that has a
    leading `do not turn` (`scanReverse.leadingNoTurn`) or follows a trailing one (`noTurnNext`)
    is compiled with `turned = false` (list in made order, `Round.turned` false, not `reversed`),
    so `checkReverse` no longer errors there; rounds keep the old errors. `perimeterTargets`
    (targets.ts) decides each row end's side by counting the turned rows above it (`same(k)`)
    instead of the parity `(lastRow − k) % 2`; identical when every row is turned.

## Notation 2 (notation.md 3.3.1; docs/decisions.md 48)

64. **Version header.** `notation: 2` sets `PatternAst.version = 2` (parser.ts, `KNOWN_HEADERS`;
    other values than 1/2 are `E_SYNTAX`; it is filtered out of the `W_UNKNOWN_HEADER` known-key
    list so notation-1 diagnostics are byte-identical). Not in `meta`; the printer keeps the header
    line. A project's definition compilers inherit the version (project/compile.ts).
65. **Rotation.** `compileRound`: when `version === 2`, the round below is joined and not a
    perimeter, `joinEntry` finds J (the anchor of the closing slip stitch, if it is an entry of the
    list) and the list becomes `[after J …, J]`; `hookJoin` / `joinLast` are set. `atHook()` (used
    by `same` on a non-space unit, the counting chain's base, `between same st and next st`) moves J
    to the front if nothing has been used yet. `compileTurn` keeps J last. Turned lists already end
    with J (no-op). Earlier-round lists (3.13) are not rotated.
66. **Border lists.** `sideLimit` starts at the cursor in notation 2 (a corner at the cursor ends
    the side), at cursor + 1 in notation 1.
67. **W_UNWORKED.** Notation 2: when only J is left and the entry before it is a space the round
    worked into, nothing is reported (J is passed over on the way to that space).
68. **Converter** (convert.ts). `toNotation2` compiles the notation-1 text with `hookProbe`
    (graph/compile.ts `HookEvent`: the first use of J per round — `same`, `tch` or a `take` that
    consumed / passed it — with the item path, leg and `slots`), rewrites those items textually,
    adds `skip`-before-join tails only for rounds whose per-round diagnostics would change, and
    verifies (graph without `src` + sorted diagnostics + `W_SHAPE`). Probe compiles lift the node cap
    20× so generated king-size blankets convert. `generatedNotation2` (verify off; the hash proof is
    the test) is what the generators call, with a line map for their per-round texts.
    A peeled repeat writes its first copy out (`*A* xN` → `A', *A* x(N−1)`); a bracket without a
    place loses its brackets on the peeled copy, and a remaining `x1` is written out plainly.
69. **Assist** (assist/consume.ts `leadsOnJoin`, `roundConsumption`). A notation-2 round that opens
    with `same st` works the join stitch, one target more than `consumption` counts; and its first
    repeat is often written out before the repeat. Re-balancing a later round counts those peeled
    copies toward the symmetry order and in the note (`×24 → ×12` for `…, *…* x23`).

## Rings and picots made earlier in the round, beginning cluster, loop-opened rounds (N1, N7, N8; 2026-12-05)

70. **Ring closed from the hook** (notation.md 3.4). Parser: `sl st|join in Nth ch from hook to form
    ring` → `RingJoinItem.fromHook`. `compileRingJoin` splits the open chain run: the last N chains
    become a new run (the ring), the earlier chains are closed as their own run first (`closeRun`
    classifies them as chsp / tch / plain as anywhere else). A ring whose first chain is after the
    round's first node (`run.nodes[0] > c.start`) gets `space.mid = true` (types.ts, schema, coreApi
    `GraphSpace`). No existing file or generator output closes a ring mid-round, so no graph changed.
71. **Ring entries** (graph/targets.ts `RingEntry`). Built only when the round names the unit
    (`itemsUseRings`: `next|each ring`, `sk next ring`, a `picotOf` whose inner place does), placed
    at the position of the ring's first chain; `entryMatches` keeps them out of `st` / `sp` / `all`.
    `checkUnworked` counts them only after a ring was worked (`workedRing`), as picots.
    `last ring` / `Nth last ring` / `first ring` (lastHere / first) read `this.spaces` of the round;
    `ring just made` is `in ring` (the most recent ring) spelled out.
72. **Picot of a ring or space** (`Place.picotOf`). `Compiler.picotOf` resolves the inner place with
    the ordinary resolver (so `next ring of Rnd 2` moves that round's earlier cursor), then collects
    picot nodes after the space's last chain whose nearest non-picot predecessor has an anchor into
    the space. Ordinals count in the order made; `fromEnd` from the end. Assist (`consume.ts`) treats
    `picotOf` and ring units as unknown consumption (null), as for other 3.13 places.
73. **Beginning cluster** (`CountsAs {kind:'leg'}`). `compileChain` stands the chain on a base as for a
    counting chain (`chainBase`, shared with the counting-chain branch), marks the chains `tch`
    without `countsAs` and sets `pendingLeg`. The next node made must be a decrease/cluster built by
    `compileTog`, `compileLegs` or a cluster `emitUnit`; `withLeg` prepends the base to its `into`
    and clears `pendingLeg` (`legTaken`). Any other node (`pushNode`) or the end of the round with
    `pendingLeg` set is `E_SYNTAX`. The cluster's `tag` is unchanged (a cluster tag is still given
    only when all legs are in one place, so the base does not add one).
74. **Counting chain after a loop-opened unjoined round** (N7, notation 2 only). `Compiler.loopOpened`
    records rounds that opened with a chain loop (`cur.loopBase`). In `compileRound`, when the
    round below is in it, is not joined and ends with a stitch entry, and the new round is not
    turned / a border / a corner list, the list is treated as after a join with that last stitch as
    J (`hookJoin` + `joinLast`, the entry moved to the end), so `atHook()` serves the counting
    chain. Separately, a round in notation 2 whose opening loop rises from the round below's join
    slip stitch sets `loopOnJoin`: a lone J left after the cursor is not `W_UNWORKED`.
75. **Hash proof** (2026-12-05): compile hash (graph JSON + diagnostics) of all 130 tracked `.cro`
    files, their `toNotation2` conversions, and every generator preset plus 50 seeds per designer
    (doily v1-3, motif v1-3, mandala, snowflake, blanket; 793 entries) identical before and after
    these changes (the corpus files edited to use the new forms excepted).
76. **Drop-loop join** (3.15). `JoinItem.drop` (`'drop'` for `drop loop … through <place>`,
    `'join'` for `join with drop loop [through <place>]`); `Target.prep` gains `'through'`. The
    compiler runs the ordinary `compileJoin` and only adds `tag: 'drop'` to the slip stitch it makes,
    so the anchor, chain-loop closing and round join are those of `sl st in` / `join`.
77. **Knot stitch** (3.15). `StitchSpec {kind: 'knot', length?, alias?}`; with a target it is
    `E_SYNTAX`. `compileStitch` pushes `{type: 'ch', into: [], tag: 'knot', length?}`; `pushNode`
    closes the open chain run before it and never adds it to one. Targets: `KnotEntry`, built by
    `buildTargetsWithSlsts(…, withKnots)` only when `itemsUseKnots` (unit `knot`) holds; `entryMatches`
    keeps knots out of `st` / `sp` / `all`; `checkUnworked` counts them only after a knot was worked
    (`workedKnot`). Count unit `{kind: 'tagged', tag: 'knot'}` ("knots").
78. **Roll stitch** (3.15). `StitchSpec {kind: 'roll', wraps?, alias?: 'bullion', form?}`; `emitUnit`
    makes an `hdc` with `tag: 'roll'` (and `wraps`). `entryMatches` for a stitch name (`next hdc`)
    excludes nodes tagged roll. Count unit `{kind: 'tagged', tag: 'roll'}` ("roll sts").
79. **Padding ring** (3.15). `RingItem.padding {wraps?, word}`; the ring space gets `padding: true`
    and `wraps`. Everything else is the magic-ring path.
80. **Short rows** (3.15). `LeaveItem {n?, unit, form}`; `compileLeave` records it (rows only, once);
    after the items `finishShortRow` holds `targets.slice(cursor)` in `Compiler.held[index]`, checks
    `n` (`E_COUNT_MISMATCH`) and emptiness (`E_NO_TARGET`), sets `Round.short`. `compileRound` appends
    `held[index - 2]` to the (reversed) list of a turned row whose previous row is turned too.
    `checkUnworked` returns early for a short row. Validator: an anchor into row t from row t + 3
    (the row that picks the held stitches up) is not `G_ANCHOR_ROUND` when `rounds[t + 1].short`
    (any later row until 2026-12-09, open question 10d).
81. **Row ends of one side** (3.15). A `Row` whose previous round is a row, not reversed, whose items
    use the `rowEnd` unit, gets `sideRowEnds(nodes, rounds, index - 1, pieceStart)`: one `rowEnd`
    entry per row of the block, last row first, on the side where the last row ended (flip parity
    counted from `rounds[k + 1].turned`). The noun in `E_NO_TARGET` stays "stitch" for row ends, as
    before, so old diagnostics are unchanged.
82. **Validator `G_TAG`** (graph/validate.ts): drop only on slst, knot only on a plain ch, roll only
    on hdc; `length` only with knot (> 0); node `wraps` only with roll (integer ≥ 1).
83. **Hash proof** (2026-12-06): 487 texts (every tracked `.cro`, every preset, 30 seeds per
    designer, frozen before the change), 1108 hashes (compile graph + diagnostics, US/UK print, and
    `toNotation2` for files): identical before and after.
84. **Joining at picots / loops** (spec/project.md 4, 2026-12-07): `joining side a to side b of P at
    picots | at loops`, `joining picot a to picot b of P`, `loop a to loop b`. Parser
    (notation/project.ts) adds `at` to the piece-name stop words; `Side.picots` (project/sides.ts,
    rounds only: a picot belongs to the side of the target before it); `facingWithPicots` is the
    list `along` walks, so `Nth picot of it` works in explicit joins. A joined ch-k picot is
    compiled as a ch-(k−1) picot plus the join slip stitch right after it (`JoinPlan.picots`,
    `joinAt: "chain"`); `pieceGraph` drops that slip stitch and gives the picot its chain back.
    Circles record the nearest touch points (`point` / `toPoint`) for the placement solver.
85. **Ring covers** (notation.md 3.4, 2026-12-07): `isRingCover` (graph/targets.ts) keeps stitches
    whose every leg is in a `mid` ring of their own round out of later rounds' target lists;
    `Nth st of next ring` reuses the `picotOf` place with unit `st` (rings only). Hash proof: the
    same 1108 texts as item 83 compile to identical hashes after both changes (one fixture,
    `granny_octagon`, differs from the item-83 run because another owner changed flatness corner
    detection, not because of these changes).
86. **Ring covers narrowed to rows** (notation.md 3.4, 2026-12-07): `coversPassed(kind)` in
    graph/targets.ts; `buildTargets` / `buildTargetsWithSlsts` take the kind of the round worked
    into (compile.ts, sides.ts, `targetsOfGraphRound`, `perimeterTargets`, `cornerTargets` pass
    it). Only a `row` passes its ring covers over; a `round` keeps them as targets, as on main,
    because the doily designer's tatting-ring layer travels over them (`sl st in next 7 sts`,
    zones.test "tatting rings made mid-round" failed with E_NO_SPACE). Hash proof: 744 texts
    emitted by origin/main's generators and its tracked .cro files (doily presets and seeds v1-9,
    mandala presets and seeds, 100+100 tatting-ring zone specs, motif presets and seeds) compile
    to identical graph+diagnostic hashes with origin/main's compiler and this one. Pinned by
    spec/fixtures/extra/n9/tatring_round_travel.cro and two tests in n9.test.ts.
87. **Owner's answers to the notation open questions** (docs/notation_open_questions.md, 2026-12-09;
    tests in `answers.test.ts`). Parser: `M st in next N <unit>` with M, N > 1 compiles as before
    (M in each) with warning `W_COUNT_PLACE` (1-C; the message names `M st in each of next N <unit>`,
    which parses, row ends included); an `xN` count followed by a place, `sc x3 in next st`, compiles
    as before (3 in one place) with warning `W_SUFFIX_COUNT` (2-B; `sc 6 in ring` stays 6 sc in the
    ring, unwarned) — warnings, not errors, under decision 65; a `colors:` key `RS` / `WS` is `W_UNKNOWN_HEADER` (13-A). Compiler: the empty
    round and the count mismatch say how to write a group when the count names stitches (3-A);
    `W_GROUP_NO_PLACE` for a placeless group of counted stitches in mid-round (4-B, once per group);
    `notePass` records one typed `next <stname>` that passed 5 or more stitch entries, on the
    round's own `typedPasses` map (not swapped by `withCursor`, so passes on an earlier round's
    cursor are kept), reported first in `checkUnworked` (5); typed-only counts should sum to the
    stitch count, warning `W_COUNT_INCOMPLETE`, reported only when every part matched (6-B); a plain name beside a group kind
    passes with or without the group members (8); `XNtog` after `(counts as leg)` is tagged
    `cluster` when every anchor, the base included, is one place (9-C; its node id goes in `begunClusters`, and a count passes whether it names it as
    a `cl` or as the stitch it was written as, so no count that passed before fails); `ChainCursor.foundation`
    marks a walk along a foundation chain and what is left of it is `W_UNWORKED` (10a); the closing
    arc spans at most its chain count + 2 (10b); the earlier-round exemption needs an earlier
    cursor (or other-side cursor) with at most 2 stitch/space entries left (10c); `defaultUnit`
    takes the next chain while this round's from-hook chain cursor has chains left, and `takeDefault`
    goes back to the round below once that chain runs out mid-item (11-B).
    Validator: the short-row exemption only for row t + 3 (10d). Corpus check:
    docs/notation_open_questions_cost.md and its "Implemented" section.
88. **Clones knot, `working over <space>`, cords and rings** (notation.md 3.17, 2026-12-11; tests in
    `n317.test.ts`). Each form was an error before, so every text that compiled compiles to the
    same graph and diagnostics: `app/scripts/notation-identity.ts` hashes 1,645 built-in texts
    (442 .cro files of the corpus, spec and frozen presets; 723 pattern-like string literals of
    app/src, tests included; each designer's "surprise me" for seeds 1-80) before and after.
    Choices the spec text of 3.16 left open, and where the contract decided:
    * `around` / `over` + a space already compiled as an ordinary stitch in the space, so the
      `around: true` mark needs new wording: `working over <space place>`. The resolver copies the
      anchors (`resolve` wraps `resolvePlace`), so `c.lastUsed` stays unmarked and a later `same sp`
      is ordinary.
    * `(N clones knots)` stays an unknown count unit (`I_COUNT_UNVERIFIED`): a known unit could turn
      that info into `E_COUNT_MISMATCH` on a text that compiled before.
    * The Clones knot includes its closing slip stitch (the printed instruction does: "catch down in
      the chain at the base"); it ends the chain run as a knot stitch does (`pushNode`'s `knot`).
    * `(N wraps)` after `clones knot` at the end of a round is the knot's, not a count
      (`extractCountBody`); roll stitches keep the old reading there (a count), since texts with
      it compile.
    * `working over cord` is held across rounds (`Compiler.cordHeld`, reset by `beginPiece`); a
      label `(over cord)` only for its round (`RoundCtx.cord`). `drop cord` ends whichever is held.
      The label regex takes `(over …)` only after the colour; `(over` without a known word is not
      a label, exactly as before.
