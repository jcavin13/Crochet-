# Audit 4, area C: silent wrong stitches (question 4)

Commit 1ba87e9, own worktree. Every finding below was run unless marked. Scripts and raw output are in `C/`. Text starts with `notation: 2` unless said. `R12` = `Rnd 1: mr, ch 1, 12 sc in ring, join. (12)`. Anchors are written `type@where`; `R1.sc3` = third node of round 1. Whether any of this looks right in yarn was not tested; "wrong" means "not what the text or the spec says".

## Findings

| id | sev | claim | how known | reproduction (all give **no diagnostics** unless stated) |
|---|---|---|---|---|
| C1 | high | In a group worked into several places, `same st` / `same sp` / a leg chain inside the body goes to the **last** place for every repetition. Same root cause as the known counted-`ch 3` bug, wider reach. | ran, p1/p3 | R12; `Rnd 2: ch 1, (sc, hdc in same st) in each of next 12 sts, join. (24)` |
| C2 | high | `last st` / `first st` mean this round's own stitch, so the normal row ending stacks a stitch on the one just made. Count still matches. | ran, p3 | 10-sc row; `Row 2: ch 3 (counts as dc), sk 1 st, dc in next 8 sts, dc in last st. (10)` |
| C3 | high | `next ch` returns to chains left over in a space already passed, **behind** the last stitch. | ran, p4/p6 | ch-3 mesh; `*sc in next sc, sk next ch, sc in next ch* x6, join. (12)` |
| C4 | high | After a written-out picot, a stitch with no place goes into the round's own leftover chain, even after an explicit `sk next 3 sts`. | ran, p6 | R12; `Rnd 2: ch 1, sc in same st, *ch 5, sl st in 3rd ch from hook, ch 2, sk next 3 sts, sc* x2, ch 5, sl st in 3rd ch from hook, ch 2, sk next 3 sts, join. (3)` |
| C5 | high | `ch 4 (counts as dc, ch 1), turn` does not turn that round; it turns the **next** one. Spec section 1 says a counting chain then `turn` turns that round. | ran, p1 | 6-sc round; `Rnd 2: ch 4 (counts as dc, ch 1), turn, *dc in next st, ch 1* x5, join. (6)` |
| C6 | high | The freeze check does not protect most of the notation. Compiler breaks that move `same st` or `next ch` pass it, the fixtures check and the notation tests. | ran, mutate* | see 4.3 |
| C7 | med | `cl over next 3 sts` / `3-dc cl over next 3 sts` makes three clusters, one in each stitch. `dc3tog over next 3 sts` makes one across three. | ran, p3 | R12; `Rnd 2: ch 1, *cl over next 3 sts, ch 3* x4, join.` gives 12 clusters, not 4 |
| C8 | med | `join with sl st in first ch` goes to the first chain of the **last** chain run, not of the round, and the round is not marked joined. (The lookup rule is documented in SPEC_NOTES 18; the silent result is not.) | ran, p1 | 6-sc round; `Rnd 2: ch 4 (counts as dc, ch 1), *dc in next st, ch 1* x5, join with sl st in first ch. (6)` |
| C9 | med | The usual mesh join, `join with sl st in 3rd ch of beg ch-4`, is refused with a misleading message about another piece: `"of it" but no side of another piece has been chosen — write "along side N of <piece>" first`. | ran, p2/p5 | any round ending that way |
| C10 | low | Small ones: a `*…* around` that runs zero times is silently dropped (`sc in each st around, *ch 3, sc in next st* around`); spec 3.4 (line 532) allows `ch 3 (counts as leg)` before a popcorn or puff, the compiler refuses it; `treble` in US terms is only "unknown stitch". | ran, p3/p4 | in p3/p4 |

### Detail

**C1.** Actual graph of the C1 text: `sc@R1.sc3, hdc@R1.sc2, sc@R1.sc4, hdc@R1.sc2, …`. All 12 hdc sit in one stitch. Also seen:
- `(2 dc, ch 1, 2 dc in same sp) in each of next 6 ch-2 sps`: the second half of every shell goes to space 6.
- `(sc, ch 3, sl st in same st) in each st around`: every picot is closed in one stitch.
- `(sl st, ch 3 (counts as leg), 2-dc cl, ch 3) in each of next 6 ch-2 sps`: first leg in space 6.

