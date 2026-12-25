# Crochet notation (`.cro`) — grammar and semantics, v0.1 (+ border extension 3.9, colour changes 3.10, declared shape 3.11, multi-piece patterns 3.12, earlier rounds, picots and single chains as targets 3.13, between two stitches and stitches of the same round 3.13, reverse sc and corner-to-corner tiles 3.14, drop-loop joins, knot and roll stitches, padding rings, short rows and row ends of one side 3.15, Clones knots, joins worked over a chain and rounds worked over a cord or ring 3.17, repeats that stop short of the end and rows that repeat earlier rows 3.18)

This is the text notation the editor, corpus and fixtures use. It is deliberately close to how
patterns are written in English (US terms by default) but is strict enough to compile
deterministically to the stitch graph (`pattern.schema.json`).

The reference implementation is the TypeScript parser/compiler in `app/src/core/notation` and
`app/src/core/graph`. When the implementation and this document disagree, that is a bug in one
of them: fix it and record the decision in `docs/decisions.md`.

## 1. File layout

```
# comment (to end of line)
title: Flat sc circle
terms: US                  # US (default) | UK
notation: 2                # 2 | 1 (default when absent, 3.3.1)
yarn: worsted-4
hook: 5.0mm
source: original
license: CC0-1.0

Rnd 1: mr, 6 sc in ring. (6)
Rnd 2: inc x6. (12)
Rnd 3: *sc, inc* x6. (18)
```

* **Header lines** `key: value` come before the first round line. Keys are free-form identifiers;
  known keys: `title`, `terms`, `yarn`, `hook`, `source`, `license`, `author`, `year`, `notes`,
  `params` (id of a parameter set in `stitch_params.json`), `colors` (the palette, e.g.
  `colors: A Oatmeal #e9dfcc; B Sage #a3b18a` — kept as written in `meta.colors` and read as a
  palette into `meta.palette`; colour changes are part of the graph, 3.10; in this header a `#`
  that starts a hex colour is not a comment), `shape` and `shape-from` (the declared outline,
  3.11), `notation` (the notation version, `1` or `2`, 3.3.1; anything else is `E_SYNTAX`).
  Unknown keys are kept in `meta.extra`.
* **Declared symmetry** (informational, 2026-12-07). `symmetry: D8` or `symmetry: C8 (rotation
  only, by design)` states the group the design intends: `D<n>` with mirror axes, `C<n>` rotation
  only (leaning wings, one-way flames, a whorl). It is kept in `meta.extra.symmetry` and changes
  nothing in the graph; the symmetry check compares it with what the stitches have and reports a
  declared `C<n>` as intended, not as a missing mirror. A value that does not start `C<n>` or
  `D<n>` is `W_UNKNOWN_HEADER`.
* **The form lace is stiffened on** (informational, 2026-12-24). `form: cone, 80 mm wide, 125 mm high,
  3 mm tip, to Rnd 25` names the round body that the finished lace is drawn over and dried on. It is
  kept in `meta.extra.form` and changes nothing in the graph; the 3D view "On a form" reads it
  (`spec/physics.md` 7.8). Sizes are in mm, in any order after the kind:

  | kind | needs | may have |
  |---|---|---|
  | `cone` (a paper cone) | `wide` (across the foot), `high` | `tip` (across, where it is cut off) |
  | `bell` (a ball pushed up into a cone) | `ball`, `wide`, `high` (of the whole) | |
  | `egg` (one end of an egg, to where it is widest) | `wide`, `high` (of the whole egg), `blunt end` or `pointed end` | |
  | `jar` (straight sides) | `around`, `high` | |
  | `doll` (a small ball on a cone: a head and a skirt) | `ball`, `wide`, `high` (of the whole) | |
  | `flat` | | |

  `to Rnd 25` is the round that ends at the foot of the form; what follows is its edge. Without it that is the
  last round. `tip down`: shown with its beginning at the bottom. In a pattern in pieces every piece has its own,
  by name: `form: Body: doll, 24 mm ball, 78 mm wide, 120 mm high; Left wing: flat; Right wing: flat`. A value
  that is not understood is `W_UNKNOWN_HEADER`, as any `form:` line was before.
* **Notation version.** `notation: 2` (a header line, anywhere before the first round) reads the
  places after a join the way crocheters do: the hook sits on the join stitch (3.3.1). A file
  without the header is **notation 1** and compiles exactly as it always did (`notation: 1` says
  the same explicitly). The version belongs to the whole file, a project's pieces and border
  included. The printer keeps the header, so US/UK conversion preserves the version. New files
  (editor templates, every designer and generator) are written in notation 2; files in notation 1
  stay valid forever, and the editor offers an explicit "Update to notation 2" (never automatic)
  that rewrites them to the same stitches (3.3.1, *Converting*).
* **Round lines** start with a label and a colon:
  `Rnd N:` | `Round N:` | `R N:` | `Row N:` | `Foundation:` (alias `Start:`, `Setup:`; this is
  round 0 and may appear only first).
  * A range label `Rnds 6-10:` (also `Rnd 6-10:`, `Rows 2-5:`) repeats the instruction once per
    round in the range.
  * A label may name the colour its round starts in: `Rnd 3 (B):`, `Rnd 3 in B:`,
    `Rows 13-18 (B):`, `Rows 2-120 (even) (B):`, `Foundation (A):` (3.10).
  * A round label (not `Foundation`) may say that every stitch of the round is worked over a cord or
    a ring as well: `Rnd 5 (over cord):`, `Rnd 5 (over padding cord):`, `Rnd 12 (over ring):`,
    after the colour if there is one (`Rnd 5 (B) (over cord):`) (3.17).
  * An **odd/even range** `Rows 2-120 (even):` / `Rows 3-121 (odd):` repeats the instruction on the
    rows of that parity only. Consecutive odd/even labels of the same kind form one block whose rows
    are worked in number order (2, 3, 4, …), each from its own label — the usual way to write a
    two-row repeat (moss stitch, granny stripe, shells). Both ends of such a range must have its
    parity, and together the block's ranges must cover every number once (`E_ROUND_NUMBER`).
  * Round numbers must increase by one. A gap or duplicate is error `E_ROUND_NUMBER`.
  * A round's text continues until the next label, header or end of file, so long rounds may wrap
    across lines.
  * `Row` lines are worked flat: the work is turned between consecutive rows automatically
    (an explicit `turn` is accepted and changes nothing: at the start of a row, `ch 1, turn, …`, or
    at its end, `…, turn.`, it is the usual way rows are written and draws no note; a `turn` with
    stitches after it in the same row is `I_REDUNDANT_TURN`). `Rnd` lines are worked in the round without
    turning unless an explicit `turn` appears: a `turn` before the round's first stitch — first,
    or after its starting chain, before anything is worked into the round below (`ch 1, turn, sc in each st
    around`) — turns that round; a `turn` after a stitch (`…, join, turn.`) turns the next round.
    A counting chain is a starting chain too: `ch 3 (counts as dc), turn` turns that round and the
    chain stands where it stands after `turn, ch 3 (counts as dc)` (audit 2, 2026-12-08); so does
    `ch 4 (counts as dc, ch 1), turn` (2026-12-22, decision 104; before, it turned the next round).
* Keywords and stitch names are case-insensitive. `×` and `x` are interchangeable.
* Item separators inside a round: `,` `;` and `.` are equivalent. A trailing separator is allowed.

## 2. Grammar (EBNF)

```
pattern     = { header } , round , { round } ;
header      = KEY , ":" , TEXT , NEWLINE ;                 (* notation: 1 | 2 — 3.3.1 *)
round       = label , ":" , ( sequence | likerows ) , [ count ] , [ SEP ] , [ fasten , [ SEP ] ] ;
likerows    = ( "repeat" | "rep" ) , ( "Row" | "Rows" | "Rnd" | "Rnds" | "Round" | "Rounds" ) , INT , [ ( "-" | "to" | "and" ) , INT ] ,
              [ "once" | "twice" | ( INT | NUMBERWORD ) , [ "more" ] , "times" ] ;               (* 3.18 *)
label       = ( ( "Rnd" | "Round" | "R" | "Row" | "Rnds" | "Rounds" | "Rows" ) , INT , [ "-" , INT , [ "(" , ( "odd" | "even" ) , ")" ] ]
              | "Foundation" | "Start" | "Setup" ) , [ labelcolor ] , [ labelover ] ;   (* labelover: not on Foundation *)
labelcolor  = "(" , KEY , ")" | "in" , KEY ;                                      (* 3.10 *)
labelover   = "(" , "over" , ( "cord" | "padding" , "cord" | "ring" ) , ")" ;    (* 3.17 *)

sequence    = item , { SEP , item } , [ SEP ] ;
SEP         = "," | ";" | "." ;
item        = repeat | group | stitch | chain | skip | join | ring | turn | fasten | otherside | color
            | drop | leave                                                           (* 3.15 *)
            | cord ;                                                                 (* 3.17 *)
cord        = ( "working" , "over" | "drop" ) , ( "cord" | "padding" , "cord" | "ring" ) ;  (* 3.17 *)
drop        = "drop" , ( "loop" | "lp" ) , [ "and" ] , [ ( "pull" | "draw" ) , [ "it" ] ] ,
              ( "through" | "in" | "into" | "to" ) , place ;                         (* 3.15 *)
leave       = ( "leave" | "leaving" ) , ( INT | "rem" | "remaining" | "rest" , [ "of" ] ) ,
              [ "st" | "sts" | "stitch" | "stitches" ] , "unworked" ;            (* 3.15, rows only *)
color       = ( "change" , "to" | "with" | "join" | "colour" | "color" ) , KEY ;     (* 3.10 *)
KEY         = a key of the colors: header (A, B, MC, CC1 …) ;
otherside   = "working" , ( "along" | "across" | "in" | "on" | "into" ) ,
              ( [ "opposite" | "other" | "back" | "bottom" ] , "side" | "unused" , "loops" ) ,
              "of" , [ "foundation" ] , ( "ch" | "chain" ) ;                    (* 3.9 *)

repeat      = "*" , sequence , "*" , times                       (* *sc, inc* x6 *)
            | "*" , sequence , SEP , "rep" , "from" , "*" , reptail ;  (* *sc, inc; rep from * around *)
group       = ( "(" , sequence , ")" | "[" , sequence , "]" ) , [ target ] , [ times ] ;
times       = ( "x" | "×" ) , INT | INT , "times" | extent ;
extent      = "around" | "across" | "to" , "end" | [ "across" ] , "to" , [ "next" ] , "corner"   (* corner: 3.9 *)
            | [ "across" ] , "to" , "next" , unit                                 (* 3.18: up to that place, not into it *)
            | [ "across" ] , "to" , "last" , [ INT ] , ( "st" | "sts" ) ;            (* 3.18: all but the last INT stitches *)
reptail     = INT , "more" , "times"        (* total = INT + 1 *)
            | INT , "times"                 (* total = INT (not INT more): see 3.7 *)
            | extent ;

stitch      = [ INT ] , stname , [ loopmod ] , [ target | leglist ]   (* 2 dc in next st; leglist: 3.6; INT > 1 with "next N" (N > 1) is W_COUNT_PLACE, 3.2 *)
            | stname , [ loopmod ] , ( "in" | "into" ) , ORDINAL , "ch from hook" , [ skipnote ] ,
              "and" , [ "in" | "into" ] , "each" , ( "ch" | "chs" | "chain" | "chains" ) , ( "across" | "to" , "end" )
                                                                  (* 3.3: == stname in … from hook, stname in each ch across *)
            | stname , INT , [ target ]                           (* sc 5  ==  5 sc; sc 6 in ring == 6 sc in ring *)
            | stname , ( "x" | "×" ) , INT                        (* inc x6 == 6 inc; "sc x3 in next st" is W_SUFFIX_COUNT, 3.2 *)
            | [ INT ] , knot , [ "(" , NUMBER , "mm" , ")" ]          (* 3.15: no target *)
            | [ INT ] , roll , [ target ]                         (* 3.15 *)
            | "clones" , "knot" , [ "(" , INT , ( "wraps" | "wrap" | "times" ) , ")" ] ;   (* 3.17: right after "ch N"; no count, no target *)
knot        = ( "knot" , [ "st" | "sts" | "stitch" | "stitches" ] | "knots" | "solomon's knot" ) ;
roll        = [ INT , "-wrap" ] , ( "roll" | "bullion" ) , ( "st" | "sts" | "stitch" | "stitches" ) ,
              [ "(" , INT , ( "wraps" | "wrap" | "times" ) , ")" ] ;
chain       = "ch" , INT , [ countsas ] ;
countsas    = "(" , "counts" , "as" , [ "first" ] , stname , [ ( "," | "+" | "and" ) , "ch" , INT ] , ")"
            | "(" , "does" , "not" , "count" , "as" , [ "a" ] , ( "st" | "stitch" ) , ")"
            | "(" , "counts" , "as" , [ "1" | "one" | "first" ] , "leg" , ")" ;      (* beginning cluster, 3.4 *)
skip        = ( "sk" | "skip" | "miss" ) , [ INT ] , corresponding | ( "sk" | "skip" | "miss" ) , [ sideof ] , ( INT , [ unit ] | [ "next" ] , [ INT ] , unit ) , [ roundref ] ;   (* 3.13; INT ≥ 1: "sk 0" is E_SYNTAX *)
join        = "join" , [ "with" , "sl st" ] , [ target ]
            | "join" , "with" , "drop" , ( "loop" | "lp" ) , [ ( "through" | "in" | "into" | "to" | "on" ) , place ]   (* 3.15 *)
            | ( "join" | "sl st in first ch" ) , ( "to form" | "into" | "to make" ) , [ "a" ] , "ring"
            | "form ring"
            | ( "sl st" | "join" ) , "in" , ORDINAL , "ch from hook" , "to form" , [ "a" ] , "ring" ;   (* 3.4, N1 *)
ring        = "mr" | "magic ring" | "magic circle"
            | ( "pr" | "padding ring" ) , [ "(" , INT , ( "wraps" | "wrap" | "winds" | "turns" ) , ")" ] ;   (* 3.15 *)
turn        = "turn" ;
fasten      = ( "fasten off" | "fo" | "finish off" ) , [ "and weave in" , [ "yarn" ] , "ends" ] ;

target      = ( "in" | "into" | "around" | "on" ) , [ loopmod , "of" ] , place
            | "working" , "over" , place ;                     (* 3.17: a place of chain spaces only *)
place       = "ring" , [ "just made" ]                                          (* 3.4, N1 *)
            | [ ORDINAL ] , ( "last" , "picot" | ORDINAL , "picot" | "first" , "picot" ) , "of" , place , [ roundref ]   (* 3.13, N1 *)
            | [ ORDINAL ] , ( "last" , "st" | ORDINAL , "st" | "first" , "st" ) , "of" , place , [ roundref ]   (* 3.4: the place is a ring (next / last / first ring); the stitches covering a ring made mid-round *)
            | "same" , unit , [ "as" , ( "join" | "sl st" | "first" , "sl st" ) ]   (* 3.5 *)
            | "first" , unit
            | "top of" , ( "tch" | "turning ch" | "beg ch" [ "-" INT ] | "ch" "-" INT )
            | [ "next" ] , [ INT ] , unit
            | corresponding                                                       (* 3.13: two pieces held back to back *)
            | "each" , [ "of" ] , [ "next" , INT ] , unit , [ extent ]      (* 2 sc in each of next 8 row ends: 3.2 *)
            | ORDINAL , "ch from hook" , [ skipnote ] ;
skipnote    = "(" , ( "skipped" | "sk" ) , "ch" , ( "count" , "as" , stname , [ "," , ( "sp" | "ch" , INT ) ]
                                         | ( "form" | "as" ) , [ "a" ] , [ "ch-" , INT ] , ( "sp" | "loop" ) ) , ")" ;   (* 3.4, 3.14 *)
leglist     = "(" , leg , { "," , ( leg | skip ) } , ")" ;                          (* 3.6 *)
leg         = [ INT , ( "leg" | "legs" ) ] , target ;
unit        = "st" | "sts" | "stitch" | "stitches"
            | stname                                  (* next dc, each sc around *)
            | [ "ch" , [ "-" , INT ] ] , ( "sp" | "sps" | "space" | "spaces" | "lp" | "loop" | "loops" )
            | "ch-sp" | "ch-sps"
            | "ch" | "chs" | "chain" | "chains"
            | "row" , [ "-" ] , ( "end" | "ends" ) | ( "end" | "ends" ) , "of" , ( "row" | "rows" )   (* 3.9 *)
            | "corner" | "corners"                                                                (* 3.9 *)
            | "ring" | "rings"                                                                    (* 3.4, N1 *)
            | "knot" | "knots" | "knot" , ( "st" | "sts" ) ;                                      (* 3.15 *)
loopmod     = "flo" | "blo" ;
count       = "(" , INT , [ countunit ] , { "," , INT , countunit } , ")" ;   (* last item of the round; only fasten may follow *)
```

