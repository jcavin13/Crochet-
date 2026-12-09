# Notation: open questions for the owner (from audit 2, 2026-12-08)

## Owner's answers (2026-12-08)

| # | Question | Answer |
|---|---|---|
| 1 | `2 sc in next 2 sts` | **C**: `E_SYNTAX`, with a message that names `2 sc in each of next 2 sts` / `sc in next 2 sts` |
| 2 | `sc x3 in next st` | **B**: reject `stname x INT <place>` (`E_SYNTAX`) |
| 3 | trailing group read as a count | **A**: keep the rule, with a better message |
| 4 | `(6 dc)` in mid-round | **B**: a warning |
| 5 | typed `next` passing over stitches | **B**: stitches passed over count as unworked (`W_UNWORKED`) |
| 6 | completeness of typed counts | **B**: typed parts must add up to the stitch count |
| 7 | `(N ch)` / `(N sl st)` | **A**: keep (information only) |
| 8 | shells / v-sts with plain names | **B**: a plain stitch name leaves out members of groups named in the same count |
| 9 | beginning cluster | **C**: a decrease begun by a chain that counts as a leg, all legs in one place, is a cluster |
| 10 | `W_UNWORKED` family | **narrow all five**: warn on unworked foundation chains; a closing arc covers at most its own chain count; working a stitch of an earlier round suppresses `W_UNWORKED` only for the targets actually worked; a short row does not switch off `G_ANCHOR_ROUND` for later rows (and typed `next`, as 5) |
| 11 | stitch with no place after a from-hook chain | **B**: take the next chain while the chain cursor is open |
| 12 | `tchHeight` against `n − m` | **A**: `N − m`; fix the 3.4 wording |
| 13 | `(RS)` / `(WS)` and palette keys | **A**: keep; `RS` / `WS` as colour keys are `W_UNKNOWN_HEADER` |
| 14 | `of <piece>` elsewhere | wait for a pattern that needs it |

Implemented 2026-12-09, with the four narrower variants of docs/notation_open_questions_cost.md
(5: only one typed `next` passing 5 or more stitches; 8: a stitch name beside a group kind passes
either way of counting; 10b: a closing arc spans at most its chain count + 2; 10c: earlier-round work
keeps the exemption only when the round goes all the way round that round). Under decision 65
(text compiles to the same stitches forever) no answer makes text that compiled before an error:
1-C and 2-B are warnings (`W_COUNT_PLACE`, `W_SUFFIX_COUNT`) that keep the old reading, 6-B is a
warning (`W_COUNT_INCOMPLETE`), and 9-C counts either way (decision 69). The rules are in
spec/notation.md (2, 3.2, 3.3, 3.4, 3.6, 3.8, 3.10, 3.13, 3.15, 4, 4a), the tests in
app/src/core/notation/answers.test.ts, and the corpus check of the implementation at the end of the
cost document.

Independent audit 2 (docs/audit/2026-12-08-independent-audit-2.md, Section 1) reported several
behaviours as bugs. For the items below, the spec is silent or contradicts itself, or the code does
exactly what the spec says and the question is whether the spec is right. Nothing was changed for
these; each lists the options. Changing any of them changes how existing texts compile (or what
they report), so it needs a decision and a corpus check.

## 1. `2 sc in next 2 sts`: a count and a counted place together

Today: `perSlot = 2` in each of 2 slots, so 4 sc (2 in each stitch). Read as English, it could
also mean "work 2 sc across the next 2 sts", 1 in each, 2 in all. spec/notation.md 3.3 defines
`next N <unit>` and 3.1 defines `M st in <place>`, but not the two together.

- A. Keep it: M in each of the N places (4 sc). Say so in 3.3.
- B. M is the total; it must equal N (1 each), and any other M is `E_SYNTAX`.
- C. Make it `E_SYNTAX` ("write `2 sc in each of next 2 sts` or `sc in next 2 sts`").

## 2. `sc x3 in next st` and `sc in next st x3`

The EBNF does not allow a place after `stname x INT`, but the parser accepts both, with opposite
meanings: `sc x3 in next st` is 3 sc in one stitch (a count), `sc in next st x3` is 1 sc in each of
3 stitches (a repeat). Likewise `sc 2` is 1 in each of 2 stitches, while `sc 2 in next st` is 2 in
one.

- A. Write the accepted forms into the grammar, with the two meanings.
- B. Reject `stname x INT <place>` (`E_SYNTAX`: "write `3 sc in next st`").

## 3. A trailing group that reads as a count

`Rnd 2: ch 1, sc in next 2 sts, (2 sc, 2 dc).` The last bracket matches the count grammar, so it
is a count annotation (spec 2: "never a group"), and the round reports `E_COUNT_MISMATCH`.
`Rnd 2: ch 1, (2 sc).` is "the round has no instructions". The code follows the spec.

- A. Keep the rule. Improve the message when the count is the round's only item, or when it
  names stitches the round never makes ("did you mean a group? add its place: `(2 sc, 2 dc) in next st`").
- B. A bracket with stitch names but no number-only part is a group when the round would otherwise
  be empty.

## 4. A typed count in the middle of a round

`Rnd 2: sc in next 6 sts, (6 dc), join.` Only a bare count (`(6)`, `(6 sts)`) is `E_SYNTAX` in
mid-round (spec 2). `(6 dc)` is a valid group, "6 dc in the next stitch", so it compiles as
stitches. The audit read it as a misplaced count.

- A. Keep it (it is a group).
- B. A group made only of `N stname` parts with no place is `W_` (warning): "a count in the middle of
  a round? a group needs a place".