`… in next st` repeated with `*…* around` is right in the case tried (p3, A7). Cause: `compileGroup` in `compile.ts` (about line 3085) resolves all places first and leaves `lastUsed` on the last. Setting `this.cur.lastUsed = a` before each repetition was tried and restored. It changes only 2 of 463 built-in texts, `data/pixel/rect-c2c-hourglass-panel.cro` and `rect-c2c-nested-square.cro` (`mutate2.out`). The known issue names only the second. All 243 presets, the fixtures and 862 notation/graph tests stayed the same.

That line is **not a full fix**: in the same 2,500 fuzz cases the group differences fell from 191 to 122, not to 0 (`mutate3.out`). Those left were not sorted one by one. The ones looked at have a body that names its own `next` place, where taking all places first gives another order than `xN`. The spec does not settle that case.

**C2.** The last dc is `dc@W2.dc11`, the dc before it. The spec defines it so (3.3, 3.13), hence "misleading by design", but the reader gets no hint. The count matches because `sk 1` after a counted chain skips a second stitch: the chain already used the first. Same family:
- `ch 3 (counts as dc), dc in first st, 2 dc in each st around, join. (24)` puts the dc on top of its own turning chain.
- `sc in next 8 sts, 2 sc in last st` does draw `W_UNWORKED`, but the message does not say where the stitches went.

Two built-in texts use `in last dc` or `in first st` properly for a stitch that is not a slip stitch. In both, chains or picots come between. A warning only when the target is the node made immediately before would spare them, and decision 65 allows warnings.

**C3.** Round 3 gives `sc6, ch8, sc10, ch11, sc14, ch13, sc18, ch20, …`: after `sc14` it works back into `ch13`. The author meant the middle chain each time. `middle ch of next ch-3 sp` gives the right chains (p6). The same happens in rows and turned rounds, and with `dc in next dc, dc in next ch` over ch-2 filet (p6). `take()` clears the chain stack but not the chain cursor. Without the `sk`, `*sc in next sc, sc in next ch* x6` puts later stitches back into the first space's leftover chains (`p8.out`). Some versions do draw `W_UNWORKED`. Built-in texts: a rough scan of the 463 (two or more direction changes in a round) found none.

**C4.** Actual: `sc@R2.ch4`, `sc@R2.ch13`. With `sc in next st` it is right (`R1.sc6`, `R1.sc10`). SPEC_NOTES 6 documents placeless stitches running along a chain; the explicit `sk` just before says otherwise.

**C5.** Rnd 2 comes out unturned (`dc@R1.sc3, sc4, …`) and Rnd 3 turned. `ch 3 (counts as dc), turn, *ch 1, dc in next st*` is right (Rnd 2 turned). `ch 3 (counts as dc), ch 1, turn` fails the same way. Cause (read): the undo record is set only when the chain has no extra chains, `compile.ts` 2863. Both rounds run the wrong way round; counts agree.

## 4.1 Plausible text that compiles to the wrong graph
Yes: C1 to C5, C7, C8. C2 needs the author to write the most ordinary row ending there is.

**Differential run.** `fuzz.ts` writes one random body in up to 7 forms, compares whole graphs, then prints and re-parses.

| run | cases | base compiled | comparisons | differences |
|---|---|---|---|---|
| `fuzz.ts 1 4000` | 4000 | 1311 | 40950 | groups over several places: 299 cases per form; leading chain runs in repeats (below); print: 0 |
| `fuzz2.ts 77 9000` (no `same`, `next`, counted chain in group bodies) | 9000 | 2302 | 64012 | 14 cases per form in groups, 14 for `(2 v-st), (2 v-st)` where a final bracket is a count (documented); print: 0 |

- Of the 14 group cases one was opened: a nested group with its own `next sp`, the unsettled case above.
- A leading `*ch 3* x2` is a chain space while `ch 3, ch 3` is a turning chain. That only arises when a round opens with bare chains in a repeat. It is not ranked.