Articles (`the`, `a`, `an`) and the filler words `of`, `next` where optional are ignored. An `a` /
`A` that ends an item (right before `,` `;` `.` `)` `]` `*` or the end of the text) is not an
article but a word: a colour key (`change to a.`) or a piece (`along side 1 of A,`).
`ORDINAL` is `2nd`, `3rd`, `4th`, … or `second`, `third`, `fourth`, `fifth`, `sixth`.

A parenthesised item at the very end of a round that matches `count` is a count annotation, never a group.
"The very end" ignores a trailing `fasten off`: `Rnd 9: inc x6. (12) Fasten off.` is a count followed by
fasten off. A bare count such as `(6)` anywhere else in a round is `E_SYNTAX` ("a count annotation
… must come last in the round"), not an empty group. This holds when the bracket names stitches the
round never makes or is all the round has (`Rnd 2: ch 1, sc in next 2 sts, (2 sc, 2 dc).`,
`Rnd 2: (2 sc).`): the round reports `E_COUNT_MISMATCH` or "the round has no instructions", and the
message says that a bracket at the end of a round is a count and how to write a group instead,
`(2 sc, 2 dc) in next st` (open question 3-A, 2026-12-09). A group in the middle of a round made only
of counted stitches with no place, such as `(6 dc)`, is a group (its stitches go 1 in each of the next
stitches, as without the brackets) and is warned `W_GROUP_NO_PLACE`: it reads like a count that
strayed from the end of the round, or a group that lost its place (open question 4-B; 3.6).

A line that says only `Fasten off.` (or `Finish off.`, `FO.`, optionally "… and weave in ends") ends
the last round, wherever it stands after the first round — on its own line, after the count, or
after a header line such as `notes:` that follows the rounds. After a range label (`Rnds 2-3: …`
then `Fasten off.` on its own line) it ends the piece after the range's LAST round — it is not part
of each round of the range. Before the first round it is `E_SYNTAX`. A round with no items (`Rnd 2: .` or `Rnd 2: (12)`) is `E_SYNTAX` ("the round has no
instructions").

## 3. Semantics

### 3.1 Stitch names

The machine-readable vocabulary is `stitches.json`. Canonical (US) names and what they compile to:

| Notation | Compiles to |
|---|---|
| `ch N` | N chain nodes (`type: "ch"`), no anchors |
| `sl st` (`slst`, `ss`) | `slst` node, 1 anchor |
| `rsc`, `reverse sc`, `crab st`, `crab stitch` | one `rsc` node (reverse single crochet), 1 anchor; its round is `reversed` (3.14) |
| `sc`, `hdc`, `dc`, `tr`, `dtr`, `trtr` (`ttr`), `qtr` (`quadtr`) | one node of that type, 1 anchor (`trtr`: triple treble, yarn over 4 times; `qtr`: quadruple treble, 5 times; their heights in `stitches.json` / `stitch_params.json` are nominal extrapolations, not measurements) |
| `inc` (also `sc inc`), `hdc inc`, `dc inc`, `tr inc` | 2 stitches into the same target; nodes share `group {kind:"inc"}` |
| `dec`, `invdec` | `sc2tog` |
| `<st>Ntog` e.g. `sc2tog`, `dc3tog`, `tr2tog` | ONE node of the base type with N anchors (one per leg). Default target: the next N stitches. With an explicit single place (`dc3tog in next st`) all N legs go into that one place. |
| `cl`, `N-dc cl`, `N-tr cl` (cluster), `bobble` (= `5-dc cl`) | `dcNtog` into a single place (default N=3, default place: next st); node has `tag: "cluster"`. With `over next N sts`, N its own size, it is one decrease, as `dcNtog over next N sts` (2026-12-22, decision 104), counted by `cl` or by its stitch |
| `puff`, `N-loop puff` | one `puff` node, 1 anchor, `loops: N` (default 3) |
| `pc`, `popcorn`, `N-dc pc` | one `popcorn` node, 1 anchor, `legs: N` (default 5) |
| `picot`, `ch-N picot`, `picot N` | one `picot` node, no anchor, `chains: N` (default 3). It sits on the previous stitch. Both lengths at once (`ch-4 picot 5`) is `E_SYNTAX`. |
| `shell`, `N-dc shell` | N dc (default 5) into one place; `group {kind:"shell"}` |
| `v-st`, `vst`, `v` | `(dc, ch 1, dc)` in one place; `group {kind:"v"}` |
| `fpdc`, `bpdc`, `fpsc`, `fphdc`, `fptr`, `bp…` | base node with `loop: "fp"` / `"bp"`; `fpdc around post of next dc` is the same. A post stitch takes no `flo`/`blo` (`fpdc in blo of next st` is `E_SYNTAX`), and a plain stitch "around post of" is `E_SYNTAX` (write `fpdc` / `bpdc`) |
| `sc flo`, `flo sc`, `sc in blo of next st` | base node with `loop: "flo"` / `"blo"` |

**UK terms.** With `terms: UK`, names are translated before anything else:
`dc→sc`, `htr→hdc`, `tr→dc`, `dtr→tr`, `trtr`/`ttr→dtr`, `qtr`/`quadtr→trtr`, `quintr→qtr`, `rdc`/`reverse dc→rsc` (`crab st`, `crab stitch` in both), `ss→sl st`, `miss→sk`, and likewise inside
compound names (`tr3tog`→`dc3tog`, `fptr`→`fpdc`, `3-tr cl`→`3-dc cl`). The graph always stores US types.

### 3.2 Counts and targets

* `N st` with **no target** means one stitch in each of the next N stitches: `5 sc` = `sc 5` =
  `sc in next 5 sts`. Along a chain worked from the hook it means the next N chains: after
  `sc in 2nd ch from hook`, `3 sc` goes on along the chain when no stitch is left to work into (a
  first row), and also, in a round worked onto another, while a chain of **this** round worked from
  the hook has chains left (`Rnd 2: …, ch 5, sc in 2nd ch from hook, 3 sc, sc in next st, …`: the
  3 sc go along the chain, as worked). Before 2026-12-09 (open question 11-B) the second case went
  back onto the round below. Once the chain is used up, a stitch with no target takes the next
  stitch of the round below as usual. A chain of the round before (a foundation chain) or the chains
  of a space are not "this round's chain": there, as before, only `next ch` / `each ch` walk them
  while stitches are left.
  Once the round has gone on from such a chain (worked or skipped a stitch of the round below, or
  made more chains right after closing a picot on it), a stitch with no target takes the round below:
  `ch 5, sl st in 3rd ch from hook, ch 2, sk next 3 sts, sc` works that sc in the 4th stitch. Only
  `next ch` / `each ch` still walk the chain (2026-12-22, decision 104; before, the sc went into the
  picot's chain).
* `N st in <single place>` means N stitches into that one place: `2 sc in next st`, `15 dc in ring`,
  `3 dc in same sp`.
* `st in next N sts` / `st in each of next N sts` means N stitches, one per target.
* `M st in each of next N <unit>` means M stitches into each of the next N targets, M × N in all
  (`2 sc in each of next 8 row ends`, `2 dc in each of next 4 ch-1 sps`). Written without `each of`,
  a count above 1 with a counted place above 1, `M st in next N <unit>` (`2 sc in next 2 sts`),
  still compiles as M in each (M × N in all), exactly as before, but is warned `W_COUNT_PLACE`: it
  could mean M in each or M across the N, so the message names both ways to write it,
  `2 sc in each of next 2 sts` and `sc in next 2 sts` (open question 1-C, 2026-12-09; a warning, not
  an error, so text that compiled before compiles to the same stitches, decision 65).
* `sc x5` (`×`) is `5 sc` (1 in each of the next 5 stitches). With a place, `sc x3 in next st` still
  compiles as 3 in one stitch, as before, but is warned `W_SUFFIX_COUNT` ("write `3 sc in next st`"),
  since `sc in next st x3` repeats the stitch, 1 in each of 3 stitches (open question 2-B,
  2026-12-09; a warning, not an error, decision 65). A plain
  number after the name is a count as before, with or without a place: `sc 5` = `5 sc`,
  `sc 6 in ring` = `6 sc in ring`.
* `N st in each st around` means N stitches into every remaining target of that unit.
* `ch N` never has a target. `sk N` consumes N stitch targets without working them.

### 3.3 The target list and the cursor

When a round is finished it exposes an ordered **target list** for the next round. Each entry is

* a **stitch target**: every node of the round that *counts as a stitch* — i.e. every node except
  plain chains, slip stitches and picots — plus the top chain of a turning chain that
  `(counts as …)` a stitch; or
* a **space target**: every chain space created in the round (see 3.4).

Entries are in working order. For a `Row`, or after `turn`, the next round walks the list in
reverse.

The next round keeps a **cursor** into the list. It starts just before the first entry, and that
first entry is, in **notation 1** (a file without `notation: 2`), for a joined round, the stitch the
join was made into, and for a spiral, the first stitch of the previous round. So in notation 1, at
the start of a joined round `next st` / `next dc` may be the join stitch itself (4a). In
**notation 2** the hook sits on the join stitch and `next st` is the stitch after it (3.3.1).

* `next st` moves the cursor to the next *stitch* target (silently passing over space targets) and
  consumes it. `next dc` moves to the next stitch target whose type is `dc` (passing over anything
  else). The stitches it passes over are not worked; passing 1 to 4 of them is the printed idiom
  "1 sc in next sc" and is silent, but when **one** `next dc` (any stitch name) passes over **5 or
  more** stitches, that is warned (`W_UNWORKED`: "`next dc` passes over 11 stitches of Rnd 1 without
  working them — if they are meant to be left, write `sk next 11 sts` before it"), also on an
  earlier round's cursor (`next sl st of Rnd 5`, 3.13) and in a round that works only into earlier
  rounds. Stitches a `sk` names are never counted (open question 5, 2026-12-09).
* `next ch-sp` / `next sp` / `next loop` moves to the next *space* target (silently passing over
  stitch targets). `next ch-3 sp` moves to the next space *of 3 chains*, passing over spaces of
  other lengths; only when no ch-3 sp is left but some other space is, it is error
  `E_SPACE_LENGTH` ("the next space is a ch-5 sp").
* A counted place, `st in next N <unit>` / `st in each of next N <unit>`, takes the next N targets
  of that unit in order, exactly as N separate `st in next <unit>` items would: it passes over
  targets of other units (stitches, spaces of other lengths) but never over a target of its own
  unit, and a target passed over earlier in the round is not taken again
  (`sc in each of next 2 ch-1 sps` = `sc in next ch-1 sp, sc in next ch-1 sp`).
* `same st` / `same sp` is the target most recently used in this round (does not move the cursor).
  Its unit must fit that target: `same sp` (`same ch-3 sp`) after a stitch, `same st` after a
  chain space, or `same dc` after an sc is `E_NO_TARGET` (2026-12-08; it was silently the last
  target, whatever it was). `same sp` right after chains of a space is that space, as before.
  At the start of a joined round, before any target has been used, `same st` is the first stitch
  target (the one the join landed in) and it becomes consumed (in notation 2 the join stitch, 3.3.1).
* `first st` is the first stitch-counting node of the **current** round (used by joins).
  `top of beg ch`, `top of tch`, `top of ch-3` are aliases of `first st` in a `Rnd` and of
  `next st` in a `Row`.
* `ring` is the most recently created ring space (magic ring or chain ring). Does not move the cursor.
* `Nth ch from hook` addresses the chain run made most recently (in this round or the previous
  one), counting back from the hook. After it, `next ch` / `each ch across` continue along that
  chain away from the hook. Chains skipped at the hook end of a foundation chain are a turning
  chain (4a).
* **`… from hook and each ch across`.** The commonest printed first row,
  `Row 1: ch 11, sc in 2nd ch from hook and each ch across.`, is the same as
  `Row 1: ch 11, sc in 2nd ch from hook, sc in each ch across.`: two items, the same stitch (and loop
  modifier) first in the chain counted from the hook, then in each chain left. Also
  `… and in each ch across`, `… and into each ch across`, `… and each ch to end`, and after a
  skipped-chain note (`dc in 4th ch from hook (skipped ch count as dc) and in each ch across`). It
  takes no count (`2 sc in 2nd ch from hook and each ch across` is `E_SYNTAX`: 2 in the first chain
  only, or 2 in every chain?) and no other place after `and` (`… and next ch`, `… and each st
  across`, `… and each of next 3 ch` are `E_SYNTAX`, the message naming the form to write). Before
  this form was added every such text was `E_SYNTAX`, so no text that compiled before changes
  (decision 65; app pass 2026-12-10, E3).
* Running out of targets is error `E_NO_TARGET` ("Rnd 4 needs a stitch to work into but Rnd 3 has
  none left"; "has none" / "made none" when the previous round never had that kind of target).
* `*…* around` / `across` / `to end` repeats the body until the stitch and space targets the body
  uses are exhausted. If the last repetition cannot complete: `E_REPEAT_UNEVEN`.
* At the end of a round, targets after the cursor that were never consumed or passed over produce
  warning `W_UNWORKED`: every stitch target, and every space target whose chain length is one this
  round worked into (a round that works into ch-3 sps and leaves the last ch-3 sps unworked is
  warned; ch-1 sps that a round of `sc in next st` passes over everywhere are not). This applies to
  rows too; when all that is left in a row is a counting turning chain it is info
  `I_UNWORKED_TCH` instead. A closing chain arc may span a few trailing targets (4a).
* **Foundation chains left unworked.** A row (or round) that works along a foundation chain — a plain
  chain made in the round before, walked by `next ch` / `each ch`, by `Nth ch from hook`, or by a
  counting chain standing on it (3.4) — and ends with chains of it left is warned too (`W_UNWORKED`:
  "14 chains of the foundation chain are left unworked at the end of the row"):
  `Foundation: ch 20.` then `Row 1: sc in 2nd ch from hook, sc in next 4 ch.` (open question 10a,
  2026-12-09; before, nothing was said). A chain made in the same row and worked back from the hook
  (`Row 1: ch 11, sc in 2nd ch from hook, …`, a petal's chain) is not checked this way.

### 3.3.1 Notation 2: the hook sits on the join stitch

`notation: 2` (section 1) settles how a round worked onto a joined round begins, the way crocheters
read it. When the round below was closed by a join into one of its own stitch targets (`join`,
`sl st in first st`, `sl st in top of beg ch`, `join with sl st in …` a stitch of that round), that
stitch — the **join stitch** J — is where the hook is when the new round starts. Rule:

1. **The list starts after J and ends with J.** The new round's target list (3.3) is rotated so
   that it runs from the entry after J round to J itself, last. `next st`, `next N sts`, `next dc`,
   `next sp`, `sk next st` and every other place count from the stitch after the join; `each st
   around` and `*…* around` work round the whole list and end on J (the cursor wraps round to the
   stitch the hook started on), so a round can end on the join stitch.
2. **Hook uses.** Before any target of the round has been used (or passed over), three places mean
   the stitch the hook is on: `same st` (also `same st as join`, `same dc`; `same sp` is not one),
   the base of a counting turning chain (`ch 3 (counts as dc)`, 3.4), and `between same st and next
   st` (3.13). The first of them moves J from the end of the list to the front and uses it; the
   round goes on from the stitch after J. The list is then exactly the notation-1 list.
3. **Everything else is unchanged:** consuming, passing over, `E_NO_TARGET`, `E_REPEAT_UNEVEN`,
   counts, the closing-arc rule (J lies in the stretch the arc spans) and `W_UNWORKED`.

Worked onto `Rnd 1: mr, ch 1, 6 sc in ring, join. (6)`:

| Notation 2 | Stitches into Rnd 1 (J = its first sc) | Same in notation 1 |
|---|---|---|
| `Rnd 2: ch 1, 2 sc in same st, 2 sc in each st around, join. (12)` | J, then the 5 after it | the same text |
| `Rnd 2: ch 1, 2 sc in each st around, join. (12)` | the 5 after J, then J (last) | J first, then the 5 after it (the same stitches, started one stitch earlier; the converter writes the first row's text) |
| `Rnd 2: ch 3 (counts as dc), dc in same st, 2 dc in next st, … ` | chain on J (its base), `same st` = J again, `next st` = after J | the same text |
| `Rnd 2: ch 3 (counts as dc), dc in next st, …` | chain on J, dc in the stitch after it | the same text (crocheter's "ch 3, dc in next st") |
| `Rnd 2: ch 1, sc in same st, sc in next 5 sts, join. (6)` | J, then 5 | the same text |
| `Rnd 2: ch 1, sc in next 6 sts, join. (6)` | 5 after J, then J | `ch 1, sc in next 6 sts` (J first) |
| `Rnd 2: sl st in next 2 sts, ch 1, …` | slip stitches into the 1st and 2nd stitch after J | `sk next st, sl st in next 2 sts` (vintage "Sl over 2 d", Priscilla Fig. 88) |

**Cases.**

* `next st`, `next N sts`, `next dc`, `sk next st`, `sk next N sts`: the stitch after J first. `sk`
  is never a hook use: `sk next st` skips the stitch after J.
* `next sp` / `next ch-N sp`: unchanged — J is a stitch, spaces are reached as before, passing over
  stitches silently.
* `same st` first: J (rule 2). Later `same st` is the target just used, as always. `same sp` first
  with nothing used is the next space, as in notation 1.
* **Counting chains.** `ch 3 (counts as dc), dc in next st`: the chain stands on J (its base, 3.4),
  the dc goes into the stitch after it — the same stitches as notation 1. `ch 3 (counts as dc), dc
  in same st` puts a second stitch into J. `ch 3 (does not count as st)` and plain `ch 1` are not
  hook uses: `ch 1, sc in same st` is the usual start in J; `ch 1, sc in next st` starts in the
  stitch after J and leaves J for the end of the round.
* **`each st around` / `*…* around`.** Work the whole list, J last. This is how the printed texts
  read: "1 s.c. in every stitch of the preceding round; then 1 cl.ch.st. in the 1st s.c. of this
  round" (Kerzman, leaf rosette Rnd 2) works every stitch of the round below whichever comes first;
  "Sl to second t, ch 3, 6 t over 6 t, ch 5, miss 1 t, * 7 t over 7 t, ch 5, miss 1 t; repeat from
  *" (Priscilla Fig. 42, Rnd 10) starts with the hook on the first t (the join) and ends its last
  repeat by missing that same t ("ch 5, miss 1 t" = `ch 5, sk next st, join`); "Sl over 2 d, ch 3,
  11 t on next 11 t" (Priscilla Fig. 88, Rnd 6) moves two slip stitches off the joining stitch;
  "Five ch. st. The first 3 will serve as 1 d. c.; 1 d. c. in the following third st." (Kerzman,
  ridged square Rnd 5) counts on from the stitch the chain stands on (`data/corpus/sources/`).
* **Unworked and twice-worked join stitch.** A round that ends without working J leaves it after the
  cursor: `W_UNWORKED`, as any trailing stitch (`ch 1, sc in next 5 sts, join. (5)` on 6 sts: "1
  stitch of Rnd 1 is left unworked at the end of the round"). One exception keeps granny and lace
  rounds quiet: when the round worked into the **space right before J** and ends there, J is passed
  over as any stitch on the way to a space is (`*3 sc in next ch-2 sp* x4, join` after a round that
  ended `…, ch 2, join` — no warning). J is used once: after `same st` took it, a round that wants
  it again with `next st` finds none left (`E_NO_TARGET`, "Rnd 1 has none left"), exactly like any
  stitch worked twice by `next`; a second stitch in J is written `same st` right after it.
* **`join with sl st in first ch`** closing a round that opened with a chain joins to that chain: to
  its top when it counts as a stitch (as a bare `join`), else to the round's first chain (2026-12-22,
  decision 104; before, to the first chain of the round's last chain run). In mid-round `first ch` is
  the first of the chain just made, closing a ring.
* **Joins into something that is not a stitch target** leave the list as in notation 1: a join
  into a chain space (`join with sl st in first ch-3 sp`), into a chain that is not a stitch
  target (a beginning chain that does not count), the slip-stitch-and-loop rounds that
  close at the base of their first loop (3.4, 3.5), and rounds closed with another stitch into the
  first one (`…, ch 2, hdc in first st` — not a join, so the next round is not after a join). A
  round worked onto a round that was not joined (a spiral, a row, a turned row) is unchanged.
* **Turned rounds** (3.5). A turned joined round walks the round below backwards from the stitch
  before the join; J is already last (rule 1 changes nothing). `same st` first — with or without
  `as join` — is J: the round starts in the join stitch, then goes on backwards from the last
  stitch (`turn, dc in same st as join, dc in next st, …`, Dillmont's hexagon). In notation 1 only
  `same st as join` did that, and a bare `same st` there was the stitch before the join (the
  converter writes it `next st`). The base of a counting chain in a turned round is J (notation 1:
  the stitch before the join). `ch 1, turn, …` (a turn after the starting chain) reverses the list
  and keeps J last.
* **Reverse sc rounds** (3.14) are worked backwards like a turned round: J last, `rsc in same st`
  first is J.
* **Spirals and rows** are unchanged (the round below is not joined). The first border round (the
  perimeter, 3.9) is unchanged.
* **Borders and corner lists.** Rounds after the first border round are rotated like any joined
  round; the corners stay where they are. In notation 2 a corner at the cursor is the corner the
  side runs to: `… across to corner` worked right before a corner works no stitches (in notation 1
  a corner the cursor stands on belongs to the side, 3.9). So a later border round reads `ch 1, sc
  in same st, *sc in each st across to corner, 3 sc in corner* x4, sc in each st across, join`.
* **Places in an earlier round** (`… of Rnd N`, 3.13) use that round's own list, not rotated.
* **Projects** (3.12): the version is the file's; every piece definition and the border follow it.

**Converting** (`toNotation2` in `app/src/core/notation/convert.ts`, the editor's "Update to
notation 2"): a pure function that adds `notation: 2` after the header lines and rewords only the
rounds whose first use of J differs, so the graph is identical (it compiles both texts and refuses —
leaving the text as it was — when the stitches or diagnostics would differ):

* the first use takes J with `next`: `sc in next st` → `sc in same st`; `sl st in next 3 sts` →
  `sl st in same st, sl st in next 2 sts`; `2 sc in each st around` → `2 sc in same st, 2 sc in
  each st around`; `5 sc` → `sc in same st, 4 sc`; `sc2tog` → `sc2tog (in same st, 1 leg in next
  st)`; `between next 2 sts` → `between same st and next st`; a repeat whose first item takes J
  has its first repetition written out (`*sc in next st, ch 5, sk 3 sts* x15` → `sc in same st, ch
  5, sk 3 sts, *sc in next st, ch 5, sk 3 sts* x14`; a bracket without a place loses its brackets
  on the written-out copy, and a remaining `x1` is written out: `(sl st in next st, sl st in next
  ch-1 sp) x2` → `sl st in same st, sl st in next ch-1 sp, sl st in next st, sl st in next ch-1 sp`);
* the first use skips J: `sk next st` is dropped (`sk next 2 sts` → `sk next st`); J then waits at
  the end, and where the round would leave it unworked as notation 1 did not, `sk next st` goes
  before the closing join (merged with a skip already there: `sk next 2 sts, join`);
* a turned round's bare `same st` first → `next st`;
* everything else is left as written. A file already in notation 2 is returned unchanged.

It refuses (and says which round) where notation 2 has no wording for the notation-1 stitches: a
counting chain opening a turned round (in notation 1 it stands on the stitch before the join), a
first `same st` after a round joined into a stitch other than its first, and a repeat whose
repetitions meet the join stitch differently. None occurs in the corpus, fixtures or generators.

### 3.4 Chain spaces, rings and turning chains

Spaces are first-class graph entities (`graph.spaces`).

* **Chain space.** Every maximal run of consecutive `ch` nodes inside a round forms a space
  (`kind: "chsp"`) whose `chains` are those nodes — *except* turning chains (below) and chains
  closed into a ring. A run of length 1 is a `ch-1 sp`.
* **Turning chain.** A chain run at the very start of a round, before any stitch other than slip
  stitches has been made in that round, is a turning chain: its nodes get `role: "tch"` and it
  does not form a space.
  * `ch 3 (counts as dc)`: the last chain gets `countsAs: "dc"`. It then counts as a stitch (in
    counts, as a target for the next round and as `first st`). It stands on a **base**: the target
    most recently used in this round, or — if none has been used — the first stitch target, which
    is thereby consumed (in notation 2, after a join, the join stitch, 3.3.1). If the round has no targets yet used and a ring was created in this
    round (`mr, ch 3 (counts as dc), 11 dc in ring`), the base is the ring; if the round has no
    targets at all (the round before made none: `Foundation: ch 8, join to form ring.` then
    `Rnd 1: ch 3 (counts as dc), 15 dc in ring, join.`), the base is the most recent ring. The
    base is stored as the `into` of the top chain.
  * **On a foundation chain.** When the round before is a plain foundation chain not yet worked
    into (`Foundation: ch 39.` then `Row 1: ch 3 (counts as dc), dc in each ch across. (39)`, the
    vintage "Ch39, turn. Ch3, for first tr; tr in each of the following sts"), a counting chain
    that opens the round stands on the **last chain made** — the 1st chain from the hook — which
    is thereby used up; the round goes on along the rest of the foundation (`next ch` is the 2nd
    chain from the hook). Before batch 5 this was `E_NO_TARGET`. (NOTATION_FEEDBACK M3.)
    The foundation chain also stays the row below when the row starts chains of its own: in a row
    worked on a bare foundation chain (the row below made no stitches and no spaces), `next ch`,
    `sk next 2 ch`, `each ch across` go on along the foundation chain even after the row's own
    chains (`Foundation: ch 30.` then `Row 1: *ch 5, sk next 2 ch, sl st in next ch* x10.`, the
    vintage "Make a chain the required length. 1st row: ch 5, 1 sl st in 3d st"). Chains are taken
    from the hook end, the last chain made first, as above. Before 2026-12-08 this was `E_NO_CHAIN`.
    Example: `spec/fixtures/extra/n10/foundation_loops.cro`.
  * `ch N (counts as S, ch m)`, e.g. `ch 5 (counts as dc, ch 2)`: the first N − m chains are the
    turning chain as above (the top one `countsAs` S), and the last m chains form an ordinary chain
    space. N − m is usually the `tch` height of the stitch in `stitches.json` (sc 1, hdc 2, dc 3,
    tr 4, dtr 5, trtr 6, qtr 7), but it need not be: `ch 7 (counts as tr, ch 2)` makes a counting
    chain of 5 (the vintage "5 chains stand for the d t") and a ch-2 sp. (Open question 12-A,
    2026-12-09: this bullet used to say "the first h chains, h the `tch` height", which differed from
    the compiler and 4a whenever N − m is not that height.)
  * Without a counts-as note, the turning chain does not count and consumes nothing.
  * A round that opens by skipping a stitch of an earlier round (`sk next st of Rnd 2, ch 3 (counts
    as dc), *ch 4, dc in next st of Rnd 2* x10, …`, 3.13) stands its counting chain on that skipped
    stitch: the chain rises over the stitch it replaces ("ch 3, 1 tr over each tr"). Written the
    other way round (`ch 3 (counts as dc), sk next st of Rnd 2, …`) the base is the first stitch
    target of the round just finished, as above; either way that one stitch is not reported by
    `W_UNWORKED` in a round that otherwise works only into earlier rounds.
  * `ch 5 (loop)` — also `ch 5 (a ch-5 sp)`, `ch 5 (ch-5 loop)`, `(lp)`, `(arch)` — says these
    chains are a chain loop of the round, not a turning chain, even when they open the round
    (vintage "ch 5, sk 1, sc in next" rounds): they form a chain space like chains anywhere else
    in the round. A ch-N in the note that differs from the chains made is `E_SYNTAX`. Without the
    note nothing changes (an opening chain run is a turning chain).
  * **A round of slip stitches and chains.** A round whose items make no stitch other than slip
    stitches (joins and skips aside; no counting chain, picot or ring) and that has **two or more
    chain runs** (a run inside a repeat counts as two) is a round of chain loops: every chain run
    in it is a chain space, as if each were written `ch 5 (loop)`, and a plain `join` closes it at
    the base of its first loop (3.5). `Rnd 2: *sl st in next st, ch 5, sk next 2 sts* x4, join.
    (4 ch-5 sps)` makes four loops. A slip-stitch round with a single chain run (`ch 1, sl st in
    each st around`) is unchanged: its opening chain is a turning chain.
  * **A counting chain on a round of slip stitches and chain loops.** When the round just finished
    left no stitch target (a round of chain loops slip-stitched down, above), a counting turning
    chain that opens the next round stands on the node the yarn stands on — the join slip stitch of
    that round, else the round's own last leading slip stitch — instead of being `E_NO_TARGET`:
    `Rnd 2: *sl st in next st, ch 6, sk next 2 sts* x4, join. (4 ch-6 sps)` then
    `Rnd 3: ch 4 (counts as dc, ch 1), dc in 3rd ch of next ch-6 sp, …`. Nothing is consumed.
  * **A counting chain on a round that opened with a chain loop and was not joined** (notation 2
    only, 3.3.1). When the round just finished opened with a chain loop (`ch 7 (loop)`, 3.5) and
    ended without a join on a stitch (Rundall Fig. 19: "2nd row: ch. 7, 1 s. c. in 5th st., ch. 7,
    … 1 s. c. in 20th st. 3rd row: Ch. 3, 5 d. c., …"), the hook is on that round's **last
    stitch**, right beside the base of its first loop. The next round's list is then read as after
    a join (3.3.1) with that last stitch as J: it is moved to the end of the list, so `next ch-7 sp`
    first is the opening loop, and a counting turning chain (`ch 3 (counts as dc)`, a hook use)
    stands on it. The opening loop's base (the join stitch of the round before) is passed over
    silently (it is not reported by `W_UNWORKED`). Not for rows, turned rounds, borders or
    corner lists. In notation 1 nothing changes (the counting chain stands on the first stitch
    target, the sc after the first loop). (NOTATION_FEEDBACK N7; `vintage-rundall-fan-medallion-4`.)
  * **Beginning cluster: `ch 4 (counts as leg), tr5tog`** (also `(counts as 1 leg)`, `(counts as
    first leg)`, `(counts as one leg)`). The turning chain is the first leg of the cluster that
    follows it at once (vintage "Ch. 4, 5 t. c., leave last loop of each st. on needle, draw thread
    through all loops"; modern "beg cl"). It stands on a base as a counting chain does (the target
    most recently used, else the first stitch target, which is thereby consumed; in notation 2 the
    join stitch), its chains get `role: "tch"` and no `countsAs`, and the cluster's `into` begins
    with that base: `ch 4 (counts as leg), tr5tog` makes one `tr` node with 6 anchors (base + the
    5 legs' targets), counted as 1 stitch, exactly like the decrease `tr6tog` it stands for. When
    every leg, the chain's base included, is in one place (`sl st in next ch-3 sp, ch 4 (counts as
    leg), tr5tog in same sp`), the node is tagged `cluster` (3.1, 3.6), so a count such as `(12 cl)`
    counts it with the round's other clusters (`6-tr cl`); with its legs in different places it is a
    decrease, as before (open question 9-C, 2026-12-09; before, a beginning cluster written with
    `XNtog` was never tagged, and `(12 cl)` counted 11). A count may name it either way: as a `cl`
    (`(12 cl)`), or as the stitch it was written as, the way it was counted before (`(1 tr, 11 cl)`,
    `(1 dec, 11 cl)`), so no count that passed before fails. The next item must be a stitch with legs (`XNtog`, a cluster, a popcorn/bobble/puff, `(…) tog`); a
    plain stitch, a chain or the end of the round right after it is `E_SYNTAX` (the chain "is the
    first leg of the decrease or cluster made right after it"). (NOTATION_FEEDBACK item 7 and N8.)
  * `ch 3 (counts as dc, sp)` — also `(counts as dc, ch-3 sp)`, `(counts as dc and sp)`,
    `(counts as dc + ch-3 sp)` — is a counting turning chain that is **also** a chain space: the
    corner-to-corner tile (3.14). A chain worked back from the hook can carry the same note
    for its skipped chains: `dc in 4th ch from hook (skipped ch count as dc, sp)` (3.14).
  * **The skipped chains of a filet first mesh.** `dc in 9th ch from hook (skipped ch count as dc,
    ch 2)` (also `, ch-2`): of the chains skipped at the hook end, counted from the hook, the
    first m (`ch m`) are an ordinary chain space (the first mesh's two chains), the next h (the
    `tch` height of the stitch, from `stitches.json`) are the counting turning chain
    (`role: "tch"`, the top one `countsAs` and `into` the foundation chain it stands on), and any
    left over are plain foundation chains (the chains under the mesh; the last of them is the
    turning chain's base, else the chain worked into). In the order made: base chains, turning
    chain, space. `ord − 1 < m + h` is `E_SYNTAX`; `ch m` together with `sp` is `E_SYNTAX`.
    (NOTATION_FEEDBACK M3; `vintage-kirchmaier-filet-insertion`.)
  * **Skipped chains that form a space and count nothing.** `dc in 5th ch from hook (skipped ch
    form a ch-4 sp)` (also `(skipped ch form a sp)`, `(skipped ch as sp)`, `… loop`): the chains
    skipped at the hook end are one chain space of the round, with no turning-chain role and no
    count (a vintage edging's hook-end loop that the next row works into). A ch-N that differs from
    the chains skipped is `E_SYNTAX`. (NOTATION_FEEDBACK M4; `vintage-kerzman-scallop-edging`.)
  * A chain item written separately right after a counting turning chain is an ordinary chain:
    `ch 3 (counts as dc), ch 1, …` compiles to the same graph as `ch 4 (counts as dc, ch 1), …`
    (the ch 1 forms a chain space; the turning chain is only the first h chains).
* **Rings.** `mr` creates a ring space with no chains (`kind: "ring"`). `ch N, join to form ring`
  adds a slip stitch into the first of those chains and creates a ring space whose `chains` are the
  N chains. Stitches worked `in ring` have a space anchor.
  * **A ring closed back on its own chain: `sl st in Nth ch from hook to form ring`** (also `join in
    Nth ch from hook to form ring`) right after a chain item: the last N chains made (counted from
    the hook) are the ring, closed by a slip stitch into the Nth; the chains made before them (a
    stem) stay a chain run of the round and are classified as any other (a chain space between
    stitches, a turning chain at the very start, or plain). N larger than the chain just made is
    `E_NO_CHAIN`. `ch 12, sl st in 8th ch from hook to form ring` = 4 stem chains and a ring of 8.
    Vintage: "ch. 10, sl. st. back in 7th st." (Rundall Fig. 28), "10 chain, 1 slip stitch in the
    5th of these 10 stitches so as to form a loop" (Beeton No. 252: `ch 10, sl st in 6th ch from hook
    to form ring`).
  * **Rings made on the round's course (N1).** A ring closed after anything else of its round has
    been made (`*sc in next 2 sts, ch 8, join to form ring, 12 sc in ring just made, ch 4* x6`), or
    closed from the hook as above (also at the very start of a row or round that is worked onto a
    round below: `Row 2: ch 8, sl st in 8th ch from hook to form ring, 10 sc in ring just made, …`,
    2026-12-08), is a ring of the round like the starting ring, with one more
    field: `mid: true` (schema `space.mid`). It lies along the round, at the
    place it is made, not at the centre; analyses and charts that read a ring space as the centre
    of a piece skip `mid` rings. A starting ring (closed before anything else of its round, the
    `Foundation:` ring, `mr`) has no `mid`. `in ring` is the most recent ring, as before; `in ring
    just made` says the same thing explicitly. `last ring`, `2nd last ring` are the rings closed in
    this round counted back (`E_NO_RING` when there are too few), `first ring` the first one of
    this round (3.13).
  * **Rings as targets of a later round: `next ring`, `sk next ring`, `each ring`.** In a round
    that names the unit `ring` (`sc in next ring of Rnd 2`, `sk next ring`, `sl st in 2nd picot
    of next ring of Rnd 2`), the ring spaces of the rounds it works into are entries of their
    target lists, in working order at the place of their first chain, like picots (3.13): `next
    ring` passes over everything else and `next st` / `next sp` pass over rings; `each st around`
    does not include them. Rings left after the cursor at the end of such a round are counted by
    `W_UNWORKED`. In other rounds the lists are as before. `first ring of Rnd 2` is that round's
    first ring and moves no cursor.
  * **Stitches covering a ring made mid-round (batch 7).** The stitches worked into a ring made on
    their own round's course (`10 sc in ring just made`: every leg in a `mid` ring of the same
    round) lie round the ring, off the line of the round or row. They count as stitches of their
    round (`(33)` for 13 sc and two rings of 10). **In rows** they are **not targets of a later
    row**: `next st`, `each st across`, `sk next st` pass over them, as a crocheter reads "sc in
    each st across" after a row of rings (13 stitches, not 33). **In rounds they stay targets**
    (as before batch 7): a later round's `next N sts` walks them, as the mandala designer's
    tatting-ring layer writes it (`sl st in next 8 sts` travels over the stitches covering the
    first ring before `sl st in next ch-3 sp`), and saved designs keep their graphs. The rule is
    read from the kind of the round worked into (`coversPassed`, graph/targets.ts): a `Row` is
    passed over, a `Rnd` is not. In both, the covering stitches can be worked into by name:
    `sl st in 5th st of next ring` (a ring of the round worked into; `of next ring of Row 2` for an
    earlier one), `3rd st of last ring` (a ring made earlier in this round), `last st of next ring`
    — the ordinal counts the stitches worked into that ring, in working order (`E_NO_TARGET` "it
    is covered by 10 stitches" when there are fewer; `E_NO_SPACE` for a chain space: this form is
    for rings). Stitches worked into a ring of an earlier round (Beeton No. 252: rings made in one
    row, covered by the next) are that round's own line and stay targets, as before; so do the
    stitches of a starting ring. Every corpus file and fixture compiled to the same graph after
    this rule (checked over all 1108 texts); the old reading (cover stitches as targets) gave the
    edging designer 43 stitches where its rows mean 13. The first form of the rule (2026-12-07)
    passed covers over in rounds too, which broke the tatting-ring layer's travel text (`next 8
    sts` overshot into the next ring and the round ran out of ch-3 spaces, `E_NO_SPACE`); it was
    narrowed to rows the same week, and every text the main-branch designers emit compiles to the
    graph it had there (fixture `spec/fixtures/extra/n9/tatring_round_travel.cro`).
* **Individual chains** can be addressed with the `ch` unit (`sc in next ch`, `sc in each ch
  across`, `sc in 2nd ch from hook`); the anchor is then the chain node, not the space.
  `next ch` walks the chains of a space one by one; once the round takes or skips a target after that
  space, the chains left in it are passed, and `next ch` enters the next space (2026-12-22, decision
  104; before, it went back to them).

### 3.5 Joins and round structure

* `join` = `sl st in first st`. A round that ends with a join is a *joined* round
  (`rounds[i].joined = true`); otherwise it is a spiral round or a row.
* **A round that opens with a chain loop** (`ch 5 (loop)` before any stitch of the round, slip
  stitches aside, 3.4) begins at the loop's **base**: the node the yarn stands on when the loop is
  started — the join slip stitch of the round below, else the round's own last leading slip stitch
  (`sl st in next ch-5 sp, ch 5 (loop), …`), else (a spiral) the last stitch of the round below. A
  plain `join` closes such a round where it began: `sl st` into that base node (not into the
  round's first stitch, which lies after the loop), so the end of the last loop (or the last
  stitch) and the start of the first loop share the base, as worked. `join with sl st in …` keeps
  its own target. The first loop is an ordinary chain space of the round like its siblings, and
  the join is left out of symmetry analysis like any other join (a slip stitch into a slip stitch
  is a join artefact), so a round of n equal loops is n-fold. In notation 2 (3.3.1), when the loop
  rises from the join slip stitch of the round below, the join stitch J (last in the list) is where
  the loop stands: a round that leaves only J after its cursor is not reported by `W_UNWORKED`
  (Rundall Fig. 19, Round 2, which opens "ch. 7" and ends on its 4th sc without a join; N7).
* **Closing on the stitch of the first slip stitch: `sl st in same st as first sl st`** (2026-12-08).
  A round that opens with travelling slip stitches into the round below and ends back where it
  began, when the round below is an unjoined spiral (so a plain `join`, which goes to the round's
  first stitch, does not land there): the place is the stitch (or space) of an earlier round that
  this round's first slip stitch was worked into. It is used again, not taken from the list.
  Robinson's rose medallion: "sl to the fourth of 7 d, *11 t in the 6-ch loop, sl in the 4th of
  next 7 d*" is `sk next 3 sts, sl st in next st, *11 dc in next ch-6 sp, sk next 3 sts, sl st in
  next st* x7, 11 dc in next ch-6 sp, sl st in same st as first sl st`. With travelling slip
  stitches into several stitches (`sl st in next 4 sts`) the place is the stitch of the first of
  them, so write "sl to the 4th" as one slip stitch after a skip when the close goes there.
  `E_NO_TARGET` when no slip stitch of the round went into the round below before it; `same sp as
  first sl st` is `E_SYNTAX`. Also `same st as first ss`. Example:
  `spec/fixtures/extra/n10/first_slst_close.cro`.
* The join slip stitch is not a stitch target and is not counted.
* **A turned joined round** (`turn` first in a `Rnd` after a joined round) walks the round below
  backwards from its **last** stitch, the stitch before the join. Written `turn, dc in same st as
  join, …` (also `same st as sl st`), the round instead starts in the stitch the join went into
  (the round's first stitch, now on the right of the hook, as worked in hand) and then goes on
  from the last stitch backwards: the target list is rotated so that stitch comes first. Only
  `same st as join` as the round's first place does this, and only when the round below ended
  with a join into one of its stitches (not on rows, borders, corner lists or rounds of reverse
  sc); `same st` alone, or anywhere else, is the place just used, as before, so no earlier
  pattern changes. In notation 2 a bare `same st` first does the same, and a counting chain that
  opens a turned round stands on the join stitch (3.3.1). (NOTATION_FEEDBACK M5; `vintage-dillmont-hexagon-6`: "turn the work = 2
  plain, 3 plain on the second of the first 3 plain" is `turn, dc in same st as join, dc in next
  st, 3 dc in next st, …`.)
* `fasten off` ends the pattern. It may stand inside the last round, after its count annotation,
  or on a line of its own (section 2). After it, only comments and header lines may follow; a
  further round is `E_AFTER_FASTEN_OFF` (reported once, with no cascade of count errors).

### 3.6 Groups

`(…) in <place>` / `[…] in <place>`: every stitch inside the group that has no target of its own is
worked into that one place. Chains inside the group are ordinary chains (and form spaces).
A loop named on the group's place goes to every stitch worked into that place:
`(sc, ch 2, dc) in flo of next st` is `sc in flo of next st, ch 2, dc in flo of same st` (each
stitch node gets `loop: "flo"`; the chains and picots get none). A stitch's own loop or its own
target wins (`(sc, dc blo) in flo of next st`). Compilers before 2026-12-08 dropped the group's
loop; the text always meant this, so only the graph changed.
A group followed by `xN` repeats. Groups may nest inside `*…*`; `*…*` does not nest in itself.
A group with no place, not inside another group's place and not repeated, whose items are all
counted stitches with no place of their own (`sc in next 6 sts, (6 dc), join`), changes nothing: its
stitches go 1 in each of the next stitches, as without the brackets. It is warned
`W_GROUP_NO_PLACE` ("a count goes at the end of the round, and a group needs its place, as in
`(6 dc) in next st`"), once per group as written (open question 4-B, 2026-12-09). The last bracket
of a round is a count annotation, not a group (section 2), so this only meets groups in mid-round.

**Leg lists** (NOTATION_FEEDBACK M6). A decrease or cluster whose legs go into different places
takes a parenthesised list of its legs' places right after its name, in working order:

```
dc3tog (2 legs in next st, 1 leg in next st)
tr2tog (in next st, sk next 2 sts, in next st)
cl (2 legs in next st, in next st)
sc2tog (in last sc, in next sc of Rnd 3)
```

* A leg is `[N legs] <target>` (1 leg when no number is given); `N legs in next st` puts N legs in
  one place, `N legs in next N sts` one in each. A skip between legs (`sk next 2 sts`) passes
  targets on the cursor like any skip. Any target form is allowed per leg, `of Rnd N` included
  (3.13). The list starts and ends with a leg.
* **Legs between stitches** (2026-12-08): a leg's place may be a gap, `between next 2 sts`,
  `between 3rd and 4th sts`, `between same st and next st` (3.13): the "group treble" of the
  1910s magazines, "1 d t between each d t of preceding row, making 7 d t in all ... draw a loop
  through the 7 d t", is `dtr7tog (between same st and next st, between next 2 sts, … 7 legs)`.
  The leg's anchor is the gap anchor `{ node, between }` as for a single stitch. Example:
  `spec/fixtures/extra/n10/group_treble.cro`.
* A leg may name a loop (`dc2tog (in flo of next st, in flo of next st)`): the node gets that
  `loop`. The graph keeps one loop per stitch, so legs naming different loops, or a leg loop
  other than the stitch's own, are `E_SYNTAX` (2026-12-08; leg loops were dropped before).
* The legs must add up to the stitch's N (`dc3tog` 3, `cl` its cluster size), else `E_SYNTAX`.
* The result is one node with one anchor per leg, in the order written (as `dcNtog in next N sts`
  makes now). A cluster (`cl`, `3-dc cl`, `bobble`) written with a leg list is the same decrease
  node: `tag: "cluster"` means all legs in one place (the validator's `G_CLUSTER`), so it is kept
  only when every leg names the same place; a count annotation counts such a node as a stitch,
  not as a `cl`. A decrease (`XNtog`, with or without a leg list) begun by a chain that counts as a
  leg (3.4) is tagged `cluster` on the same condition: every leg, the chain's base included, in one
  place (open question 9-C). A decrease with legs two or more targets apart is a valid graph (the validator
  does not require adjacent legs).
* Not covered: Kerzman's crossed treble (two legs, chains and a dc into the crossing) and
  Dillmont's double stitch (loops taken "right and left of a stitch") — they need a stitch type of
  their own (M6, M8).

### 3.7 Repeats

`*A* xN` performs A exactly N times in total. `*A; rep from * N more times` (also `N times more`)
performs A N+1 times. `rep from * N times` performs A N times **in total**. Vintage patterns often
mean "5 more" by "repeat from * 5 times"; the notation does not guess — the transcriber resolves the
ambiguity against the stitch count and writes `N more times` where that is meant.

### 3.8 Count annotations

`(N)` or `(N sts)` asserts the number of stitch-counting nodes in the round (same definition as
stitch targets in 3.3). Other units:

* a stitch name (`16 dc`): stitch-counting nodes of that type, including a turning chain that counts as
  it, but not clusters (nodes tagged `cluster` are counted by `cl` only, so a beginning cluster that
  is tagged, 3.4, is a `cl`, not a `tr`);
* `ch-sps` / `sps` / `loops`: chain spaces created in the round; `ch-N sps`: only those of length N;
* `cl`, `puff`, `pc`, `picot`: nodes with that tag/type; `shells`, `v-sts`: groups of that kind.
* a decrease (`3 sc2tog`): nodes of that type with that many anchors (not clusters); a post
  stitch (`6 fpdc`, `6 bpdc`): nodes of that type with that `loop`. When a count names one of
  these, a plain `6 sc` / `6 dc` beside it leaves those nodes out (`(6 sc, 3 sc2tog)`,
  `(6 dc, 6 fpdc)`); on its own a stitch name still counts every node of the type.
* a stitch name beside a group kind of the same count (`(4 dc, 2 v-sts)`, `(120 dc, 24 shells)`):
  patterns count both ways — the dc that stand alone, or every dc, the members of the groups
  included — so either number passes; a mismatch gives both ("the round makes 8 dc (4 outside the
  v-sts)") (open question 8, 2026-12-09; before, only every dc passed).
* a roll stitch is never counted as `hdc` (its unit is `roll sts`, 3.15). (Count rules above
  2026-12-08, audit 2.)
* **The parts add up.** When every part of a count names a stitch type (`sc`, `dc`, `sc2tog`, `fpdc`,
  `cl`, `puff`, `pc`, `roll sts`; parts that count spaces, picots or knots may stand beside them, but
  no bare number, no `sts`, no `ch` / `sl st` and no group kind), those parts together are the
  round's stitches: their sum should equal the round's stitch count, else warning
  `W_COUNT_INCOMPLETE` ("the count names 6 stitches but the round makes 12 — every stitch of the
  round should be in the count: name the other stitches too, or give the total, `(12)`").
  `Rnd 1: mr, 6 sc in ring, 6 dc in ring, join. (6 sc)` is warned; `(6 sc, 6 dc)` and `(12)` pass.
  This is reported only when each part matches on its own (a part that does not match is already an
  error) and the count has no bare total (open question 6-B, 2026-12-09; a warning, not an error,
  since such counts compiled before, decision 65).
* **A count that names stitches the round never makes** (`(2 sc, 2 dc)` after a round of sc): the
  `E_COUNT_MISMATCH` message adds that a bracket at the end of a round is a count, and how to write a
  group instead, `(2 sc, 2 dc) in next st` (section 2; open question 3-A).

A mismatch is error `E_COUNT_MISMATCH` with the expected and actual numbers. A unit the compiler
cannot check yields info `I_COUNT_UNVERIFIED`.

### 3.9 Borders: rounds worked around rows (extension to v0.1)

A border is worked in rounds around a piece made in rows: across the top, down a side into the
**row ends**, along the bottom into the unused loops of the **foundation chain**, up the other
side, with extra stitches at the four **corners**.

A border's last round may be reverse sc (crab stitch, 3.14): `Rnd 3: ch 1, do not turn, *rsc in
each st across to corner, 3 rsc in corner* x4, rsc in each st across, join.` — `in corner` and the
corner lists work as in any border round, on the round below walked backwards.

**The perimeter.** A `Rnd` that follows a `Row` does not see the last row's target list: it sees
the perimeter of the piece, in working order from where the yarn is at the end of the last row
(the round is `turned`, as a next row would be; an explicit `turn` before its first stitch is
`I_REDUNDANT_TURN`):

1. **top** — the last row's targets (stitches and chain spaces), turned;
2. **first side** — one row end per row, from the last row down to the first row of the row block;
3. **bottom** — the foundation chain's unused loops, one per chain under the first row (from the
   first to the last chain the first row worked into, skipped chains included, hook-end turning
   chains excluded), from the first side's end towards the other;
4. **second side** — one row end per row, from the first row up to the last.

The first and last stitch of the top and of the bottom are the four **corners**.

**Units and places.**

* `row end` (`row ends`, `row-end`, `end of row`, `ends of rows`) addresses the next row-end target:
  `sc in next row end`, `2 sc in each row end across`, `sc in next 5 row ends`, `sk next row end`.
* `ch` and `st` both address the foundation-chain targets along the bottom
  (`sc in each ch across to corner`).
* `corner` addresses the next corner: `3 sc in corner` (= `in next corner`), `(sc, ch 2, sc) in corner`.
* `across` in a round with corners runs **to the end of the current side**, i.e. up to (not
  including) the next corner; `across to corner`, `to corner` and `to next corner` say the same
  explicitly. A corner the cursor already stands on belongs to the side (it is worked as an
  ordinary stitch) — in notation 1; in notation 2 it ends the side at once, so `… across to
  corner` right before a corner works no stitches (3.3.1). `*…* across to corner` repeats until
  the side is used up.
* `around` and `to end` still mean the rest of the whole list.

**Later border rounds** are ordinary rounds on the round before, but keep their corners: each
corner group of the previous round — the stitches worked into one corner — marks a corner again:
the chain space inside the group if it has one (`(sc, ch 2, sc)` → the ch-2 sp), else its middle
stitch (`3 sc` → the 2nd; for an even group the later of the two middle ones). So
`*sc in each st across to corner, 3 sc in corner* x4, sc in each st across` works round after round.

**Rules and diagnostics** (crocheter's language, with positions):

* A corner is never passed over: a unit that would have to cross a corner to find its target is
  `E_NO_TARGET` ("needs a row end to work into but the top edge has none left before the corner —
  work the corner first").
* Passing over a row end or a foundation chain with another unit is `E_NO_TARGET` ("the next target
  on the first side (row ends) is a row end — write "sc in next row end"").
* Going to a stitch corner leaves the stitches before it unworked: `W_UNWORKED` ("2 stitches of
  Row 20 are passed over without being worked (on the top edge)"). A corner that is a chain space
  is reached like any space, passing over stitches silently.
* `corner` when none is left: `E_NO_TARGET` ("needs a corner but no corner is left in Rnd 2 — all 4
  corners have been worked (or passed) already"); `to corner` in a round without corners:
  `E_NO_TARGET`.
* `W_UNWORKED` at the end of a border round counts stitches, row ends and foundation chains, by side.
* `E_REPEAT_UNEVEN`, `E_COUNT_MISMATCH` as usual (per round; the border's per-side counts follow
  from the instructions).

**Graph.** Anchors stay `{node}` | `{space}`; a node anchor may carry an optional `part`
(`pattern.schema.json`): `{node: e, part: "side"}` is the row end of the row whose edge stitch is
`e` (the first or last stitch-counting node of that row, a counting turning chain included);
`{node: c, part: "base"}` is the unused bottom loops of chain `c`. The validator allows such
anchors any number of rounds back (`G_ANCHOR_ROUND` is not raised) and checks that a `side` anchor
is a stitch and a `base` anchor a chain (`G_ANCHOR_PART`). Corners are not stored: they are derived
from the structure (the same rule as above), so tools can recompute them (`borderLists` in
`app/src/core/graph/targets.ts`; `describeNode` says "sc in corner (2 of 3)", "sc in row end of
Row 12", "sc in unused loop of foundation ch").

**Working round both sides of a chain.** `working along the other side of the chain` (also
`working along opposite side of foundation ch`, `working in unused loops of foundation ch`) turns
the chain cursor round the end of the chain worked from the hook in this round: it then runs back
along the unused loops of the chains already worked, not into the last one again. When the round
works more than one chain from the hook, it is the chain worked most recently (2026-12-08: the
chains of all of them were pooled, so the cursor ran on into an earlier chain). Example (an
oval / rectangle in the round):
`Foundation: ch 11.` `Rnd 1: sc in 2nd ch from hook, sc in next 8 chs, 5 sc in next ch, working
along the other side of the chain, sc in next 8 chs, 4 sc in next ch, join. (26)`. Those stitches
anchor `{node: c, part: "base"}`. In a border round (which already includes the bottom) the phrase
is accepted and changes nothing.

Not covered by the extension: starting a border by going down a side first ("do not turn"),
"sc evenly along the side" without a count, `to last st`, and corners inside pieces worked in the
round from the centre (a granny square's corners are addressed as `next ch-2 sp`).

### 3.10 Colour changes

A pattern in several colours lists them in the `colors:` header and says where the yarn changes.

**Palette.** `colors: A Oatmeal #e9dfcc; B Sage #a3b18a; C Clay #c97b5a` (the blanket studio's and
motif designer's form; also `A=Oatmeal #E8DCC8, B=Sage #9CAF88` or `MC: cream; CC1: rose`): entries
separated by `;` (or `,` when there is no `;`), each a **key** — an upper-case letter followed by
up to three letters or digits (`A`, `B`, `MC`, `CC1`) — a name and an optional hex colour (`#rgb`
is widened to `#rrggbb`, hex is stored lower case). A repeated key keeps its first entry. The
header is kept as written in `meta.colors` and, when every entry has this form, read into
`meta.palette` (`[{key, name, hex?}]`); free text (`colors: white and pink`) stays text and has no
palette. In this header line a `#` followed by a hex colour is part of the value, not a comment.
`RS` and `WS` are not colour keys: after a round label, `Rnd 3 (RS):` / `Row 4 (WS):` always mark the
right side or the wrong side of the work (nothing in the graph), never a colour, so a `colors:` line
(the file's or a piece's) that lists a key `RS` or `WS` is warned `W_UNKNOWN_HEADER` ("give it another
key"); the entry is kept (open question 13-A, 2026-12-09).

**Changes.** The working colour changes from the **next node made** on:

| written | meaning |
|---|---|
| `change to B` | the next stitch (or chain) and everything after it is in B |
| `with B`, `join B`, `colour B`, `color B` | the same (`join B` needs the key written as a key: `join`, `join with sl st`, `join to form ring` keep their meaning) |
| `Rnd 3 (B):`, `Rnd 3 in B:` | the round starts in B (before its first node); on a range label (`Rnds 3-6 (B):`) each round of the range starts in B |
| `Foundation (A):` | the foundation chain is in A |

Keys match the palette case-insensitively and are stored as the palette spells them. A key the
header does not list — or any key when there is no `colors:` header — is `E_UNKNOWN_COLOR` at the
key ("unknown colour "Q" — the colors: header lists A (Oatmeal), B (Sage), C (Clay)."). Changes
work inside repeats and groups (`*change to B, sc in next st, change to C, sc in next st* x4`).
Nodes before the first change are in the **default yarn** (no key). A change to the colour
already being worked records nothing.

**Graph.** A node may carry `color` (a palette key): the working colour **from this node on**, in
working order. It is stored only on the node where the colour changes, so a graph without colour
changes is byte-identical to before. `colorOf(graph, id)` resolves a node's colour,
`colorRuns(graph)` lists the maximal runs `{color?, first, last}`, `roundColors(graph)` the colour
each round starts in (`app/src/core/graph/queries.ts`). The validator checks every `color` against
`meta.palette` (`G_COLOR`).

**Printing.** The printer writes the forms as read (`change to B`, `with B`, `Rnd 3 (B):`, `Rnd 3
in B:`); US/UK conversion leaves them alone.

**Legacy comments.** Before 3.10 the generators wrote colours as comments (`# Rnd 3: colour B
(Sage)`, `# Rows 13-18: colour A (Oatmeal)`). Such comments are still comments (the graph has no
colours). `migrateColorComments(text)` (`app/src/core/notation/migrate.ts`) upgrades them: each
becomes a label colour on the round where it starts (`Rnd 3 (B):`), splitting a range label when
the colour starts inside it; a comment it cannot place is kept and listed.

### 3.11 Declared shape

`shape: square` says what outline the piece is worked to; the corner check, the chart and the 3D
view then look for exactly that many corners instead of guessing (spec/flatness.md "Declared
shape").

* `shape:` — `circle`, `triangle`, `square`, `pentagon`, `hexagon`, `heptagon`, `octagon`,
  `rectangle`, or `polygon N` (also `N-gon`, 3 ≤ N ≤ 12). Anything else is `E_SYNTAX`.
* `shape-from: Rnd N` — the first round of the polygon (circle-to-square: the squaring round).
  Without it the start is found from the stitches. It needs a `shape:` header (`W_SHAPE`
  otherwise), and must name a round worked in the round (`W_SHAPE` "the pattern has no round "Rnd
  9"…", and the start is found from the stitches).
* The headers are kept as written (`meta.shape`, `meta.shapeFrom`) and resolved into
  `graph.shape = {n, rect?, from?}` (n = 0 for a circle; `from` = index into `graph.rounds`).
* `shape: circle` turns corner detection off: every round is judged by the circle rule.
* A declaration the stitches do not bear out is warning `W_SHAPE` at the header, saying what the
  rounds do instead ("declared square but the rounds repeat 6 times, so the flatness check, chart
  and 3D view judge it as a hexagon (detected) — check the corners or the shape: header."); the
  piece is then judged as if undeclared. When the rules for an undeclared piece find the declared
  shape itself, the declaration is borne out and there is no warning — except when `shape-from:`
  names a round where the corners do not stand out, which says so consistently ("declared square
  from Rnd 9 (shape-from:), but from there the rounds repeat 24 times; its corner groups make it a
  square from Rnd 2, so … judge it as a square from Rnd 2 — check the shape-from: header."). A
  warning never names the declared shape as the shape it falls back to.
* A piece definition of a project (3.12) gets the same `W_SHAPE`, once, at its own `shape:`
  header (`diagnostic.piece` = the definition; a definition that writes its own joins is checked
  on the first piece made from it): a declared shape is never dropped silently in favour of a
  circle.
* Without a `shape:` header nothing changes: the conservative detector decides, as before.

### 3.12 Multi-piece patterns ("projects")

A file with `piece Name:`, `make …`, `seam …`, `assembly: …` or `border:` lines is a multi-piece
pattern: motifs, copies of them, joins (join-as-you-go, seams), a border round the assembly. The
full rules — graph additions (`graph.pieces`, `round.piece`, `tag: "sewn"`), sides and corners,
join methods and their chain arithmetic, the perimeter a border works, diagnostics — are in
**`spec/project.md`**; the API is `app/src/core/project/README.md`. Grammar additions:

```
project     = { header } , { projectline | piecedef | border } ;
piecedef    = "piece" , NAME , ":" , NEWLINE , { header } , round , { round } ;
make        = "make" , [ INT ] , NAME , ":" , NAME , { "," , ( colours | joining | "easing" ) } , [ "." ] ;
colours     = ( "colours" | "colors" ) , KEY , "=" , KEY , { KEY , "=" , KEY } ;
joining     = "joining" , joinpart , { "and" , joinpart } ;
joinpart    = ( "side" | "point" ) , INT , "to" , ( "side" | "point" ) , INT , "of" , NAME , [ "at" , ( "loops" | "picots" ) ]
            | "picot" , INT , "to" , "picot" , INT , "of" , NAME      (* picots numbered in each last round's working order *)
            | "loop" , INT , "to" , "loop" , INT , "of" , NAME ;      (* chain loops (spaces), likewise; spec/project.md 4 *)
seam        = "seam" , [ "(" , KEY , ")" ] , ":" , sideref , "to" , sideref , { "," , ( "with" , METHOD | "blo" | "easing" ) } ;
sideref     = "side" , INT , "of" , NAME ;
assembly    = "assembly" , ":" , ( ( "grid" | "honeycomb" ) , INT , "x" , INT | "strip" , INT ) , "of" , NAME , [ "as" , NAME ] ,
              [ "," , "joined as you go" | ";" , "seams" , METHOD , [ "(" , KEY , ")" ] , [ "blo" ] ]
            | "assembly" , ":" , "place" , NAME , "at" , NUM , "," , NUM , [ "," , NUM ] , { ";" , NAME , "at" , … } ;
border      = "border" , [ "(" , KEY , ")" ] , ":" , NEWLINE , round , { round } ;
(* sewing finished pieces together (spec/project.md 3): one line for each piece that is sewn on *)
sew         = "sew" , NAME , "to" , NAME , ":" , where , { "," , ( "cupped" | pointing | turn ) } , [ "." ] ;
where       = "over" , rnds , "," , centred                              (* its open edge lies on those rounds *)
            | ( "flat" | "edge shut" ) , "," , "from" , spot , "to" , spot   (* its last round is sewn shut along a line *)
            | "all round" , "Rnd" , INT | "edge to edge"
            | "laid flat" , "," , centred ;
centred     = "centred" , ( "on" , spot | gap ) ;
spot        = "st" , INT , "of" , "Rnd" , INT | gap ;
gap         = "between sts" , INT , "and" , INT , "of" , "Rnd" , INT ;
rnds        = ( "Rnd" | "Rnds" ) , INT , [ "-" , INT ] ;
pointing    = "pointing" , way , { "and" , way } ;        way = "up" | "down" | "forwards" | "backwards" | "out" ;
turn        = spot , facing ;                             facing = "at the" , ( "front" | "back" | "top" | "bottom" ) ;
hold        = "hold" , NAME , ":" , "Rnd 1" , facing , [ "," , turn ] , [ "." ] ;
eyes        = ( "eyes" | "eye" ) , "on" , NAME , ":" , NUM , "mm" , "," , [ "stitched in" , KEY , "," ] ,
              ( "between Rnds" , INT , "and" , INT , "," , "either side of sts" , INT , [ "-" , INT ]
              | "at" , spot , { "and" , spot } | "in the ring" ) , [ "." ] ;
embroidery  = EMB , "on" , NAME , ":" , "in" , KEY , "," , [ "filled" , "," ] , path , { "and" , path } , [ "." ] ;
path        = "from" , spot , "to" , spot , { "to" , spot } ;
EMB         = "nose" | "mouth" | "nostrils" | "whiskers" | "cheeks" | "eyebrows" | "eyebrow" | "embroidery" ;
METHOD      = "as you go" | "sc seam" | "sl st seam" | "whip stitch" | "mattress" ;   (* UK: "dc seam", "ss seam" *)
(* in rounds *)
item       += "along" , ( "side" | "point" ) , INT , "of" , NAME ;
target     += … , [ "of" , ( "it" | NAME ) ] ;
place      += ORDINAL , unit   (* "3rd sp of it" *) | "last" , unit ;
unit       += "inner" , "corner" | "join" | "st and sp" | "sp and st" ;
(* "sc2tog over inner corner" / "sc3tog over inner corner": a decrease across an inward corner of a
   border takes its legs on either side of it — 3tog: the last target of one side, the inner corner
   (the join), the first of the next; 2tog: the last and the first, the join skipped; the
   "across to corner" before it leaves that last target for it (spec/project.md 3) *)
chain      += "ch" , INT , "(" , [ "a" ] , ( "loop" | "lp" | "arch" | "ch-" , INT , ( "sp" | "loop" ) ) , ")" ;   (* 3.4 *)
```

The `join:` header names the default seam method. A file without project lines is a single-piece
pattern and compiles exactly as before.

### 3.13 Earlier rounds, picots and single chains as targets (extension to v0.1)

Layered petals, free loops left by a FLO/BLO round, spike stitches, "sc in picot" and "dc in the
3rd ch of the loop" all work into something other than the next entry of the round just finished.
Every form below is a **suffix or prefix of a place**, so it works wherever a place does (stitches,
groups, decreases, joins, skips, repeats `…* around`). A file that uses none of them compiles
exactly as before.

```
target     += … , [ roundref ] ;
roundref    = "of" , ( "Rnd" | "Round" | "R" | "Row" ) , INT , [ "of" , piecename ]   (* of Rnd 2: that round's own cursor; of Rnd 11 of Body: another piece's *)
            | INT , ( "rnd" | "rnds" | "round" | "rounds" | "row" | "rows" ) , "below" ;   (* spike *)
place      += ( ORDINAL | "middle" | "center" | "centre" | "each" ) , "ch" , "of" , chplace ;
chplace     = "ring" | ( "next" | "same" | "first" ) , [ "ch" , "-" , INT ] , ( "sp" | "loop" | … ) ;
unit       += [ "ch" , "-" , INT ] , ( "picot" | "picots" ) ;
countunit  += "ch" , "-" , INT , ( "picot" | "picots" ) ;
target     += ( "in" | … ) , [ loopmod , "of" ] , sideof , chainplace , [ roundref ] ;
sideof      = ( "other" | "opposite" ) , "side" , "of" ;
chainplace  = "next" , [ INT ] , "ch" | "each" , "of" , "next" , INT , "ch" | "each" , "ch" , [ "across" ] ;
skip       += ( "sk" | "skip" | "miss" ) , [ sideof ] , … , [ roundref ] ;   (* sk next st of Rnd 1 *)
place      += [ ORDINAL ] , "last" , ( picotunit | spaceunit | stunit ) ;  (* last picot, last dc: this round *)
place      += "top" , "of" , [ ORDINAL ] , "last" , stunit ;               (* sl st in top of last dc *)
stunit      = "st" | "sts" | "stitch" | "stitches" | stname ;
target     += "between" , between , [ "of" , ( "Rnd" | "Round" | "R" | "Row" ) , INT ] ;
between     = "next" , "2" , gapunit | ORDINAL , "and" , ORDINAL , gapunit   (* consecutive ordinals *)
            | "same" , [ gapunit ] , "and" , "next" , gapunit ;                 (* the gap after the stitch just used, 3.3.1 *)
gapunit     = "st" | "sts" | "stitch" | "stitches" | stname ;               (* not sl st *)
corresponding = "corresponding" , ( stunit | spaceunit | picotunit ) , "of" , ( "Rnd" | "Round" | "R" ) , INT , "of" , piecename ;   (* not sl st *)
unit       += "sl st" ;      (* next sl st [of Rnd N]: a slip stitch as a target, see below *)
```

**A round of another piece: `… of Rnd N of <piece>`** (2026-12-08). In a project (spec/project.md),
a piece may work into a round of a piece made before it: `sc in flo of each st of Rnd 11 of Body`
works one sc into the front loop of each stitch of the Body's Rnd 11, with the yarn starting fresh
in the new piece (a skirt or a brim worked into the free front loops a back-loop round left).
`<piece>` is the name on a `make` line (`make Body: Body.`), and the piece must be made earlier
(`E_JOIN_ORDER`; `E_UNKNOWN_PIECE` for a name no make line gives, or outside a project; `E_NO_TARGET`
"Body has no Rnd 14"). The round is walked with a cursor of its own exactly as `of Rnd N` above,
in the order that round was worked (turns in the new piece do not reverse it). Any place works
(`next st`, `each st … around`, `next ch-3 sp`, `between next 2 sts`, a leg of a decrease), with
`flo` / `blo` as usual, and an extent or count may follow the piece's name (`… of Rnd 3 of Body
around`, `sc in next st of Rnd 3 of Body x6`). A skip moves the same cursor (2026-12-23): the second of two
earflaps on a hat's edge starts `sk next 38 sts of Rnd 27 of Hat, sc in next 14 sts of Rnd 27 of Hat, turn`. The definition that uses it is compiled per piece made from it, like one
that writes its own joins (spec/project.md 3).

*What the graph records.* Each stitch worked this way has the other piece's node as its anchor
(`into`, with `loop` when written): the attachment is stitch by stitch, so the chart and the
simulation can draw and pull the two pieces together exactly where they meet. The piece also lists
the rounds it worked into, `worksInto: [{ piece, round }]` (global round index), so a reader can
find the attachment without scanning nodes, and a piece attached only this way is not reported as
unjoined (`W_PIECE_UNJOINED`). These stitches are not joins: they carry no `joinAt`, the piece view
keeps them, and no side join is derived from them (spec/project.md 3). The compiler does not check that the loop named is actually free
(that no later round of the other piece used it); the pattern says so. Example:
`spec/fixtures/extra/n10/skirt_free_loops.cro`.

**Two pieces held back to back: `corresponding … of Rnd N of <piece>`** (2026-12-24). Two halves of
a ball (or two flat rounds joined into a cushion) both have their right side outside, so they are
held with their wrong sides together while the second is joined to the first, and the second one
meets the first one's round **backwards**. `sl st in corresponding ch-7 sp of Rnd 11 of First half`
says so with the word crocheters use:

* the **first use in a round** takes the first such place of that round in its working order (the
  first ch-7 sp of First half's Rnd 11);
* **every further one** takes the nearest such place **before** the one just used, going back round:
  the last ch-7 sp, the second last, and so on. The place may change on the way (`corresponding sc`
  after `corresponding ch-7 sp` is the sc before that loop);
* it is a cursor of its own: neither the round's ordinary cursor nor that of `next … of Rnd N of
  <piece>` moves. `sk corresponding ch-7 sp of Rnd 11 of First half` passes one over, `sk 2
  corresponding ch-7 sps of …` two. A skip made before the first stitch into that round only says
  where to begin, and what it passes comes last (the two pieces are turned against each other until
  their patterns meet); a later one passes the places for good;
* after one time round nothing is left (`E_NO_SPACE` / `E_NO_TARGET`: "Rnd 11 of First half has none
  left").

The unit is one stitch (`st`, `dc`, …), one chain space or loop, or one picot; the round and the
piece must be named (`E_SYNTAX` otherwise: within one piece the round below is not met backwards, so
`next … of Rnd N` is the form), and the round must be a round, not a row (`E_SYNTAX`). The word is
the same in US and UK terms. In a `*…* around` repeat the places left on this cursor count like
those of any other. The graph is what the same text with `next` would give, but for the places the
stitches go into: ordinary anchors into the other piece, listed in `worksInto`. `next … of Rnd N of
<piece>` keeps its meaning (forwards), which is right for a piece that grows on out of another's
round, and for a joining round worked with the other piece's right side facing. The rule takes both
rounds to be worked on the same side of the fabric, as rounds are; if one of the two was turned, the
two run the same way when held back to back and `next` is the word. Before this form every text with
`corresponding` in a place or a skip was an error, so no text that compiled before changes. Example:
`spec/fixtures/extra/earlier/back_to_back_halves.cro`.

**An earlier round: `… of Rnd N`.** `sc in next st of Rnd 1`, `sc in blo of next st of Rnd 6`,
`(sc, ch 3, sc) in next ch-5 sp of Rnd 3`, `*sc in next sc of Rnd 3, ch 5* x8`. The place is looked
up in the target list of round N (stitches and chain spaces, 3.3), with a **cursor of its own** for
this round: it starts before the first entry of round N, in this round's direction (the list is
walked backwards after an odd number of turns since round N), and every unit, `next`, `each … around`,
`same`, `sk`, works on it as on the ordinary cursor. The ordinary cursor into the round just finished
does not move. `Rnd N` / `Row N` names a round of this piece made before this one (a `Rnd` when
both kinds have that number, the most recent one); naming this round or a later one is
`E_NO_TARGET` ("that is this round"; "Rnd 5 has not been worked before Rnd 3"). Naming the round
just finished is the same as leaving the suffix out, except for `first`: `first st of Rnd 2` /
`first picot of Rnd 2` / `first ch of Rnd 2` is the first one of that round in its working order
(without the suffix, `first st` is this round's, 3.3). `same st` afterwards means the place just used,
in whichever round it was. Typical uses:

* layered (Irish-rose) petals: `Rnd 2: *(sc, ch 2, dc, ch 2, sc) in flo of next st* x8, join.`
  then `Rnd 3: *sc in blo of next st of Rnd 1, ch 4* x8, join.` — behind the petals, into the free
  back loops of Rnd 1 (the `blo` goes on the new stitch's `loop`, as in 3.1);
* Victorian "1 double crochet over the double crochet in 1st round": `sc in next st of Rnd 1`.

A round that works **only** into earlier rounds is not warned for leaving the round just finished
unworked (`W_UNWORKED`) when it goes **all the way round** one of those rounds — that round's cursor
(or its cursor along the other side of that round's chains) ends with at most 2 stitches or spaces
left — as the layered petals above do (behind the petals, every stitch of Rnd 1). A round that works
into an earlier round only part of the way round is warned about the round just finished ("12
stitches of Rnd 2 are left unworked — the round works into Rnd 1 but not all the way round it"):
`Rnd 2: 2 sc in each st around, join.` then `Rnd 3: ch 1, sc in next st of Rnd 1, ch 3, join.`
(open question 10c, 2026-12-09; before, one stitch of an earlier round exempted the whole round
below). Stitches of round N that the round leaves after its cursor there are not warned about; a
single `next <stitch> of Rnd N` that passes over 5 or more of them is (3.3, open question 5).

**Skips.** `sk next st of Rnd 1`, `sk next 2 sts of Rnd 3`, `sk next ch-5 sp of Rnd 2` pass over
targets on round N's own cursor, exactly as `sk` does on the ordinary cursor. A skip cannot go
`N rnds below` (`E_SYNTAX`: name the round). A round that opens with such a skip stands a counting
turning chain made next on the stitch skipped (3.4).

**`same sp` after chains of that space.** After stitches worked into single chains of a space
(`ss in 1st ch of next ch-9 sp, ss in next 2 ch`), `same sp` / `same ch-9 sp` / `same loop` is the
space those chains belong to, not the last chain: Beeton's "slip stitch into 3 loops of the 9
chain, 5 long into the same 9 chain" is `ss in 1st ch of next ch-9 sp, ss in next 2 ch, 5 tr in same
ch-9 sp`. (`same st` / `same ch` still means the chain itself; a space unit whose length differs
from that space, `same ch-5 sp` after chains of a ch-9 sp, keeps the old meaning.)

**A spike: `… N rnds below`.** `sc in next st 2 rows below` finds the place in the round just
finished exactly as `sc in next st` would (and uses it up there: the stitch hides it), then goes
down into what that target was worked into, N − 1 times (its first leg, or the base of a counting
turning chain). `1 rnd below` is the ordinary place. Going down from a chain space, a ring, a chain
or a picot (which have nothing under them) is `E_NO_TARGET` ("use fewer rows").

**Picots as targets.** In a round that works into a picot (`sc in next picot`, `sc in each picot
around`, `join to next picot`, `sk next ch-5 picot`, `dc in picot` = `in next picot`), the picots of
the round(s) it works into are entries of their target lists, in working order, like spaces:
`next picot` passes over stitches and spaces, `next st` and `next sp` pass over picots,
`next ch-5 picot` passes over picots of other lengths. Picots still do not count as stitches (3.3,
3.8); in other rounds the lists are exactly as before. The anchor is `{node: p}`, the picot node. At
the end of such a round, picots left after the cursor are counted by `W_UNWORKED` like stitches.
Count annotations accept `ch-N picot(s)` (`(6 ch-5 picots)`) besides `picot(s)`.

**One chain of a space or chain ring.** `dc in 3rd ch of next ch-5 sp`, `sc in middle ch of next
ch-7 sp` (the middle one; of an even number, the later of the two middle ones),
`sl st in 2nd ch of same sp`, `2 sc in each ch of ring` (a ring made with `ch N, join to form ring`;
a magic ring has no chains: `E_NO_CHAIN`). The space is found as `next sp` / `same sp` would find it
(it is used up on the cursor); the chains are counted in this round's direction; the anchor is the
chain node. Afterwards `next ch` goes on along the same space. Too few chains is `E_NO_CHAIN`.

**The other side of a chain made in an earlier round.** Leaves and points made on a chain worked
back from the hook in one round are often finished up their other side in a later round ("1 s.c.
in the first 10 of the next 11 ch. st. of the last round", "d. c. up opposite side of chain").
`sc in other side of next 10 ch of Rnd 4` (also `opposite side of`; without `of Rnd N`, the round
just finished — or this round's own chain, below) works into the unused bottom loops of round N's **plain chains**: every chain of
that round that is not a turning chain, not part of a chain space or ring and not a counting
chain, i.e. the chains worked from the hook (a point's tip chain included, 4a) and foundation
chains. They are walked by a cursor of their own, run after run in round N's working order and
each run **from its base to its tip** (the order the chains were made), in this round's direction
(turned after an odd number of turns since round N); the ordinary cursor and the earlier-round
cursor of 3.13 do not move. Places: `next ch`, `next N ch`, `each of next N ch`, and `each ch
[across]` = the rest of the chain run the cursor is on. `sk other side of next ch of Rnd 4` passes a
chain (the tip, say). Anchors are `{node: chain, part: "base"}`, as for 3.9's "working along the
other side of the chain" (which remains a form for a chain of the current round). Running out is
`E_NO_CHAIN`; a place other than chains after `other side of` is `E_SYNTAX`. `*…* around` repeats
while chains are left on that cursor. So the leaf points of Kerzman's Rosette No. VI, round 5,
read `*…, sc in other side of next 10 ch of Rnd 4, sk other side of next ch of Rnd 4, …*`.

*A ring of chains* (2026-12-25). Where that round made no plain chain but began with a chain joined into a ring, its other side is the ring's own chains, in the order they were
made, once stitches stand on them one by one: `Foundation: ch 65, join to form ring.` then `Rnd 1: sc in each ch of ring, sc in other side of each ch across. (130)` works along one side of the chain, over the join, and along
the other, as a Möbius band is worked from its middle. A closing round takes them the same way, `*sc2tog (in next st, in other side of next ch of Rnd 1)* x8`: a tube whose end is joined to
its beginning. Before, every such text was `E_NO_CHAIN`, so no text that compiled before changes.

**The other side of a chain made in this round.** A leaf is often worked up both sides in one
round: down the chain from the hook, then up its other side —
`*sc in next st, ch 10, sc in 2nd ch from hook, hdc in next ch, dc in next 6 ch, sc in next ch, ch 1,
sc in other side of next 8 ch, (sc, ch 2, sc) in other side of next ch, ch 6, sk next st* x6`. Once a
round has worked back from the hook along a chain **made in this round** (`… ch from hook`), `other
side of …` without `of Rnd N` is the other side of that chain: the run most recently worked back
from the hook (its tip chain included), from its base to its tip, on a cursor of its own that
starts again at the base of each new such run (the next leaf). Running past its tip is `E_NO_CHAIN`
(the other side of an earlier leaf, or of the round just finished, is named with `of Rnd N`). Before
the round has worked back along a chain of its own, and in every other round, it is the round just
finished, as above. In such a round, places on this round's own chain never decide how often
`*…* around` repeats (the chain is made inside the repeat). Anchors are `{node: chain, part:
"base"}` into the node's own round. 3.9's `working along the other side of the chain` is unchanged.

**Picots and chain loops made earlier in this round.** `sl st in last picot` is the picot made most
recently in this round ("join to the picot of the previous petal"); `2nd last picot`, `last ch-5
sp`, `2nd last loop`, `last ring` count further back (a chain space or ring of this round, closed:
the chains being made are not a space yet). `first picot` / `first sp` (3.3) are the first ones of this round. They do
not move any cursor and do not put picots into the round's target lists. Too few is `E_NO_TARGET`
/ `E_NO_SPACE` ("this round has made only 1 picot so far"). `last picot` takes no `of Rnd N` (an
earlier round's picots are `next picot of Rnd N`); `last corner of it` keeps its project meaning. An
anchor into a chain space of the node's own round is a validator warning (`G_ANCHOR_ROUND`) only while that space is still open: once a stitch made earlier closes it (a ring, or a loop slip-stitched back), working into it in the same round is legal.

**Picots of a ring or chain space: `2nd picot of last ring`** (N1). `sl st in 2nd picot of last
ch-9 sp`, `sl st in 4th picot of 2nd last ch-9 sp`, `sc in last picot of ring just made`, `sl st in
first picot of next ring of Rnd 2`, `sl st in 2nd last picot of same sp`: the picots made on the
stitches worked into that ring or space, counted in the order made (`first`, `2nd`, … or `last`,
`2nd last`, … from the end). A picot belongs to a ring or space when the stitch it sits on (the
nearest node before it that is not a picot) was worked into it. The inner place is `ring`, `ring
just made`, `last`/`Nth last`/`first`/`same` ring or space, or `next ring` / `next sp` (one only),
with `of Rnd N` after it for an earlier round (`2nd picot of next ring of Rnd 2`); `of Rnd N`
after the whole place is `E_SYNTAX`. Vintage: "ch. 9, sl. st. in 2nd picot, ch. 9, 1 sl. st. in 4th
picot" of a loop covered with 12 sc and 5 picots earlier in the same row (Rundall Fig. 21). The
anchor is `{node: picot}`; `next` inner places move their cursor as usual, the picot itself moves
none. Fewer picots than asked is `E_NO_TARGET` ("only 3 picots have been made on it"), a place that
is not a ring or space `E_NO_SPACE`.

**Back to a chain spine after a branch.** Within a round, `Nth ch from hook` on a new chain while
the chains of an earlier one (the *spine*) are not yet all worked keeps the spine: when the
branch's chains are used up, `next ch` / `each ch across` go on down the spine where they left off.
So a snowflake arm with a side branch reads as worked:
`ch 9, ch-3 picot, sl st in 2nd ch from hook, sl st in next 2 ch, ch 4, sc in 2nd ch from hook,
sc in next 2 ch, sl st in next 3 ch, …` (the last `sl st`s are on the spine). Working into the
target list again (`sc in next st`) ends the spine. A chain run closed by a picot at its tip and then
addressed from the hook is a plain chain, not a chain space.

**Graph.** Except for the gap below (`between`), no new fields: anchors are `{node}` / `{space}` as
before, pointing at a node or space of an earlier round, at a picot node, a slip stitch, or a chain of
a chain space. An anchor more than one round
back is legal; the validator keeps warning about it (`G_ANCHOR_ROUND`, a warning), since generators
rarely mean it. `describeNode` adds the round ("sc blo in sc of Rnd 1").

**Stitches made earlier in this round: `last dc`.** `sc in last dc`, `sl st in top of last dc`,
`sc in 2nd last st`, `sl st in last sl st`: the stitch of that unit made most recently in this round
(`st`: any stitch that counts, 3.3; a stitch name: that type, as `next dc` matches; `sl st`: a slip
stitch). `top of` changes nothing (the anchor is `{node}`, the top of the stitch). The picot idiom
"ch 3, sl st in top of last dc" reads as written: the chains form a ch-3 sp (a picot written out),
closed by the slip stitch. A round or row that ends with it is not joined (`joined` stays false:
plain chains lie between the slip stitch and the stitch it goes into, which is not the round's
first; a row is never joined), so the next round is not rotated to a join (3.3.1). Like
`last picot`, these move no cursor and take no `of Rnd N`; too few
is `E_NO_TARGET` ("this round has made only 1 dc so far"). The anchor is into the node's own round,
so the validator warns (`G_ANCHOR_ROUND`), as for `last picot`.

**A slip stitch as a target: `next sl st`.** In a round that works into a slip stitch (`sc in next sl
st of Rnd 3`, `sk next sl st`), the slip stitches of the round(s) it works into that can be worked
into are entries of their target lists, in working order, like picots: the slip stitches that anchor
outside their own round, are not a join or a ring join and are not a seam. `next sl st` passes over
everything else, `next st` / `next sp` pass over slip stitches, `each st around` does not include
them. The anchor is `{node: s}`. They still do not count (3.3); in other rounds the lists are as
before. At the end of such a round, slip stitches left after the cursor are counted by `W_UNWORKED`.

**Between two stitches: `between next 2 sts`, `between 3rd and 4th dc`.** Vintage patterns join a
loop or work a stitch into the gap between two stitches ("join between 3rd and 4th d", "d between
5th and 6th t of 5th round"). `sl st between next 2 sts` is the gap between the next stitch and the
one after it; `dc between 3rd and 4th sc` passes the next two sc (as `sk 2 sc` would), uses up the
3rd and leaves the 4th next on the cursor; `first and 2nd` is the gap after the next one. The unit
is `st` or a stitch name (`between 3rd and 4th dc`: the 3rd and 4th next dc, and the stitch right
after the 3rd must be that 4th dc). The two stitches must be next to each other in the round worked
into — a chain space between them is `E_NO_TARGET` ("work into the space"); in a round worked in the
round, after its last stitch comes its first (the gap at the join); in a row there is none after the
last (`E_NO_TARGET`). `of Rnd N` works as for any place (3.13); `N rnds below`, a border round
(3.9) and anything but two consecutive ordinals or `next 2` are `E_SYNTAX`. `same st` afterwards
means the same gap. `between same st and next st` is the gap after the stitch just worked into,
or — first in a round worked after a join, in notation 2 — after the join stitch the hook sits on
(3.3.1); a space or gap just used is `E_NO_TARGET`, and so is a stitch just worked that is not the
neighbour of the next one (a stitch skipped or passed over in between, or a stitch of another
round; 2026-12-08).

**Graph.** A gap is a node anchor with one more field: `{node: a, between: b}` — a and b are the two
stitches, a the one that comes first in their round's working order and b the stitch after it (at
the join, a is the round's last stitch and b its first). `node` stays a real stitch, so a consumer
that does not know `between` reads the anchor as the top of stitch a, one half-stitch off. `between`
and `part` never come together; the validator checks that b is the counting node right after a in
the same round (`G_ANCHOR_PART`). Places, cursors and counting are otherwise unchanged.
`describeNode` says "sl st between dc and dc".

### 3.14 Reverse single crochet and corner-to-corner tiles (extension to v0.1)

Two blanket techniques (issue B1). Both are additive: no earlier pattern changes.

**Reverse single crochet (crab stitch).** `rsc` — also `reverse sc`, `crab st`, `crab stitch`; UK
`rdc`, `reverse dc`, `crab st`, `crab stitch` — is an sc worked backwards: without turning, the
hook goes into the stitch to the right of the hook (right-handed; to the left for a left-handed
crocheter) and the round travels from left to right. It is the size of an sc (`stitches.json`,
`stitch_params.json`: turning chain 1, counts as a stitch), takes about 1.3 × the yarn of an sc
(`yarn_defaults.json` — a guess until measured), and counts as sc in the flatness rule.

```
Rnd 5: ch 1, rsc in each st around, join. (48)
Rnd 2: ch 1, do not turn, *rsc in each st across to corner, 3 rsc in corner* x4, rsc in each st across, join. (56)
Row 12: ch 1, rsc in each st across. (20)
```

* **The round is `reversed`.** A round (or row) that makes an `rsc` gets `reversed: true` in the
  graph (a separate flag; `turned` stays false). It walks the target list of the round below
  backwards, exactly as a turned round would: its first target is the **last** stitch of the round
  below (the one next to the join), then the one before it, and so on. But it is not turned: the
  right side still faces, so side markers and row parity are those of an unturned round. `join`
  slip-stitches into the first rsc of the round, as usual; the turning chain (`ch 1`) does not count.
* **Rows.** `Row n: ch 1, rsc in each st across` is a row of reverse sc worked along the row below
  without turning; the row before it must not end with `turn` (rows are turned automatically, so
  write nothing). A `Rnd` of rsc that follows rows (the perimeter, 3.9) works the perimeter list in
  its usual order. Border rounds (`rsc in corner`, `2 rsc in corner`, `rsc in each row end across`)
  work as in 3.9 on the reversed list.
* **`do not turn`** (also `don't turn`, `without turning`) makes nothing. It is accepted at the
  start of a round of reverse sc (as above) and at the end of a round followed by one. **In rows**
  (NOTATION_FEEDBACK M7) it is also accepted before any row: a leading `do not turn` in a row, or a
  trailing one on the row before, makes that row **not turned** (`turned: false`, not `reversed`):
  it is worked from the same side as the row below, starting at that row's **first** stitch (the
  yarn cut and rejoined there — vintage "leave off at the end of every row"), and walks it in the
  order it was made. The rows after it turn as usual. Border row ends (3.9) follow each row's
  actual direction. Anywhere else `do not turn` would contradict how the round is worked: a leading
  one in a turned round (after `turn`, or a round worked round rows), or a trailing one followed by
  a turned round, is `E_SYNTAX`.
* **First version, finishing edge only.** In a round of reverse sc every stitch that counts must
  be `rsc` (chains, slip stitches, joins and picots may come with it): mixing in a forward stitch
  (`sc`, `dc`, …) is `E_SYNTAX`. So are `turn` in a round of reverse sc, a round of reverse sc
  after a round that ends with `turn`, and any round worked onto a round of reverse sc (crab stitch
  is a finishing edge: make it the last round).
* **Graph and consumers.** Nodes `type: "rsc"`, one anchor each. A consumer that places a round by
  its working direction treats `reversed` like `turned` for the direction of travel along the
  round below, and like an unturned round for which side faces. The counter's steps say "reverse sc
  — work left to right" and the round opens with a banner.

**Corner-to-corner (C2C) tiles.** A C2C tile is a ch-3 turning chain that counts as a dc and is
**also** the chain space the next row's tile is worked into, plus 3 dc. Two notes say so:

* `ch 3 (counts as dc, sp)` (also `(counts as dc, ch-3 sp)`, `(counts as dc and sp)`,
  `(counts as dc + ch-3 sp)`): a counting turning chain as in 3.4, whose chains also form a chain
  space (`kind: "chsp"`, `chains`: the same nodes). The chains keep `role: "tch"`, the last keeps
  `countsAs`. A ch-N in the note that differs from the chains made, or extra chains with the space
  note (`ch 5 (counts as dc, ch 2, sp)`), is `E_SYNTAX`. Mid-row (after `sl st in next ch-3 sp`)
  the counting chain stands on the space it was slip-stitched into (the target most recently used,
  3.4), so `3 dc in same sp` follows.
* `dc in 4th ch from hook (skipped ch count as dc, sp)` (also `(skipped chs count as dc)`, `(sk
  ch count as dc, ch-3 sp)`): the chains skipped at the hook end — normally plain chains mid-row
  (4a) — are a counting turning chain standing on the chain worked into (their top: `countsAs`,
  `into` that chain), and with `sp` also a chain space. The ordinal must be at least 2, a ch-N in
  the note must equal the chains skipped, and the chains must be made in this row and be neither a
  turning chain nor a space already; otherwise `E_SYNTAX`.
* The validator accepts a turning chain listed in a chain space exactly when all of its chains are
  `tch` and its last one counts (`G_SPACE` otherwise, as before).

A 5 × 5 tile square (`spec/fixtures/extra/blanket2/c2c_square_5.cro`):

```
Row 1: ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch. (1 ch-3 sp)
Row 2: ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch, sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same sp. (2 ch-3 sps)
Rows 3-5: ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch, *sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same sp* across.
Row 6: sl st in next 3 sts, *sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same sp* x4, sk next ch-3 sp. (4 ch-3 sps)
…
Row 9: sl st in next 3 sts, sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same sp, sk next ch-3 sp. (1 ch-3 sp) Fasten off.
```

Increase rows start a new tile at the hook end (`ch 6, dc in 4th ch from hook …`); decrease rows
slip-stitch over the first tile (`sl st in next 3 sts`) and leave the last ch-3 sp unworked. Each
row's stitch count is 4 × its tiles (the counting chain and 3 dc); `(N ch-3 sps)` counts the tiles.
`describeNode` names the tile chain "ch 3 (counts as dc, ch-3 sp)".

### 3.15 Drop-loop joins, knot and roll stitches, padding rings, short rows and row ends of one side (extension to v0.1)

These forms come from the vintage books (data/corpus/NOTATION_FEEDBACK.md, N8). Each is new
wording, so no earlier text changes meaning. The graph gains only optional fields (`tag` values
`drop`, `knot`, `roll`; node `length`, `wraps`; space `padding`, `wraps`; round `short`); a reader
that ignores them sees an ordinary sl st, ch, hdc, ring or row.

**Drop-loop join: `drop loop through top of last dc`.** The hook comes out of the working loop,
goes into the place named, and pulls the dropped loop through. It joins like a slip stitch but adds
no height and no loop of its own. Accepted forms: `drop loop [and] [pull|draw [it]] (through | in |
into | to) <place>`, and as the join of a round `join with drop loop [through <place>]` (no place:
the first stitch, as `join`). Vintage: "ch. 9 (hook out of ch., pull loop through top of last d. c)"
(Rundall Fig. 33). The graph node is a `slst` with `tag: "drop"`, compiled exactly as the
`sl st in <place>` / `join` it replaces: the same anchor, the same closing of a chain loop (a
`ch 7, drop loop through last sc` loop is a ch-7 sp, so `9 sc in last ch-7 sp` follows), the same
join of the round. `describeNode` says "sl st (drop loop) in sc".

**Knot stitch (Solomon's knot): `knot st (10 mm)`.** A loop drawn out long and locked with a
single crochet worked in its back strand, made in the air like a chain: `knot st`, `knot stitch`,
`knot`, `solomon's knot`, plural with `-s` / `-es`, optionally followed by the drawn-out length in
millimetres `(N mm)`. It takes no target (`knot st in next st` is `E_SYNTAX`: the next stitch
fastens it). The graph node is a `ch` with `tag: "knot"` and optional `length` (mm), no anchor, no
role. Knots do not count as stitches and never belong to a chain space (see the end of this
paragraph). A round works into them only when it names them: `sc in next knot`, `sk next knot`, `each knot
around` (the unit `knot` / `knots` / `knot st(s)`); then the previous round's knots are entries of
its target list, in working order, `next st` / `next sp` pass over them and `each st around` does
not include them, as for picots (3.13). A round that works into knots is warned (`W_UNWORKED`)
about the knots it leaves; other rounds are not. The count unit is `knots`: `(6 sc, 12 knots)`.
A knot ends a chain run: `ch 2, knot st, ch 2` is two runs of 2 chains with a knot between, each
classified by 3.4 as if the knot were a stitch.

**Roll (bullion) stitch: `8-wrap roll st`.** Yarn wrapped N times round the hook, drawn through
together: `roll st`, `roll stitch`, `bullion st`, optionally `N-wrap roll st` / `N-wrap bullion st`
or `roll st (N wraps)`. It is worked into a target like any stitch and counts as a stitch. The
graph node is an `hdc` (the nearest height: one pull through a stack of loops) with `tag: "roll"`
and optional `wraps`. `next hdc` / `last hdc` do not match a roll; a roll is a stitch (`next st`).
The count unit is `roll sts`: `(8 roll sts, 8 ch-2 sps)`. Vintage: "Thread over hook 15 times …
Repeat this roll stitch four times" (Clark 1915).

**Padding ring: `pr (12 wraps)`.** Thread wound round a finger or a stick N times and slipped off,
used as a ring: `pr` or `padding ring`, optionally `(N wraps)`, where a ring may stand (`mr`). The
round works into it with `in ring`. The graph space is a `ring` with no chains, `padding: true` and
optional `wraps`. `describeNode` says "sc in padding ring".

**Short rows: `leave rem sts unworked`.** In a row, `leave rem sts unworked`, `leave N sts unworked`
or `leaving … unworked` stops the row early: the stitches of the row below after the last one
worked are not worked now (no `W_UNWORKED`), and the row turns. A stated N must equal the number of
stitches left (`E_COUNT_MISMATCH`); a row that leaves nothing is `E_NO_TARGET`; in a round it is
`E_SYNTAX`. The round gets `short: true`. The stitches left are *held*: the next row that arrives
at that end — the row two later, travelling the same way, when both it and the row before it are
turned — works its own row below and then goes on into the held stitches, in the order the short
row would have reached them. So a wedge reads as worked:

```
Row 1: ch 13, sc in 2nd ch from hook, sc in each ch across. (12)
Row 2: ch 1, sc in next 8 sts, leave rem sts unworked. (8)
Row 3: ch 1, sc in next 4 sts, leaving 4 sts unworked. (4)
Row 4: ch 1, sc in each st across. (8)       (4 of Row 3, then the 4 of Row 1 that Row 2 left)
Row 5: ch 1, sc in each st across. (12)      (8 of Row 4, then the 4 of Row 2 that Row 3 left)
```

The anchors of the held stitches are two rows back; the validator does not warn about them
(`G_ANCHOR_ROUND` is not raised for an anchor of row t + 3, the row that picks the held stitches
up, into row t when row t+1 is short). Any other row that anchors two or more rows back is still
warned, short rows or not (open question 10d, 2026-12-09; before, one short row switched the warning
off for every later row). `describeNode`
names the row ("sc in sc of Row 1").

**Row ends of one side: `sc in each row end across`.** A row that follows rows (in the same piece,
without `reverse sc`) and names row ends (`row end`, 3.9) works along the row ends of one side of
the block of rows before it: the side the yarn is on at the end of the last row, from the last row
down to the first. Its target list is those row ends only, one per row; the anchors are `{node,
part: "side"}` (the end stitch of each row, as 3.9). `2 sc in each row end across`, `sc in next 3
row ends`, `sk next row end` work as usual; running out is `E_NO_TARGET`, stopping early
`W_UNWORKED`. A border round (`Rnd`) after rows keeps 3.9 (the whole perimeter).

**Validator.** `G_TAG` (error): `tag: "drop"` only on a `slst`, `knot` only on a plain `ch` (no
role, no `countsAs`), `roll` only on an `hdc`; `length` only with `knot` and positive; `wraps` on a
node only with `roll` and a whole number ≥ 1.

**Not in the notation yet** (data/corpus/NOTATION_FEEDBACK.md, "Batch 7"): hairpin lace, stitches
worked over a padding cord alone (with no stitch below; stitches worked over a cord *and* into the
round below are 3.17), crossed trebles, linked rings made one into another, the star / loop / tuft
stitches and drawn picots, crab-stitch rounds worked onto (N1).

### 3.16 Not yet expressible: design notes (2026-12-08)

None of these is implemented; each says what it would take. (Three items of the first list — the
Clones knot, joins made by working over another piece's chain, and rounds worked over a cord — are
in the notation since 2026-12-11: 3.17. What remains of them is listed there under *Not yet*.)

* **Rounds worked round already-joined pieces** (*HNM* Dec. 1915 oval doily: three wheels joined in
  a line, then rounds round the whole group). The project border (spec/project.md, `border:`)
  already works round the perimeter of an assembly, but only after all pieces are made and only as
  a border. What is missing is a `border` over a named subset of pieces in the middle of a project
  (`border round Wheel 1, Wheel 2, Wheel 3:`) whose rounds can then be joined to later pieces like a
  piece's own rounds. It needs: the perimeter of a sub-assembly (core/project's
  `assemblyPerimeter` restricted to the named pieces), the border piece taking a name so that
  later `make` lines and `of Rnd N of <piece>` can refer to it. Effort: moderate, all in
  core/project; no new graph fields (a border piece already records its own rounds).

### 3.17 Clones knots, joins worked over a chain, rounds worked over a cord or ring (extension to v0.1, 2026-12-11)

Three items of the design notes of 3.16, each new wording that was an error before (an unknown
stitch, or `E_SYNTAX`), so no text that compiled before changes (decision 65; checked by compiling
every built-in text before and after, `app/scripts/notation-identity.ts`). The graph gains only
optional fields: the node tag `clones` (with `wraps`), the space-anchor flag `around`, and the node
field `over`. A reader that ignores them sees a chain and a slip stitch, an ordinary stitch in a
chain space, and ordinary stitches. The chart draws the Clones knot and the cord or ring
(`app/src/core/chart/SYMBOLS.md`); the flatness check and the 3D view do not read them yet (*Not
yet*, below).

**The Clones knot: `ch 5, clones knot (10 wraps)`.** Irish crochet's filler knot: the last chain is
drawn out long, the yarn wrapped round it N times and drawn through all the wraps, and the knot is
caught down with a slip stitch in that chain, at its base. Written `clones knot`, optionally
followed by `(N wraps)` (also `(N wrap)`, `(N times)`), N ≥ 1, in US and UK terms alike. It must
come right after a chain of its round (`ch N, clones knot`); it takes no place (`clones knot in next
st` is `E_SYNTAX`) and no count (`2 clones knots`, `clones knot x2` are `E_SYNTAX`: each knot is
wrapped over a chain of its own, so write `*ch 5, clones knot, …* xN`). Without a chain right before
it, it is `E_SYNTAX` ("write `ch N` right before it"). `(N wraps)` at the very end of a round belongs
to the knot, not a count annotation.

```
Rnd 1: ch 8, join to form ring.
Rnd 2: ch 1, 16 sc in ring, join. (16)
Rnd 3: *ch 5, clones knot (10 wraps), ch 2, sk next st, sc in next st* x8, join.
```

The graph has two nodes per knot: a `ch` with `tag: "clones"`, no anchor, optional `wraps`, and
right after it a `slst` anchored into the chain before the knot (`{node: <that chain>}`), which
closes the knot at its base. Like a knot stitch (3.15) the Clones knot ends a chain run (the chains
before and after it are classified by 3.4 as if it were a stitch: in a round, two chain spaces),
does not count as a stitch, belongs to no chain space and is not a target of the next round. A
count annotation `(8 clones knots)` is not checked (`I_COUNT_UNVERIFIED`, as before the knot
existed: such a count on a round that compiled must keep compiling). `describeNode` says "clones
knot (10 wraps)" and "sl st in ch (closing the Clones knot)"; `stitches.json` (`tags.clones`)
gives its nominal size. Validator (`G_TAG`): `clones` only on a plain `ch` with no anchor, right
after a `ch` of its round and followed by a `slst` into that chain; `wraps` only with `roll` or
`clones`, a whole number ≥ 1.

**Joins made by working over another piece's chain: `5 sc working over next ch-7 sp of Rnd 4 of
Wheel 1`.** A bar or loop of one piece made by working its stitches round a chain loop of another,
enclosing it (Richardson's octagons, "joined by making 10 s c in 10 ch of preceding octagon").
`working over <place>` takes the place of `in <place>` after a stitch or a group, and the place must
name chain spaces (`next ch-7 sp`, `same sp`, `each ch-3 sp around`, `last ch-9 sp`, `3rd sp of it`),
optionally of an earlier round or another piece (`of Rnd 4`, `of Rnd 4 of Wheel 1`, 3.13; `of it`,
spec/project.md 3). The stitches are placed exactly as with `in`; every space anchor they get is
marked `around: true` (`{space: 12, around: true}`). A later `same sp` is an ordinary stitch in the
space (not marked). A stitch, a single chain (`3rd ch of next ch-7 sp`), a ring, a loop modifier
or a spike (`… 2 rnds below`) after `working over` is `E_SYNTAX` (write `in`).

```
piece Bar:
Rnd 1: ch 3, 5 sc working over next ch-7 sp of Rnd 2 of Wheel 1, ch 3.
```

*Why not `around`.* `5 sc around next ch-7 sp of Rnd 4 of Wheel 1` (and `over …`) already compiled
before this extension, as an ordinary stitch in the space: `around` and `over` are prepositions
like `in`. Giving it the mark now would change the graph of a text that compiled (decision 65), so
it stays as it was and the mark needs the explicit wording. In a crocheter's terms both forms are
the same stitch — any stitch "in a chain space" goes under its chain — so the mark only records that
the pattern says the chain is enclosed (a join by enclosing rather than a slip-stitch or picot join);
whether that matters to the shape is for the simulation to decide.

**Rounds worked over a cord or a ring: `Rnd 5 (over cord):`, `working over ring, … drop ring`.**
Irish crochet works whole rounds over a padding cord (a thick strand held along the top of the round
below, which the stitches enclose), and a hoop or bone ring is covered by working over it. Two
forms:

* **The label**: `Rnd 5 (over cord):`, `Rnd 5 (over padding cord):`, `Rnd 12 (over ring):`, after
  the colour if any (`Rnd 5 (B) (over cord):`), also on a range (`Rnds 3-5 (over cord):`, each round
  of it). Every stitch of that round is worked over the cord or ring, unless `drop cord` (`drop
  ring`) in the round puts it down; the next round is not.
* **The items** `working over cord` (`working over padding cord`, `working over ring`) and `drop
  cord` (`drop padding cord`, `drop ring`): the stitches made between them are worked over it. The
  cord is held across rounds, from the round it is taken up in until `drop …` or the end of the piece
  (a project's next piece starts without one).

```
Rnd 1: mr, 6 sc in ring, join. (6)
Rnd 2 (over ring): ch 1, 2 sc in each st around, join. (12)
Rnd 3: ch 1, working over cord, sc in each st around, drop cord, join. (12)
```

A `cord` (`padding cord`) is an open strand, a `ring` a closed one (a ring or hoop that is not part
of the crochet — the round's own `mr` / chain ring is still `in ring`). The stitches are compiled
exactly as without the note; every node made while it is held, except chains and picots (made in
the air), gets `over: "cord"` or `over: "ring"`. No node stands for the cord, and nothing is added
to the round. `describeNode` adds "(over cord)". Errors (`E_SYNTAX`): `working over cord` while one
is already held (from the label or an earlier item), a label `(over …)` on a round when a cord taken
up earlier is still held, `drop cord` with nothing held, `drop ring` while a cord is held. A label
note that is not `cord`, `padding cord` or `ring`, or that comes before the colour, is not a label
(as before). Validator (`G_TAG`): `over` is `cord` or `ring`, and only on a node that is not a `ch`
or `picot`.

*Not yet* (proposals, owners in brackets):

* stitches worked over a cord *alone*, with no stitch below (`24 sc over cord`, NOTATION_FEEDBACK
  M1): a place with no anchor — new graph semantics (every consumer assumes a stitch has an anchor);
* a pulled cord (`draw up the cord to fit`): a per-round `cordPull` length, read by the physics
  (sim owner);
* the shape: a round worked over a cord is stiffer and can be drawn in, a round over a ring keeps
  the ring's size — the flatness check and the simulation ignore `over` for now (flatness / sim
  owners);
* the Clones knot as a target (`sc in next clones knot`): not asked for by any pattern in hand.

### 3.18 Repeats that stop short of the end, and rows that repeat earlier rows (extension to v0.1, 2026-12-24)

Rows with an increase in the middle and at both ends (triangular shawls) need two things that were syntax errors before. No text
that compiled before changes.

**A stop.** After a repeat, a group or an `each` place, an extent may name the place *before* which the work stops:

```
Row 3: ch 5 (counts as tr, ch 1), *3 dc in next sp, ch 1* to next ch-2 sp, (3 dc, ch 2, 3 dc) in next ch-2 sp,
       *ch 1, 3 dc in next sp* to end, ch 1, tr in top of tch. (20)
Row 6: ch 3 (counts as dc), *sc in next dc, ch 1* to last 2 sts, …
Row 7: ch 1, sc in each st to next ch-3 sp, …
```

* `to next U` (U: a chain space of a stated length or any, a stitch, a stitch by name, a picot): the first place of that kind
  from where the hook stands. The repeat works nothing at it or after it, and nothing at all if it is the next place. None left:
  `E_NO_SPACE` / `E_NO_TARGET`.
* `to last st`, `to last N sts`: the first of the last N stitches of the row below; chain spaces are not counted, but a space that
  lies after it is not worked into either. Fewer than N left: `E_NO_TARGET`.
* `across` may stand before either. `to next corner` keeps its own meaning (3.9). A repeat that runs into the stop part way is
  `E_REPEAT_UNEVEN`, as at the end of a row.

**Rows that repeat earlier rows.** All that a label has may be `repeat` and earlier rows of the same kind:

```
Rows 7-22: repeat Rows 3-6 4 times. (128)
Row 23: repeat Row 3. (134)
Rows 24-25 (B): repeat Row 3. (146)
Rnds 9-12: repeat Rnds 7 and 8 twice.
```

* The label's rows are worked as the rows named were written, in turn from the first of them. Without a number of times the block
  is worked as often as the label is long, and may end part way through it; with one, block × times must be the label's number of
  rows (`E_ROUND_NUMBER` otherwise). `N more times` means the same as `N times` here: the label says which rows they are.
* The rows named must come before the label (`E_ROUND_NUMBER`), and may be such rows themselves. `Row N` is the last row of that
  number before the label, so a piece whose numbers start again repeats its own.
* The instructions are read again on the stitches the shawl has by then, so `to end` and `to next ch-2 sp` grow with it; a stated
  number (`x4`) stays what it is.
* A count after it is the count of the label's **last** row. Counts written on the rows named are not checked again.
* A colour in the label goes for all its rows; without one each row has the colour of the row it repeats.
* `(odd)` / `(even)` labels cannot repeat rows (`E_SYNTAX`). Nothing may follow but the count and `Fasten off`.

In the syntax tree such a round has `like` (`from`, `to`, `times`) and no items; the graph is the same as if every row had been
written out, and its source spans point at the row that was written.

## 4. Diagnostics

Every diagnostic has `severity` (`error` | `warning` | `info`), `code`, `message`, and a source
span `{line, col, endLine, endCol}` (1-based, columns in UTF-16 code units, end exclusive), plus
`round` when applicable. Messages must say what was expected and what was found, in crocheter's
language, e.g.

```
Rnd 3, line 9 col 9: count mismatch — pattern says (18) but the round makes 17 stitches.
Rnd 4, line 10 col 24: repeat "*" opened here is never closed.
Rnd 5, line 11 col 18: "next ch-3 sp" — the next space is a ch-5 sp (no ch-3 sp is left in Rnd 4).
```

Codes: `E_SYNTAX`, `E_UNKNOWN_STITCH`, `E_UNCLOSED_REPEAT`, `E_UNCLOSED_GROUP`, `E_ROUND_NUMBER`,
`E_NO_TARGET`, `E_NO_SPACE`, `E_SPACE_LENGTH`, `E_NO_RING`, `E_NO_CHAIN`, `E_REPEAT_UNEVEN`,
`E_COUNT_MISMATCH`, `E_AFTER_FASTEN_OFF`, `E_UNKNOWN_COLOR` (3.10), `W_UNWORKED`, `W_UNKNOWN_HEADER`,
`W_GROUP_NO_PLACE` (3.6), `W_COUNT_PLACE`, `W_SUFFIX_COUNT` (3.2), `W_COUNT_INCOMPLETE` (3.8),
`E_JOIN_MISMATCH`, `E_UNKNOWN_PIECE`, `E_UNKNOWN_SIDE`, `E_SIDE_JOINED_TWICE`, `E_JOIN_ORDER`,
`W_PIECE_UNJOINED`, `W_JOIN_LOOP`, `E_NO_ASSEMBLY`, `E_SEW_PLACE`, `W_SEW_FIT`, `W_SEW_OVERLAP` (3.12, spec/project.md),
`W_SHAPE` (3.11), `I_COUNT_UNVERIFIED`,
`I_REDUNDANT_TURN`, `I_UNWORKED_TCH`. A pattern that grows past 50 000 nodes (e.g. a mistyped
`ch 200000`) is `E_SYNTAX`: the largest crochet object on record has about 25 500 stitches, and a
graph that size would freeze the chart and the 3D view. The compiler recovers per round where it can so that several errors are
reported in one pass; a graph is emitted only if there are no errors.

## 4a. Clarifications adopted during implementation

These refine the sections above (full list: `app/src/core/notation/SPEC_NOTES.md`).

* `next ch-N sp` searches forward past spaces of other lengths; `E_SPACE_LENGTH` fires only when no
  space of that length remains (3.3).
* **Closing-arc rule.** A chain arc immediately before the join (or the end of the round) may span
  the trailing targets of the previous round without `W_UNWORKED` — but only as many as one arc
  plausibly covers. Let u₁ < … < u_m be the positions in the target list (stitches and spaces) that
  this round consumed or skipped, n the length of the list. The arc spans the wrap-around stretch
  n − u_m + u₁; it is accepted when that is at most max(3, the widest step u_{i+1} − u_i used inside
  the round), i.e. no longer than the round's own widest gap between anchors (and always up to two
  unworked entries, the usual "…ch 4, join" finish over a stitch and a ch-1 sp). It also spans at most
  its own number of chains + 2 of what is left (open question 10b, 2026-12-09): a closing `ch 1, join`
  covers at most 3 trailing entries, `ch 9, join` at most 11, however wide the round's widest step.
  A round that works two of eight loops and joins is warned ("6 stitches and 6 chain spaces of Rnd 1 are left
  unworked … more than the closing chain arc can span").
* `W_UNWORKED` applies to rows too; a trailing unworked turning chain in a row is info `I_UNWORKED_TCH`.
* Notation 1: the cursor of a joined round starts just before the stitch the join landed in, so
  `next st` / `next dc` at the start of the round may be that stitch (3.3). Notation 2
  (`notation: 2`): the hook sits on the join stitch, the list runs from the stitch after it round
  to the join stitch, and `same st` / a counting chain first use the join stitch (3.3.1;
  docs/decisions.md, "Notation 2").
* Notation 2 border rounds: a corner at the cursor ends the side (3.3.1, 3.9).
* Foundation chains and hook-addressed chains are plain chains (neither turning chain nor space).
  The chains skipped at the hook end get `role: "tch"` only on a foundation chain: a chain that
  opens the first round of the piece (`Row 1: ch 11, sc in 2nd ch from hook, …`) or that was made
  in the round before. A chain worked back from the hook in a round worked onto another one (a
  petal, a point, a snowflake arm: `*ch 6, dc in 2nd ch from hook, …* x8`) is plain to its tip,
  wherever it stands in the round, so every repeat is alike.
* `ch n (counts as S, ch m)` makes n−m turning chains.
* Round numbers may restart at 1 when a pattern switches between `Row` and `Rnd`.
* Accepted phrasings beyond the grammar: `3 ch`, `(counts as dc throughout)`,
  `rep from * N times more`. (`same st as join` is now in the grammar: it matters at the start of
  a turned joined round, 3.5.)

## 5. Out of scope for v0.1

Carrying several yarns at once (tapestry crochet, fair isle) and where a colour is joined or
fastened off (a change is recorded per node, 3.10), joining motifs other than on whole sides of
their last round (3.12), Tunisian crochet, hairpin lace, beads, stitches taller than qtr. The graph format
has room for most of these (`into` may point at any node) but the notation does not express them yet.