## 5. Typed stitch targets pass over other stitches silently (`6 sc in next dc`)

`Rnd 1: mr, 11 sc in ring, dc in ring, join.` / `Rnd 2: ch 1, 6 sc in next dc, join.` The 11 sc
are passed over, with no diagnostic. 3.3 says `next dc` passes over anything else, and `W_UNWORKED`
counts only the targets after the cursor.

- A. Keep it.
- B. Stitch targets passed over by a typed `next <stname>` (not spaces) count as unworked
  (`W_UNWORKED`) unless a `sk` names them.
- C. Warn when a typed `next` passes over more than one stitch.

## 6. Completeness of typed counts

`Rnd 1: mr, 6 sc in ring, 6 dc in ring, join. (6 sc)` passes. A typed part checks only its own
type. Nothing says the typed parts must add up to the round's stitches.

- A. Keep it: typed parts check only their own type.
- B. When every part names a stitch type (no bare `N` and no `sts`), their sum must equal the stitch
  count (`E_COUNT_MISMATCH`, "the count names 6 stitches but the round makes 12").

## 7. Units counted only as information: `(N ch)`, `(N sl st)`

`Foundation: ch 10. (99 ch)` gives only `I_COUNT_UNVERIFIED`. 3.8 does not list `ch` or `sl st`
as units.

- A. Keep it.
- B. Count them: chains made in the round (all, or not those in spaces?), and slip stitches made in
  the round (joins included?). Needs a definition.

## 8. Shells, v-stitches and plain stitch names in one count

`(4 dc, 2 v-sts)` fails, because `4 dc` counts the dc inside the v-stitches too (8). Some
patterns write the dc that stand alone; others write every dc.

- A. Keep it: a stitch name counts every node of the type.
- B. As done for decreases and post stitches on 2026-12-08: when the same count names a group
  kind (`shells`, `v-sts`), the stitch name leaves out the members of those groups.

## 9. A beginning cluster (`ch 4 (counts as leg), tr5tog`) and `cl` counts

The node has no `tag: "cluster"`, so `(6 cl)` counts 5 when the round's other clusters are
written `6-tr cl`. A plain `tr6tog in next st` (all legs in one place) has no cluster tag
either. The table in 3.1 ties the tag to the `cl` forms, but N8 says the beginning cluster is
"exactly like the cluster tr6tog it stands for".

- A. Keep it: only `cl` forms are clusters. Patterns write `(1 beg cl, 5 cl)` or `(6)`.
- B. Any decrease with all its legs in one place is a cluster (tagged). This changes graphs.
- C. Only a decrease begun by a chain that counts as a leg is tagged, when all its legs are in one
  place.

## 10. `W_UNWORKED` and the other end-of-round checks

All of these are current behaviour, and the spec is silent or describes it as it is:

- Unworked foundation chains (`Foundation: ch 20.` then a row that works 5) give no warning.
- Targets passed over before the cursor (by typed `next`) are never reported (see 5).
- `arcCoversTrailing`: a mid-round jump of k lets a closing `ch 1, join` cover up to k − 1
  trailing targets (4a "a closing chain arc may span a few trailing targets" does not bound it).
- Working one stitch of an earlier round (`of Rnd N`) turns `W_UNWORKED` off for the whole round
  below.
- One short row turns off the validator's `G_ANCHOR_ROUND` for every later row.

Options for each: keep it (and write it into 3.3 and 4a), or narrow it. For example: warn on
foundation chains not worked; let a closing arc cover at most its own chain count; suppress
`W_UNWORKED` only for the targets of the earlier round that was actually worked.

## 11. A stitch with no place after a chain worked from the hook, in mid-round

`Rnd 2: …, ch 5, sc in 2nd ch from hook, 3 sc, …`. `defaultUnit` takes the next chain only when
no stitch targets are left, so in mid-round `3 sc` goes back onto the round below. In
`Row 1` (no stitches below) it goes on along the chain. 3.3 states the rule as the code has it,
but a crocheter reads the mid-round line as "along the chain".

- A. Keep it. Patterns must write `sc in next 3 ch`.
- B. While a chain worked from the hook in this round has chains left (the chain cursor is open), a
  stitch without a place takes the next chain.

## 12. The height of a counting chain with extra chains (`tchHeight` in 3.4 against `n − m`)

3.4 (the filet first mesh) says the counting part of `ch 5 (counts as dc, ch 2)` is the `tch`
height of the stitch (tchHeight(dc) = 3). The compiler for `ch N (counts as S, ch m)` uses
`h = N − m` (compileChain), as 4a does. The two agree when N − m = tchHeight(S). For a chain such
as `ch 6 (counts as dc, ch 2)` they differ (4 against 3, plus one plain chain).

- A. `N − m` (code and 4a). Change the 3.4 wording.
- B. tchHeight(S). Any chains over that are plain chains (base). This changes graphs where they
  differ.

## 13. `(RS)` / `(WS)` after a round label when the palette has keys `RS` / `WS`

The lexer always reads `Rnd 3 (RS):` as the right side, never as a colour key, even when
`colors:` declares a key `RS`.

- A. Keep it, and forbid `RS` / `WS` as colour keys (`W_UNKNOWN_HEADER` on the `colors:` line).
- B. Prefer the palette when it has such a key.

## 14. Other places where `of <piece>` might be written

`between …`, `sk next st of Rnd 3 of Body`, `picot of`, `border:` and join items do not accept
`of Rnd N of <piece>` yet. The audit lists them. Each is a new form. They should be added only when a
pattern needs one.