**Checked, nothing found:** `*…* xN`, `N times`, `rep from * N more times`, `[ ]`, nested x1 against written out (outside leading chains); print then re-parse in US and UK; 214 more print round trips of the hand-written probes, 3.17 included; notation 1 to 2 on 107 probe texts (same graph); decreases across repeats; joins and `turn` after a join; colours in repeats and groups; ch-1-space wording. The validator reported no errors on any written-out fuzz text that compiled.

**Error recovery:** no error was seen to disappear. A round after a faulty one can hide its own mismatch until the first is fixed (documented cascade guard).

## 4.2 Section 3.17
18 attacks (p4, `317-*`): label on a range with `drop`, cord taken up in a repeat or group, cord never dropped, knot after a counted, uncounted or missing chain, knot then `from hook`, `same sp` after `working over`, `(N wraps)` before a count, rows, odd spellings. **No silent wrong graph found.** Weak spot (low): `sc2tog (1 leg working over next ch-2 sp, …)` is refused with three errors, two of them noise ("empty repeat", "unknown stitch leg").

## 4.3 Is the freeze check strong enough for decision 65?
**No.** It is sound for what it covers: 243 preset texts, whole graph plus warning codes, and it runs in CI through the tripwire tests. But decision 65 promises this for any text.

- **Coverage** (`features.out`, text search over the 243 presets). Zero presets use UK terms, `same st/sp` inside a group, a counted chain then `turn`, `counts as leg`, `last st`, written `first st`, `rep from *`, `*…* around`, clones knots, `working over`, a cord label or a drop loop. All 243 are notation 2, so notation 1 has no frozen text here.
- **Deliberate breaks**, each restored afterwards. The first two were confirmed to change the graph of a probe text (`mutate4.out`); a fifth break in `mutate2.out` (`2nd last st`) turned out to change nothing and is not counted:

| break in compile.ts | built-in texts changed (463) | freeze check | fixtures check | tests |
|---|---|---|---|---|
| `same st` after a group = its first place | 0 | passes | passes | 862 of 862 pass (notation + graph) |
| chains of a space walked the wrong way in a turned round | 0 | passes | passes | 862 of 862 pass |
| `next ch` starts at the second chain of a 3+ space | 1 (`vintage-priscilla-star-mesh-doily-5.cro`) | passes | passes | 641 of 641 pass (notation only) |
| `ch 3 (counts as dc), turn` not re-based | not measured | passes | not run | 2 fail: caught |
| `last st` = first stitch of the round | not measured | passes | not run | 7 fail: caught |

  The third row is the important one: a corpus pattern changes its stitches and none of these checks says so. Tests in other folders were not run, so one of them might.
- `app/scripts/notation-identity.ts` would see that change, but it is run by hand, has no committed baseline, and neither CI workflow calls it (read).
- `compiled.json` can be edited by hand, or an entry deleted and re-recorded by a run without `--check`; nothing flags that but review (read, `presets-freeze.ts`).

**Smallest fix:** commit fingerprints for all 463 `.cro` texts, plus one short text per notation rule (UK, notation 1 and 3.17 included), and check them in the same test.

## Commands
From `app/`: `npx tsx C/p1.ts` … `p6.ts` (graphs in `p*.out`), `npx tsx C/fuzz.ts 1 4000`, `npx tsx C/fuzz2.ts 77 9000`, `npx tsx C/scan.ts`, `npx tsx C/features.ts`, `npx tsx C/n2.ts`, `python3 C/mutate.py`, `mutate2.py`, `mutate3.py`, `mutate4.py` (these edit and restore `compile.ts`; `git status` was clean after each). Unbroken baseline: freeze check "243 presets match", tests "862 passed (862)".

## Not looked at
Projects (joins between pieces), borders and corners, corner-to-corner beyond C1, short rows, other-side-of-chain and drop loops beyond reading the spec; the project-wide test suite; earlier rounds only inside the fuzzer. The fuzzer compares forms with each other, so an error shared by every form would not show; only the hand-read probes cover that.
