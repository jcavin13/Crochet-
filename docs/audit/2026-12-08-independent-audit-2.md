# Independent Technical Audit 2: Crochet Tools

**Scope:** `crochet-audit-package-2.zip` (`00_AUDIT2_BRIEF.md` through `07_changes_since_audit1.md` and `sheets/2026-12-08-*.jpg`)  
**Date:** 2026-12-08  
**Citation convention:** Repo paths (`app/src/...`, `lab/...`, `spec/...`, `docs/...`) plus package line numbers (`02_notation_compiler.md:L...`) so this report can be committed directly into `docs/audit/`.

---

## Executive Summary

Your response to Audit 1 (`01_response_to_audit1.md`) was unusually disciplined: every confirmed defect got a failing test first, the navigation redesign (`sheets/2026-12-08-ui-nav.jpg`) is a genuine leap forward, and refusing to tune away the honest 3.0 mm sphere deviation in `realiseCounts` is exactly the right scientific instinct.

The new subsystems opened in Audit 2, however, reveal **one overarching architectural bottleneck** that explains most of the bugs across the codebase: **complexity accrued by patching forward without retiring old contracts.**

1. **The notation compiler (`02_notation_compiler.md`) is the single highest-leverage risk.** It is remarkably ambitious and handles real vintage crochet idioms well, but its 3,026-line `compile.ts` + 42-field `RoundState` + 8 divergent AST walkers now exhibit the exact failure mode you fear most: **silent wrong-cursor and silent wrong-graph bugs** (including `notation: 2` rotating a *row* after a written-out picot, `ch 3 (counts as dc), turn` failing to turn the current round, `markJoins` stamping `joinAt` onto every stitch of a `Piece.worksInto` skirt so `pieceGraph` drops it, and `*…* around` on the previous global round producing zero stitches).
2. **The seed-compatibility rule ("byte-identical forever for every random seed") is actively rotting the rest of the repo.** It keeps 6 generator engines × 6 doily versions × 4 mandala versions alive, leaves `predict.ts` stuck on flatness v0.3 while the UI runs v0.4.3/v0.4.4, keeps `v0.4.4` opt-in, fills `audit044.test.ts` with assertions pinning 5 known bugs, and fills `mainidentity.test.ts` with 32 SHA-256 pins that test zero correctness properties.
3. **The Python lab (`06_lab.md`) is not an independent reference** — it is a line-for-line bidirectional port of the TypeScript engine (down to `_js_round(x) = math.floor(x + 0.5)` and copied compiler bugs). Worse, the **in-progress Audit-1 physics patch already visible in `lab/src/crolab/blocking.py` (`bar_strain` / `judged_strain` / `need_round`) contains three serious bugs** that still let crumpled open-lace rounds pass as `0.0` strain — catch these before merging the physics addendum!
4. **The chart engine (`04_chart.md`) and generative designers (`05_generators.md`) are salvageable without rewrites**, provided you fix their structural root causes: stitch-accurate `sc` room + arc-capacity loop spreading in `layout.ts`; construction-time radius budgeting + unified v0.4.x prediction + axis-aware vintage motifs in `generate/`.

---

## Response to `01_response_to_audit1.md` ("Where we disagree, or would like a second look")

1. **Bespoke layout rules vs. missing bending:** *You are right on the distinction.* Radial spines, leaf outlines, and mitred corners encode **blocking/pinning geometry** (target boundary conditions chosen by a crocheter), which an isotropic bending energy cannot invent on its own. Our critique in Audit 1 was aimed specifically at layout rules that mask *instabilities* (e.g. placing petals/ruffles/shells in prescribed planar arrangements before testing whether they buckle). Keep geometric pinning targets; let a real bending term test whether a pinned or free piece actually wants to buckle out of the plane.
2. **"Tautological" on solid rounds vs. open lace:** *Fair pushback — accepted with one urgent caveat.* On solid rounds (stitch-top to stitch-top course springs), `blockFlat` genuinely rejects overcrowded rounds without any layout rule knowing about them; "tautological" was overbroad there and applies strictly to open-lace rounds. **Urgent caveat:** in `06_lab.md` (`blocking.py:L3180-3201`), the new `bar_strain` / `judged_strain` patch *re-introduces* a blindness loophole on open lace (see Section 6 below). Fix it before finishing the physics addendum.

---

## Section 1: Notation and Compiler (`02_notation_compiler.md`)

### Three Most Serious Problems

1. **`Piece.worksInto` is silently corrupted by `markJoins` and `deriveJoins` in `app/src/core/project/compile.ts` (`L11251-11253`, `L11320-11380`), and `*…* around` into the preceding global round makes 0 stitches (`app/src/core/graph/compile.ts:reqRemaining`, `L9046-9051`).**
   - `markJoins` defines a join node as *any* node whose anchors all lie outside `P.id` — without checking `n.type === 'slst'` or excluding `worksInto`. Every `sc` in `piece Skirt` Rnd 1 (`sc in flo of each st of Rnd 11 of Body`) is stamped `joinAt: 'stitch'`, which `spec/project.md:L1405-1409` reserves exclusively for JAYG slip stitches and which `pieceGraph()` drops or turns into chains!
   - If `Skirt` works into `Body`'s *last* round, `deriveJoins` fabricates a bogus `method: 'as you go'` side join and locks `joinedSet`.
   - When `Body` Rnd 1 (global 0) is followed immediately by `Skirt` Rnd 1 (global 1) written `*sc in flo of next st of Rnd 1 of Body* around`, `reqRemaining` checks `if (idx !== c.index - 1)` (`0 !== 0` → `false`), falls through to `Skirt`'s empty `c.targets`, and exits with **0 stitches**.
2. **Silent wrong-cursor corruption in `notation: 2` and turn handling (`app/src/core/graph/compile.ts:compileRound`, `L6977-6978`, `L6999-7003`, `L7064-7066`, `compileTurn`, `L7696-7706`).**
   - `L7064-7066` sets `R.joined = true` on **any** round *or row* ending in `slst` anchored into a counting stitch of its own round — including the spec-endorsed written-out picot `ch 3, sl st in top of last dc` (`spec/notation.md:L1051-1052`). On `Row 2` under `notation: 2`, `joinEntry` (`L6977`) does not exclude `kind === 'row'`, silently rotating the first stitch of `Row 2` to the far end of `Row 1`.
   - `ch 3 (counts as dc), turn` sets `c.madeStitch = true` and `c.cursor = 1` before `compileTurn` (`L7696`), so the round is **not turned** and the turn silently leaks into the *next* round.
   - `ch 1, turn` after an unjoined loop-opened round (N7) activates `c.hookJoin = true` (`L6999`) before `compileTurn` (`L7700`), leaving the wrong stitch pinned at the end of the reversed target list.
3. **Silent target skipping, unit-blind `same`, and broken `between` / `withCursor` (`app/src/core/graph/compile.ts:take`, `L7744-7776`, `resolve`, `L7956-7970`, `between`, `L8085-8130`, `withCursor`, `L8299-8321`).**
   - `take()` skips unlimited intervening stitches/spaces of other types without populating `c.passedOver` (outside borders) and without warning.
   - `same st` / `same sp` completely ignores its unit when `c.lastUsed` is set (`dc in same sp` after an `sc` silently anchors into the `sc`).
   - `withCursor` manually saves/restores 13 of 42 `RoundState` fields, omitting `hookJoin`, `joinLast`, `workedPicot`, `workedSlst`, `workedRing`, and `workedKnot` — leaking earlier-round state into the primary round.

### Direct Answers to Numbered Questions

#### 1.1 Is the grammar in `spec/notation.md` unambiguous? Concrete counterexamples & parser drift
**No.** There are multiple texts with two defensible readings and concrete spec-vs-parser divergences:

1. **`M st in next N sts` (`compile.ts:compileStitch`, `L8551, L8563`; `spec/notation.md:L232-236`):**
   - `2 sc in next 2 sts` reads naturally in English as "work 2 sc across the next 2 sts (1 each = 2)", yet compiles as `perSlot = 2` across 2 slots = **4 sc** (2 in each). The spec never defines `M` + `next N` together.
2. **`sc x3 in next st` vs `sc in next st x3` (`parser.ts:parseStitch`, `L4580-4584, L4636-4639`; `spec/notation.md:L137-139`):**
   - The EBNF forbids a target after `stname x INT`, yet `parseStitch` accepts both with opposite meanings: `sc x3 in next st` makes **3 sc in one stitch** (`count = 3`), while `sc in next st x3` makes **1 sc in each of 3 stitches** (`times = 3`). Likewise `sc 2` = 1 in each of 2 sts, whereas `sc 2 in next st` = 2 in 1 st.
3. **Trailing group stolen as a count annotation (`parser.ts:extractCountBody`, `L3710-3757`):**
   ```cro
   Rnd 1: mr, 6 sc in ring. (6)
   Rnd 2: ch 1, sc in next 2 sts, (2 sc, 2 dc).
   ```
   `(2 sc, 2 dc)` contains no `NOT_COUNT_WORDS` (`L3549`), so `extractCountBody` steals it as a count annotation (`E_COUNT_MISMATCH: makes 2 sc, 0 dc`) rather than a stitch group. `Rnd 2: ch 1, (2 sc).` fails with `E_SYNTAX: the round has no instructions`.
4. **Mid-round typed count silently compiles as stitches (`parser.ts:parseGroup`, `L5250-5266`):**
   - `L5259` only rejects mid-round counts whose parts are all `unit.kind === 'st'`. `Rnd 2: sc in next 6 sts, (6 dc), join.` silently adds **6 extra `dc` stitches** instead of raising `E_SYNTAX` (contradicting `spec/notation.md:L190-193`).
5. **`readName()` swallows trailing `around`/`across`/`xN` after `of <piece>` (`parser.ts:L3982-3993, L4752-4763`):**
   ```cro
   Rnd 1: sc in flo of each st of Rnd 3 of Body around.
   Rnd 1: sc in next st of Rnd 3 of Body x6.
   ```
   `readName()` reads until punctuation or `rep from`, so it returns piece names `"Body around"` and `"Body x 6"` → `E_UNKNOWN_PIECE` (making `L4761`'s `tryExtent()` unreachable when `of <piece>` is present).
6. **Additional parser/lexer/printer drift:**
   - `lexer.ts:L3018-3022`: strips lowercase `a` (`change to a` fails, violating case-insensitive palette keys `notation.md:L779`) and strips uppercase `A` after `of` (`along side 1 of A` / `of Rnd 1 of A` fail, violating `project.md:L1513`). `L3066` strips `(RS)`/`(WS)` even if declared as colour keys.
   - `parser.ts:L4992-5003`: `first ch of next ch-5 sp` fails (`1st ch of next ch-5 sp` works, because `first` never calls `tryChainOf`).
   - `parser.ts:L4733`: `sc in blo` shorthand checks `isSep(peek())` (`,` `;` `.`) instead of `isStopper`, so `*sc in blo* x6` or `(sc in blo, dc in flo)` fails to parse.
   - `parser.ts:L4487-4492, L4560`: `2 knots` / `2 solomon's knots` and `knot st (10.5 mm)` are rejected despite `spec/notation.md:L140, L142, L1190`.
   - `parser.ts:L3683-3708` vs `L3915-3922`: `fasten off and weave in ends` fails before a count annotation (`. (6)`).
   - `parser.ts:L4282`: `sk 0` / `sk 0 sts` accepted as a silent no-op. `L4576-4577`: `ch-4 picot 5` silently overwrites `chains: 4` with `5`.
   - `printer.ts:L5485-5495`: drops `r.fastenAfter` on round-trip (`Rnds 2-3: ...\nFasten off.`). `L5511`: strips `1 leg` in leg lists, emitting `dc2tog (around next st, around next st)` which fails to re-parse (`startsLegList`, `L4650-4651` only accepts `in`/`into` and ordinals, missing `around`/`on`/`over`/`first`).

#### 1.2 Where can the cursor silently land on the wrong stitch/space/round?
1. **Written-out picot at end of row/spiral (`compile.ts:L7064-7066, L6977-6978`):**
   ```cro
   notation: 2
   Row 1: ch 5, dc in 4th ch from hook, dc in next ch, ch 3, sl st in top of last dc. (2)
   Row 2: ch 1, sc in each st across. (2)
   ```
   `Row 1` gets `joined = true`; `Row 2` silently rotates `dc1` to the end and starts on `dc0`.
2. **`ch 3 (counts as dc), turn` (`compile.ts:L7696-7706`):** `Rnd 2` walks forwards; `Rnd 3` is silently reversed.
3. **`notation: 2` + `ch 1, turn` after N7 loop-opened unjoined round (`compile.ts:L6999-7003, L7700`):** `sc in next st` skips the last stitch and lands on the penultimate stitch.
4. **Typed stitch / space forward scan (`compile.ts:take`, `L7744-7776`):**
   ```cro
   Rnd 1: mr, 11 sc in ring, dc in ring, join. (12)
   Rnd 2: ch 1, 6 sc in next dc, join. (6)
   ```
   Silently skips all 11 `sc` with 0 errors and 0 warnings.
5. **Active petal chain spine abandoned mid-round (`compile.ts:defaultUnit`, `L7808-7812`):**
   - `ch 5, sc in 2nd ch from hook, 3 sc`: in `Row 1` (`remaining(st) === 0`), `3 sc` works the 3 remaining chains; mid-round in `Rnd 2` (`remaining(st) > 0`), `defaultUnit` returns `{ kind: 'st' }`, silently jumping off the chain spine onto Rnd 1's stitches and wiping `chainStack` (`L7772`)!
6. **`same st` / `same sp` ignoring unit (`compile.ts:L7956-7970, L7620-7623`):** silently re-anchors into whatever `c.lastUsed` was (even wrong kind, wrong space length, or a stitch in the *current* round after `sl st in top of last dc`).
7. **`between same st and next st` (`compile.ts:L8085-8130`):** pairs `c.lastUsed` with `c.targets[c.cursor]` without checking adjacency or same round — after a skip (`sc in next st, sk next st, dc between same st and next st`) or earlier-round ref, emits a corrupt non-adjacent/cross-round anchor with zero compiler errors (only caught if `validateGraph` runs).
8. **`roundOf` self-reference resolution (`compile.ts:L8266-8274`):** after `Row 1, Row 2, Rnd 1, Rnd 2`, writing `Rnd 2: sc in next st of Rnd 2` matches `Row 2` before checking `self`, silently anchoring into `Row 2`.
9. **`compileOtherSide` (`L7923-7933`) & `otherSideCursor` (`L8161-8162`):** `c.chainsWorked` pools chains from *all* runs in the round (so a second chain run walks back into an earlier run's chains); cross-piece `otherSideCursor` flips direction based on turns in unrelated intervening pieces.
10. **Mid-round ring at start of row (`compile.ts:compileRingJoin`, `L8895, L8909`):** `Row 2: ch 8, sl st in 8th ch from hook to form ring, 10 sc in ring just made, ...` omits `sp.mid = true` when `fromHook === len && run.nodes[0] === c.start`, so Row 3 walks through all 10 cover stitches instead of passing over them (`targets.ts:L9798`).
11. **Dropped modifiers still present (same bug class you just fixed for groups):**
    - `compileLegs` (`L8607-8630`): drops `l.target.loop` (`dc2tog (in flo of next st, in flo of next st)`).
    - `compileJoin` (`L8865-8878`): drops `it.target.loop` (`join with sl st in blo of first st`, `drop loop through flo of last dc`).
    - `parseTarget` (`L4725-4728`): strips `"post of"` (`dc around post of next dc` compiles as ordinary both-loops `dc`).
    - `compileStitch` (`L8524-8525`): silently drops `flo`/`blo` on `fpdc in blo of next st`.
    - `itemsUseUnit` (`L9236-9248`): ignores `it.legs`, so leg lists targeting picots/slsts/knots fail with `E_NO_TARGET`.

#### 1.3 Stitch-count checking: false passes and false failures
- **Unworkable / broken patterns that PASS cleanly:**
  1. **Partial typed counts (`compile.ts:checkCount`, `L7318, L7358`):** `Rnd 1: mr, 6 sc in ring, 6 dc in ring, join. (6 sc)` passes with 0 errors/warnings — typed parts are never required to account for `R.stitchCount`.
  2. **Unverified `(N ch)` and `(N sl st)` (`L7314`):** `Foundation: ch 10. (99 ch)` emits only `I_COUNT_UNVERIFIED`.
  3. **Unworked foundation chains (`L7178-7243`):** `Foundation: ch 20. / Row 1: sc in 2nd ch from hook, sc in next 4 ch. (5)` produces 0 warnings despite 14 unworked chains.
  4. **Skipped targets before the cursor (`L7192`):** any targets bypassed by `next <stname>` / `next ch-N sp` are invisible to `checkUnworked`.
  5. **Inflated closing-arc span (`arcCoversTrailing`, `L7282-7291`):** a single mid-round jump of `k` lets a trailing `ch 1, join` mask up to `k - 1` unworked trailing targets regardless of chain length.
  6. **Broad suppression:** working 1 stitch of an earlier round sets `usedEarlier` (`L7186`) and disables `W_UNWORKED` for the entire previous round; a single `short` row disables `G_ANCHOR_ROUND` for all subsequent rows (`validate.ts:L10753`); `validate.ts:L10729-10733` skips `part`/`between` validation on cross-piece anchors and never validates `Piece.worksInto`.
- **Valid crochet patterns that FAIL `E_COUNT_MISMATCH`:**
  1. **Roll stitches double-counted as `hdc` (`compile.ts:L7317` vs `targets.ts:L9866`):** `Rnd 1: mr, 4 hdc in ring, 4 roll st in ring, join. (4 hdc, 4 roll sts)` fails claiming `8 hdc` (`L7317` forgot `&& x.tag !== 'roll'`).
  2. **Typed counts with decreases, post stitches, or `v-st`/`shell` (`parser.ts:L3759-3787`, `compile.ts:L7317, L7336`):**
     - `(6 sc, 3 sc2tog)` fails claiming `9 sc` (`sc2tog` counted as `sc` and reported unverified).
     - `(6 dc, 6 fpdc)` fails claiming `12 dc`.
     - `(4 dc, 2 v-sts)` fails claiming `8 dc` (counts the `dc`s inside `v-st`).
  3. **Beginning cluster `ch 4 (counts as leg), tr5tog` (`compile.ts:L8627, L8689`):** emits a `tog` without `tag: 'cluster'`, so `(6 cl)` fails saying `5 cl`.
  4. **Written-out picots (`ch 3, sl st in top of last dc`):** fail `(N picots)` and inflate `(M ch-3 sps)`.

#### 1.4 `compile.ts` (~3,030 lines): is decomposition necessary or cosmetic?
**Necessary before adding more features — not cosmetic.** Three active bug families in this audit come directly from its structure:
- `withCursor` (`L8299-8321`) manually swaps 13 fields on a 42-field mutable `RoundState` and already dropped 6 fields (Bug 1.2).
- **8 hand-rolled recursive AST walkers** (`scanReverse`, `slipChainRuns`, `itemsUseFromHook`, `itemsUsePicots`, `itemsUseRings`, `itemsUseKnots`, `itemsUseSlsts`, `itemsUseUnit`, plus `requests` and `project/compile.ts:usesJoins`) already disagree on `legs`, `join`, `skip`, and `knot`.
- Re-entrant JAYG `JoinPlan` AST compilation inside `pushNode` (`L7368-7436`) couples low-level node emission to high-level item compilation.

**Recommended 6-module split:**
1. `core/notation/walk.ts` — one generic AST visitor replacing all 8+ ad-hoc walkers.
2. `core/graph/cursor.ts` — standalone `TargetCursor` class instantiated identically for primary, earlier-round, and side cursors (deletes `withCursor` completely).
3. `core/graph/chains.ts` — `ChainRunManager` (`openRun`, `fromHook`, `otherSide`, `compileChain`, `compileRingJoin`).
4. `core/graph/emitter.ts` — `GraphEmitter` with an explicit middleware hook for JAYG `JoinPlan` instead of re-entrant `pushNode`.
5. `core/graph/checks.ts` — pure post-round checks (`checkNumbering`, `checkReverse`, `checkCount`, `checkUnworked`, `finishShortRow`).
6. `core/graph/compile.ts` — ~350-line round/item/repeat orchestrator.

#### 1.5 Is `Piece.worksInto` sound, or will it break under seams, appliqué, and JAYG?
**The graph representation is sound; the current project-compiler implementation is not.**
- **What is sound:** Global node IDs + cross-piece anchors `{ node, loop }` + `Piece.worksInto` metadata is the right model for skirts, brims, cuffs, surface-crochet edgings, and appliqué sewn/crocheted onto a face. It avoids duplicating nodes or inventing fake side indices where no polygon side exists.
- **Why it currently fails to compose:**
  1. `project/compile.ts:usesJoins` (`L10883-10893`) conflates `worksInto` with explicit JAYG joins (`contextual = true`), which **forbids** a `worksInto` piece from also using `joining …` (`L11141`, with a wrong error blaming `"along side …"`), runs `markJoins` (corrupting every `sc` with `joinAt: 'stitch'`), and runs `deriveJoins` (fabricating fake side joins if targeting another piece's last round).
  2. `assembly:` silently skips contextual pieces (`L10991`), and `border:` fails with `E_NO_ASSEMBLY` because `worksInto` pieces aren't side-joined.
  3. `of <piece>` is missing from `between`, `skip`, `picotOf`, `border:`, and `usesJoins` (`JoinItem`), broken by `readName()` eating `around`/`xN`, and broken on `rsc` (crab stitch) because `otherPiece = true` suppresses reversal (`L8288`).
  4. **Missing seam/appliqué semantics:** `Piece.worksInto` currently has no notion of *attachment role* (`surface` / `free-loop` / `edge-pickup` / `appliqué`) and never checks whether a referenced `flo`/`blo` loop is still free (a real error when a user accidentally marks two ridges on the same round). Split `contextual` into **three orthogonal flags** (`hasExplicitJoins`, `hasWorksInto`, `hasDynamicRef`), restrict `markJoins`/`deriveJoins` strictly to JAYG `slst` joins, and validate `worksInto` in `validateGraph`.

### What to Change First (Section 1)
1. Fix `markJoins` (`n.type === 'slst'` + exclude `worksInto`), separate `hasWorksInto` from `hasExplicitJoins` in `project/compile.ts`, and fix `reqRemaining` (`L9049`) + `readName()` stopping on extent/`xN` tokens.
2. Fix `R.joined` (`L7064-7066` — never true for `kind === 'row'` or written-out picots), `compileTurn` (`L7696`), and N7 + `ch 1, turn` (`L6999`).
3. Extract `walk.ts` and `TargetCursor` (`cursor.ts`) to eliminate `withCursor` and the divergent walker bugs before adding any further 3.16 notation syntax.

### Spec-vs-Code Contradictions (Section 1)
| Spec citation | Code citation | Contradiction |
|---|---|---|
| `spec/project.md:L1405` (`joinAt` only on JAYG `slst`) | `project/compile.ts:L11320-11335` | `markJoins` stamps `joinAt` on every `worksInto` stitch (`sc`, `dc`, etc.). |
| `spec/notation.md:L909` (`of Rnd N of <piece>` with `each … around`, `between`) | `parser.ts:L3982, L4855, L4293, L4942`; `compile.ts:L9049` | `readName()` eats `around`/`xN`; `between`/`sk`/`picotOf` reject `of <piece>`; `*…* around` makes 0 sts on previous global round. |
| `spec/notation.md:L1051-1052` (`ch 3, sl st in top of last dc` is a picot) | `compile.ts:L7064-7066, L6977` | Sets `R.joined = true`, silently rotating the next row/round in `notation: 2`. |
| `spec/notation.md:L98-100` (`turn` after starting ch turns this round) | `compile.ts:L7696-7706` | `ch 3 (counts as dc), turn` does not turn this round; leaks to next round. |
| `spec/notation.md:L471` (N7 excludes turned rounds) | `compile.ts:L6999, L7700` | `ch 1, turn` enables N7 `hookJoin` and mis-orders the reversed list. |
| `spec/notation.md:L1206-1207` (`roll` not `hdc`, counted as `roll sts`) | `compile.ts:L7317` | `checkCount` counts `roll` as `hdc`, failing `(4 hdc, 4 roll sts)`. |
| `spec/notation.md:L190-193` (mid-round count is `E_SYNTAX`) | `parser.ts:L5259` | Mid-round `(6 dc)` compiles 6 extra `dc` stitches. |
| `spec/notation.md:L140, L142, L1190` (`knot` float length & plural `knots`) | `parser.ts:L4487-4492, L4560` | Rejects `2 knots`, `2 solomon's knots`, and `knot st (10.5 mm)`. |
| `spec/notation.md:L158` (`fasten off and weave in ends`) | `parser.ts:L3683-3708, L3915-3922` | Fails anywhere except end of round without trailing count. |
| `spec/notation.md:L779, L763`; `project.md:L1513` (case-insensitive keys, `RS`/`WS`, piece `A`) | `lexer.ts:L3018-3022, L3066` | Drops `a`, drops `A` after `of`, strips `(RS)`/`(WS)` without checking palette. |
| `spec/notation.md:L519` (`fromHook` ring is always `mid: true`) | `compile.ts:L8895, L8909` | Ring at start of row omits `mid: true`. |
| `spec/notation.md:L188, L883` (`first ch of next ch-5 sp`) | `parser.ts:L4992-5003` | Fails (`tryChainOf` only called for ordinals). |
| `spec/notation.md:L59, L92, L634` (headers first; backwards ranges; leg-list preps) | `parser.ts:L3324, L4650`; `compile.ts:L6891` | Headers split wrapped lines; `Rows 6-2 (even):` passes; `startsLegList` drops `around`/`on`/`over`/`first`. |
| `spec/notation.md:L435-437` vs `L1342` | `compile.ts:L8760` | Internal spec contradiction: §3.4 says `tchHeight(S)` turning chains; §4a & code use `n - m`. |

---

## Section 2: Tests (`03_tests.md`)

### Three Most Serious Problems

1. **False safety from weak assertions and pure hash locks (`app/src/core/generate/mainidentity.test.ts`, `app/src/core/sim/blocking.test.ts`, `app/src/core/flatness/audit044.test.ts`).**
   - `mainidentity.test.ts` (`03_tests.md:L1605-1744`): 32 of 33 blocks are 16-hex SHA-256 hashes over generated strings with **zero behavioural assertions** (doesn't check flatness, symmetry, or even compilability).
   - `blocking.test.ts` (`03_tests.md:L2610-2760`): **29 assertions** across corpus/preset suites only check `expect(r.verdict).not.toBe('will not block flat')` (`L2676, L2698, L2705, L2711, L2717`) — which silently passes on `'not judged'` (the new bailout verdict!) and on `'firm pinning'`.
   - `audit044.test.ts` (`03_tests.md:L881-1045`): ~25 % of assertions actively **pin 5 known v0.4.3 bugs** as required default behaviour (`L897, L926, L948, L967, L999`).
2. **CI and deploy workflow drift & blind spots (`.github/workflows/ci.yml` & `pages.yml`, `03_tests.md:L78-165`).**
   - `ci.yml:L114-116` **omits `blocking_refs --check`**, contradicting both `03_tests.md:L36` and `lab/SPEC_NOTES.md:L718`.
   - `pages.yml:L149-151` deploys directly to GitHub Pages **without running `npm run typecheck`, without `fixtures --check`, without waiting for the `lab` job**, and runs unsharded `npm test` on a single runner (`timeout-minutes: 60`) even though `ci.yml` had to 4-shard it.
   - `blocking.test.ts:L2626` uses `new URL(..., import.meta.url).pathname` (breaks on Windows paths with leading `/C:/...`); `blocking.test.ts:L2687` and `layout.test.ts:L2058` silently `return` if a corpus `.cro` fails to compile; `sim.test.ts:L2422` still asserts raw wall-clock `expect(r.ms).toBeLessThan(15000)`.
3. **The 300-case amigurumi property test never compiles its output (`app/src/core/amigurumi/audit.test.ts:L1367-1396`), and UI/feature tests are extremely thin (`03_tests.md:L18-30`).**
   - `audit.test.ts` checks `res.rounds` step ratios on 300 random designs, but **never calls `compilePattern(res.text)` or `validateGraph()`** on the emitted `.cro` text (and never tests the new `parts.ts` skirt/brim output through `compileProject`!).
   - Feature/UI modules have only 3–10 tests each (`amigurumi` 7, `blanket` 10, `edging` 7, `motifs` 3, `counter` 6) vs. ~1,000+ in core generators/notation.

### Direct Answers to Numbered Questions

#### 2.1 What fraction of the sampled tests are behavioural specs vs. pinning?
Across the 11 sampled files in `03_tests.md`, the test suite is **better than typical AI-generated tests**, with genuine behavioural specs in the compiler, chart, and Audit-1 fix suites — **roughly 70–75 % real behavioural specifications and 25–30 % output/golden/bug pinning** by test-case weight (much worse by covered-pattern volume, where SHA-256 hashes dominate):

| File | Behavioural | Pinning | Assessment |
|---|---:|---:|---|
| `review8.test.ts` | ~100 % | 0 % | Strong behavioural spec (notation 2, joins, borders). |
| `compile.test.ts` | ~95 % | ~5 % | Solid graph/cursor/diagnostic assertions. |
| `layout.test.ts` | ~93 % | ~7 % | Good geometric invariants; 1 silent `return` on compile failure (`L2058`). |
| `n10.test.ts` | ~85–90 % | ~10–15 % | Good feature specs for 3.15 constructs. |
| `amigurumi/audit.test.ts` | ~85–90 % | ~10–15 % | Real regression specs; 300-case fuzz misses `compilePattern(res.text)`. |
| `round3.test.ts` | ~85 % | ~15 % | Mostly behavioural with a few exact-count snapshots. |
| `flatness/audit044.test.ts` | ~75 % | ~25 % | 75 % real v0.4.4 specs; 25 % actively pin v0.4.3 bugs. |
| `blocking.test.ts` | ~75 % | ~25 % | 29 tests only assert `.not.toBe('will not block flat')` (passes `'not judged'`). |
| `loops.test.ts` | ~70 % | ~30 % | 2 monolithic SHA-256 hashes over 864 texts + prose pins. |
| `sim.test.ts` | ~60 % | ~40 % | Mixed physical checks + `*.lab.json` parity + flaky `r.ms < 15000`. |
| `mainidentity.test.ts` | ~0 % | ~100 % | 32/33 blocks are pure 16-hex SHA-256 locks. |

#### 2.2 Are the golden/hash tests doing harm?
**Yes — demonstrably.**
1. They convert every intentional bug fix into a version fork (`engine: 5 → 6`, `v0.4.3 → v0.4.4`, `randomMandalaV4`).
2. They give **false confidence** during refactoring and mutation testing (any tiny formatting or ordering change breaks 32 hashes immediately, while semantic bugs in untested branches pass untouched).
3. They lock in **uncompilable or suboptimal outputs**: when a real bug is fixed (like closing 12-dc ends in 80/864 amigurumi designs), the agent has to manually rewrite the SHA-256 hash (`loops.test.ts`), turning the hash into pure ceremony rather than a meaningful oracle.

#### 2.3 Mutation audit: where to start and what kill rate should worry you?
- **Start with:**
  1. `app/src/core/sim/blockflat.ts`, `embedding.ts`, `network.ts` (highest physics-bug density, weakened by `.not.toBe('will not block flat')` and golden JSON).
  2. `app/src/core/graph/compile.ts` & `app/src/core/project/compile.ts` (cursor/cross-piece silent-wrong-graph risk).
  3. `app/src/features/*` (thinnest test coverage: 3–10 tests per feature).
  4. `app/src/core/flatness/index.ts` & `corners.ts` (high branch density).
- **Critical methodological warning:** **Exclude all SHA-256 and golden-JSON parity tests** (`mainidentity.test.ts`, the hash block in `loops.test.ts`, `*.lab.json` exact dumps) when measuring mutation kill rate. Otherwise hash tests artificially inflate kill scores to ~95 %+ on harmless code paths while hiding 0 % behavioural coverage!
- **Worrying behavioural kill rates (excluding hashes/goldens):**
  - `< 80 %` on pure deterministic core (`notation/`, `graph/`, `flatness/`, `amigurumi/`).
  - `< 70 %` on numerical / geometric code (`sim/`, `chart/`).
  - `< 60 %` on `features/` UI state & persistence.

#### 2.4 Three most valuable missing tests
1. **Parametric `blockFlat` verdict-transition & open-lace buckling suite:** sweep stitch count / chain length across every transition (`blocks flat` → `firm pinning` → `will not block flat`, plus explicit `'not judged'` rejection on valid patterns), including tight chain bars, 2×-overlong chain meshes, and crumpled multi-loop rounds — replacing every `.not.toBe('will not block flat')`.
2. **End-to-end compile + validate + round-trip property suite:** run `compilePattern` + `validateGraph` + `print` → re-compile inside the 300-case amigurumi property test (including `parts.ts` skirts/brims through `compileProject` + `pieceGraph`), plus a notation fuzzer covering `notation: 2`, turns, written-out picots, seam-split corners, and `worksInto`.
3. **3-way cross-model consistency suite (`flatness v0.4.4` vs `blockFlat` vs free-3D `simulate` with bending):** on a clean synthetic ladder (flat disc, +15 %/+30 %/+60 % ruffled discs, −15 %/−30 % cupped bowls, crowded ch-6 rings, open-lace meshes), assert monotone agreement across all three models — and explicitly flag where they diverge instead of silencing disagreements.

### What to Change First (Section 2)
1. Add `blocking_refs --check` to `ci.yml`, add `typecheck` + `fixtures --check` + sharding to `pages.yml` (or gate Pages on `ci.yml`), and delete the wall-clock `r.ms < 15000` assertion (`sim.test.ts:L2422`).
2. Replace all 29 `.not.toBe('will not block flat')` assertions in `blocking.test.ts` with explicit allowed-set assertions that **reject `'not judged'`**, and fail (never `return`) on corpus compile errors.
3. Add `compileProject`/`compilePattern` + `validateGraph` inside the 300-case amigurumi property test (`amigurumi/audit.test.ts:L1367`).

### Doc-vs-Code Contradictions (Section 2)
- `03_tests.md:L36` and `lab/SPEC_NOTES.md:L718` state CI runs `blocking_refs --check`; `.github/workflows/ci.yml:L114-116` omits it.
- `docs/amigurumi_notes.md` (`07_changes_since_audit1.md:L3209-3212`) cites the 300-case property test as proof all designs are valid, yet `amigurumi/audit.test.ts:L1367-1396` never compiles or validates `res.text`.

---

## Section 3: Chart Layout (`04_chart.md`, `sheets/2026-12-08-chart-*.jpg`)

### Three Most Serious Problems

1. **Over-full rounds (`J1`, `J2`, `J4` in `chart-overfull.jpg` & `chart-review.jpg`) come from two compounding defects in `layout.ts` and `symbols.ts`:**
   - `DIM.stHalf = 0.32` (`layout.ts:L602`) allocates **0.64 units** to every `sc` — calibrated for a `dc` T-bar (`0.625`), which is **~1.8× wider than an `sc` `×` cross (`0.362`)** (`symbols.ts:L5061, L5187-5191`). That directly causes `J2` (`gap-wheel` 1.1-unit push-out) and inflates `rho` in `J1` by ~55 %.
   - `fanJ` (`layout.ts:L836-839`) uses a rigid cutoff (`nCh >= 8 && cluster.length <= nCh - 2`) that collapses *every* vintage covered loop (`9 sc in ch-5`, `15 sc in ch-11`, `21 sc in ch-17`) to a single midpoint, sets `fan = true` (`L1527`), and fires long pinwheel stalks in `symbols.ts:L5058`. Conversely, when `fan === false` (`J4`, `tiered-star` Rnd 7), `symbols.ts:L5058` draws **no stem at all**, leaving floating `×` crosses detached from their chain arcs.
2. **2,882-line monolithic `layoutChart` (`layout.ts:L664-3546`) with 25 parallel arrays, concrete crash/NaN bugs, and stadium-oval gaps (`J5`, `J5b`):**
   - **Crash:** `sideNext(kk)` (`layout.ts:L1569`) loops `for (let q = R.first; q <= R.last; q++)` without checking `R.first < 0`, throwing `TypeError` on an empty next row.
   - **NaN:** leaf-group boundary chains (`layout.ts:L2928-2932`) read `ROT[-1]` or `ROT[N]` → `NaN` tangent passed into `chainArc`.
   - **Regex corruption:** `applyWave` (`layout.ts:L3657`) corrupts relative SVG arcs (`a rx ry ...`) from mid-round rings (`circlePath`, `L2408`) and misses `e+` exponents.
   - **Defect `J5` (`oval-beaded`/`oval-runner`):** `circular = radial && !isStad` (`L1089`) excludes stadium ovals from free-circumference spreading (`L1938`) and corner fanning (`L1808`), packing end fans tightly at the semicircle apex and stranding adjacent stitches.
   - **Performance:** polygons run `layoutChart` **twice from scratch** (`L3505-3512`) just to rotate the output by angle `d`.
3. **`scFeet` and SVG export defects (`symbols.ts:L4960-5215`, `svg.ts:L4467-4635`):**
   - `scFeet` (`L5212`) hardcodes `a * 0.7071` (wrong for `sc: 'plus'`), passes stale pre-shift `L, dir` to `hatches()` (`L5035-5038, L5108`), and is skipped entirely by `rollGlyph` (`L4960`), leaving bullion/roll stitches floating 0.27 units above `sc`.
   - `svg.ts:L4500-4502` sets sub-1px CSS font sizes (`0.42px`, `0.7px`) mixed with unitless user-space strokes (risking browser/PDF min-font-size blowup), fails to widen `viewBox` for titles/legends on full charts (`L4467-4477`), never masks wedge ghosting under titles (`L4635`), and hardcodes `<pattern id="loose">` (`L4513`, colliding when multiple charts share a DOM).

### Direct Answers to Numbered Questions

#### 3.1 Could a principled formulation replace most of `layout.ts`, or is a rule system right?
**A structured rule system is the right tool for crochet symbol charts — do NOT replace it with a global force-directed / 2D energy minimizer.** Technical crochet charts demand exact `n`-fold symmetry, concentric rings, straight polygon sides, level rows, radial snowflake spines, and strict monotone reading order; unconstrained 2D energy minimization produces wobble, asymmetry, and local minima.

**What WILL eliminate ~40–50 % of `layout.ts`'s special cases and bugs** is refactoring the rule system around two missing abstractions:
1. **A hierarchical `CourseFrame` tree** (`pos(s, h)`, `normal(s)`, `placeAlongCurve`) shared by main rounds, rows, spine arms, leaf outlines, mid-round pods, covered back-arches, and covered loops — replacing 6 copy-pasted placement/arc/picot loops and 25 parallel flat typed arrays.
2. **Periodic symmetry-constrained 1D QP per round:** solve 1 sector (`n / nSym`) with a periodic wrap constraint directly inside `solveOrdered` instead of solving all `n` copies and post-hoc averaging via `symmetrize` (`L2100`), using per-stitch glyph widths.

#### 3.2 Over-full rounds (`docs/chart_review_2026-12-08.md`): which option, and is the `0.64` room rule the real defect?
**Yes — the `0.64` room rule for `sc` IS Defect #1**, and `fanJ`'s binary cutoff (`nCh >= 8 && m <= nCh - 2`) is **Defect #2**.
- **Why Options `(i-a)`, `(i-b)`, and `(iii)` in the review note all fail:**
  - `(i-a)` destroys genuine tall fans (`doily:shell-fan`, `gap_flower`) by flattening radiating `dc`/`tr` fans into parallel spokes.
  - `(i-b)` uses a brittle round-level syntactic proxy ("no chains/picots"), missing `Priscilla Irish doily 16` (1 `dc` between loops) and still flattening `gap_flower`.
  - `(iii)` keeps all bases collapsed at one midpoint (`fanJ`), so 15–21 `sc` at natural height (~0.9) collide into unreadable knots on a ~3-unit arc.
- **Recommended Option `(iv)` — Stitch-accurate room + arc-capacity base spreading + local loop-curve placement:**
  1. Give `sc`/`rsc` its actual symbol room (`scHalf ≈ 0.21–0.23` vs `0.32` for T-bar `dc`/`tr`). This alone fixes `J2` (`gap-wheel`) and cuts `J1` radial push-out by ~35 %.
  2. Replace `fanJ`'s binary cutoff with **continuous arc-capacity spreading**: spread bases across `[10 %, 90 %]` of the loop arc proportional to `min(arcLen, m * footPitch)` — ch-1..3 eyelets still gather to a point (so tall `dc`/`tr` fans radiate cleanly), while ch-5..17 loops spread feet along the chain arc.
  3. For short-stitch coverings (`hOf <= 1.05`, `m >= 3`, `nCh >= 5`), place tops along the loop's outward normal (generalizing `outlineSp`, `L2159`, without its `!onSts` restriction at `L2173`) and clear `fan = 0` for spread bases. That resolves `J1`, `J2`, and `J4` cleanly while preserving `shell-fan` and `gap_flower`.

#### 3.3 Unjoined (spiral) rounds drawn as level rings with a start mark: defensible or misleading?
**Defensible for plain `sc` spirals — and matches standard published (CYC / Japanese) spiral chart conventions** (it avoids the distracting 12-o'clock step kink of a per-round ramp, as seen in `sheets/2026-12-08-chart-spiral.jpg`). Note, however, that the comment at `layout.ts:L2093-2094` critiques a *single-round ramp* rather than a true continuous Archimedean spiral $r(\theta) = r_0 + h\theta / 2\pi$ (whose radial stem length $r(\theta) - r(\theta - 2\pi) = h$ is constant everywhere).

**Three concrete bugs in the current level-ring implementation must be fixed:**
1. **`startMarkPath` (`svg.ts:L4424-4439`) collides with the last stitch:** places the triangle `0.32–0.62` units behind `tops[0]` along the `(tops[0], tops[1])` chord — landing straight on top of the previous stitch in a packed round, tilting off-tangent on an opening `inc`, and emitting nothing when `< 2` stitches. Draw a clean curved continuation arrow from the last stitch of round $k$ to the first stitch of round $k+1$ (or outside the ring tangent).
2. **Stadium/oval amigurumi spirals get NO start mark (`layout.ts:L1089, L2098`):** `circular = radial && !isStad` disables `continuous` on ovals.
3. **Round-boundary straddling & erased stagger:** `symmetrize` (`L2100`) snaps staggered-increase spirals back to rigid `n`-fold alignment, and a decrease (`sc2tog`) straddling the round $k-1$/$k$ boundary draws one radial leg and one skewed tangential leg across two concentric circles.

### What to Change First (Section 3)
1. Implement **Option `(iv)`** (per-stitch `scHalf ≈ 0.22`, arc-capacity loop spreading, generalized `outlineSp` for short coverings, and stem drawing for detached single `sc` in spaces) — fixes `J1`, `J2`, `J4` in one coherent pass.
2. Fix the immediate crashes/corruptions (`sideNext` `R.first < 0`, leaf boundary `ROT[-1]`/`ROT[N]`, `applyWave` arc regex, rigid rotation instead of 2× `layoutChart`, `scFeet` `+` projection & `hatches()` stale `L`/`dir`, SVG `<pattern id>` scoping and non-`px` unitless font sizes).
3. Fix `startMarkPath` placement and enable `continuous` on stadium spirals.

### Doc-vs-Code Contradictions (Section 3)
- `docs/chart_review_2026-12-08.md:L117-147` treats `J1` as primarily a choice between base-spreading and height-compression while noting `0.64` vs `~0.3` as an aside; in code, `DIM.stHalf = 0.32` (`layout.ts:L602`) + `fanJ` (`L836`) + `outlineSp`'s `!onSts` guard (`L2173`) + `symbols.ts:L5058` are jointly responsible for `J1`, `J2`, and `J4`.
- `layout.ts:L2093-2094` claims a spiral makes the first stitches short, which is true of a per-round ramp (`r0 → r1` within round $k$) but false of a true continuous spiral.

---

## Section 4: Generative Designers (`05_generators.md`)

### Three Most Serious Problems

1. **Predictor-vs-reality mismatch (`predict.ts` stuck on v0.3) drives both nested compilation and 10–11 s search blowups (`generate.ts:L670-752`, `random.ts:L2131-2169`, `mandala/random.ts:L4635-4675`).**
   - `predict.ts` (`L1199-1255`) omits `block_tol`, chain-packing, scalloping, `cluster`/`loop` widths, picots, behind-layer radii, and averages mixed chain-space lengths into one uniform `L` (`L1246-1250`).
   - Because `predict.ts` disagrees with `analyzeFlatness`, `planSearch` (`L719-727`) calls full `generateDoily` (emit + 2–3× `compilePattern` + symmetry + flatness + yarn) **inside planning**, and `randomSpecV6` / `randomMandalaV4` call full `generateDoily` again per draw!
   - One `planOnce` over 20 rounds with `LOOKAHEAD = 10` × `CANDIDATE_CAP = 400` × `MIRROR_CHECK_MAX_5 = 40` evaluates up to ~88,000 predictions and thousands of `buildModel` calls (each calling `JSON.stringify(ops)` at `mirror.ts:L2343`). `randomMandalaV4` allows up to **`V4_PLANS = 240`** `planOnce` calls across 10 draws — directly explaining the **10–11 s** worst-case stalls. Legacy `engine < 5` has `left = Infinity`, no `CANDIDATE_CAP`, and `picotloops` (`vintage/layers.ts:L3398-3418`) can enumerate up to **2.5M candidates**.
2. **Size targets (`diameterCm`) are completely ignored during doily construction and starved in post-hoc sampling (`random.ts:L2016, L2046, L2151-2158`; `mandala/random.ts:L4795-4812`).**
   - `sampleZones` / `sampleV5` pick `want = [6, 10] + 2` layers (**8–12 layers**, each multi-round = **15–28 rounds** = 25–50 cm in thread) without ever reading `c.diameterCm` or `params`.
   - `randomSpecV6` caps at 8 draws and breaks once `best.bad === 0 && plansMade() - start >= SAMPLE_PLANS` (`30`). A single backtracked draw routinely consumes 20–35 plans, so **v6 frequently exits on draw #1**, returning a 35–50 cm doily when asked for 12–18 cm.
3. **Concrete crash risks and broken motif/edit logic (`emit.ts`, `vintage/catalogue3.ts`, `mandala/random.ts`):**
   - **Deterministic 4-round `insertion` failure (`catalogue3.ts:L3917, L3978-3988`):** `block(1) === block(2) === g + 2`; at `step === 2`, `want > b` is `false`, shrinking to `b - 2`, which then fails `step === 3`'s `b !== block(2)` check and returns `[]` every time.
   - **Seed-dependent throw in `emit.ts:L1512, L1514`:** `writeRound`'s `skipSt` rotation (`L1667-1680`) throws if `rot[0]` is `slip`/`ring`/`skipSp`/`ch` or `items[0].k !== 'st'`. Also: `total === 1` with `moved > 0` (`L1718, L1736`) emits moved skips twice; `L1692, L1744` ignore `opts.noJoin`; `L1463` emits `() in ring just made` if a joined hook-ring starts/ends with a picot; `L1435` emits `in` instead of `around` for post stitches in groups.
   - **`biggerMandala` / `smallerMandala` / `edgeStart` (`mandala/random.ts:L4521-4525, L4817-4844`) are broken on v2–v4 mandalas:** `EDGES`/`HEAVY`/`LEAVES_SPACES` only list v1 motifs (missing `picotloops`, `gradpoints`, `flames`, `covered`, `petalring`, `lily`, etc.), so "Make it bigger" appends body rounds *after* the edging and "Make it smaller" deletes the edging!
   - **`suggest.ts:L2853`:** `plan.warnings.some(w => /skipped/.test(w))` checks the whole `base` history, marking every suggestion `flat: false` if any earlier round was skipped.

### Direct Answers to Numbered Questions

#### 4.1 Unify `predict.ts` (v0.3) with `flatness` v0.4.4 even though every seed changes?
**Yes — unequivocally, as soon as the seed policy (Section 5) is adopted.** Keeping two incompatible geometric flatness models inside the same app guarantees permanent drift, forces the grotesque workaround of compiling and analysing the entire `.cro` text *inside* `planSearch` and `randomSpecV6`, and wastes 50–70 % of sampling time. Make `predict.ts` share the exact circle-fit equations (ring cap, packing, scalloping, `block_tol`, per-space `rise`) with `flatness/index.ts` as pure functions taking a round summary, so the planner and UI cannot disagree.

#### 4.2 Only 15–34 % of random designs are mirror-symmetric (`D<n>`): defect or fine?
**For doilies and mandalas, 15–34 % is a real defect — not merely an aesthetic preference.** Traditional printed doilies and mandalas are overwhelmingly dihedral (`D<n>`); rotation-only pinwheels (`C<n>`) are a minority style. Worse, the code *intends* 75 % mirror symmetry (`random.ts:L2012, L2043`) and accidentally loses it down to 15–34 % through **fixable bugs**:
1. **`mirror.ts:sectorAxes` (`L2658-2671`) drops valid axes on regrouping** (only checks `v` mod `P`, omitting `v + k·p_el`), and `ringSp` collides with open `sp` labels (`L2497, L2515`), silently dropping axes; any `turn`/`crab`/`hook`/`tatring`/`below`/`between`/`picot` returns `V: null` and permanently kills tracking (`L2338`).
2. **8 of 10 motifs in `vintage/layers.ts` never consult `ctx.prev.axes`** — including `covered` (40 % of every open cycle!), `net`, `wedges` (asymmetric `sl=0, sr=1` at `L3241`), `widen`, `trefoil`, `points`, `gathered`, `pointmesh`.
3. **`CANDIDATE_CAP = 400` (`generate.ts:L833`) runs BEFORE mirror checks**, and `MIRROR_CHECK_MAX_5 = 40` (`L813`) blindly penalizes ranks 41+.
4. **Permanent single-round abandonment (`L874-883`):** one loose-loop round (`penalty = 5 > MIRROR_COST = 2`) kills mirror tracking for the rest of the piece, and `judge()` in `randomSpecV6` / `randomMandalaV4` (`L2144-2146, L4645-4647`) never penalizes `D<n> → C<n>` loss.

#### 4.3 Where in the planner should size (`diameterCm`) live so it is a constraint, not a tie-break?
**Put size in the layer-composition loop as a running radius budget (`targetR = diameterCm * 5`), NOT as post-hoc rejection:**
1. Reserve an edging allowance `edgeR` (computed from the chosen edging motif + yarn `params`, typically 1.5–3 stitch heights).
2. Plan incrementally as each block/layer is added (or estimate each candidate block's $\Delta r$ from its actual stitches + `params`, including chain-loop rise), stopping body composition as soon as `r + nextBlockDr > targetR - edgeR` — and choosing the final transition + edging block from a small set whose combined $\Delta r$ lands inside `[targetR - tol, targetR + tol]`.
3. For small targets (`12–18 cm` in worsted or thread), allow shorter hubs/cores (drop mandala's hardcoded `e >= 3` floor at `mandala/random.ts:L4805`) and prefer 1–2-round motifs over 4-round `lily`/`starlattice` blocks when remaining budget `< 4·h_dc`.
4. Only use the remaining draw budget to pick among **size-feasible** flat designs.

#### 4.4 Search blow-up and crash paths
- **Blow-ups:** `randomMandalaV4` up to `V4_PLANS = 240` `planOnce` calls (`mandala/random.ts:L4675`); nested `generateDoily` inside `planSearch` (`generate.ts:L719-727`); hot-loop `JSON.stringify` (`mirror.ts:L2343`, `generate.ts:L461, L474, L900`, `emit.ts:L1561`); `picotloops` enumerating/sorting tens of thousands (up to 2.5M in `engine < 5`) of candidates before `CANDIDATE_CAP = 400` slices them (`vintage/layers.ts:L3398-3418`); `naturalText` O(R) full-pattern re-compile loop (`generate.ts:L1106-1112`).
- **Crashes / deterministic failures:** `emit.ts:L1512, L1514` (`throw new Error` on non-stitch `rot[0]`); 4-round `insertion` (`catalogue3.ts:L3978`); `predict.ts:L1251-1252` `0/0 → NaN` if empty-stitch round at `r = 0`.

### What to Change First (Section 4)
1. Fix the immediate bugs: `insertion` 4-round branch (`catalogue3.ts:L3978`), `emit.ts` `skipSt` rotation guard + `total === 1` + `noJoin` + edge picot in hook-ring, `biggerMandala`/`smallerMandala` motif sets (`mandala/random.ts:L4521`), and `suggest.ts:L2853` warning leak.
2. Move `diameterCm` into the doily/mandala composition loop as a running radius budget.
3. Fix `mirror.ts:sectorAxes` regrouping + wire `ctx.prev.axes` into `covered`/`wedges`/`net`/`trefoil` so mirror-requested doilies actually stay `D<n>`.
4. Once Section 5 is decided: unify `predict.ts` with `flatness` v0.4.4, remove nested `generateDoily` inside `planSearch`, and delete engines `0–4` / samplers `v1–v5`.

### Doc-vs-Code Contradictions (Section 4)
- `generate.ts:L493`: comment says `MANDALA_LOOKAHEAD` is "a shorter list" than `LOOKAHEAD`, yet both equal `10`.
- `random.ts:L2128`: doc comment claims `randomSpecV6` picks the draw closest to requested size, but `sampleV5` never reads `diameterCm` and `SAMPLE_PLANS = 30` routinely exits on draw #1.
- `mandala/random.ts:L4817-4844`: `biggerMandala`/`smallerMandala` assume all edgings are in `EDGES = {'picot', 'fans', 'rim'}`, silently corrupting v2–v4 mandalas whose edgings use vintage motifs.

---

## Section 5: Seed and Version Policy (Decision Pending)

### The Strongest Case *Against* Retiring Old Seeds (What Genuinely Breaks for Users)

Do not dismiss the owner's instinct lightly. Switching to "a seed is only a dice roll; old generator versions are retired after one release" **genuinely breaks five real things**:

1. **Human-portable short references stop working.** A crocheter who jots `"Doily, seed 42, 8-fold, thread #10"` in a notebook, shares a short query URL (`#/designer?seed=42&sym=8`), or follows a blog post / YouTube tutorial / Reddit comment citing seed `42` will get a completely different doily after an app update — with no way to recover the original unless someone saved the full `.cro` text.
2. **Presets that regenerate on the fly silently change mid-project.** If a user starts crocheting the `"Victorian Fans"` preset on Monday and the PWA updates on Thursday while they are on Rnd 14, any preset backed by `(spec, seed)` instead of frozen `.cro` text changes under their hook.
3. **Cross-device / bookmark / history reproducibility degrades.** URL-encoded `.cro` text is 1–4 KB (fine for compressed hash URLs up to ~2 KB, awkward for big 30-round blankets or QR codes); a `(generator, seed, params)` tuple is 40 bytes.
4. **Regression debugging and scientific comparison get harder.** Saying "seed 32 used to stall for 151 s" or comparing chart layouts before/after a fix is cleaner when the input fixture doesn't shift underfoot. (Though this is solved better by committing frozen `.cro` fixtures than by keeping dead generator engines!)
5. **User trust if the contract is implicit.** If the UI shows a prominent `"Seed: 42"` input box that looks like a permanent ID (like a Minecraft world seed), users reasonably assume typing `42` next month reproduces the same doily.

### Why the Current Policy Is Still Unworkable

The evidence in `05_generators.md`, `03_tests.md`, and `07_changes_since_audit1.md` proves the current rule has already crossed from "nice discipline" into **structural paralysis**:
- **6 `engine` levels × 6 doily versions × 4 mandala versions** live in production (`05_generators.md`), keeping unbounded `left = Infinity` search and 2.5M-candidate `picotloops` paths alive.
- **`predict.ts` cannot be upgraded from v0.3 to v0.4.4** solely because it changes old seeds — forcing the app to run full `generateDoily` inside the planner and eat 10–11 s stalls.
- **`flatness` v0.4.4 is still opt-in**, and `audit044.test.ts` has to assert that 5 known bugs remain unfixed by default.
- **`mainidentity.test.ts` pins 32 SHA-256 hashes** that block cleanup while checking zero correctness properties.
- Every single future improvement (better size control, real mirror symmetry, real swatch calibration parameters!) will either be blocked or spawn `engine: 7, 8, 9` and `v7, v8, v9`.

### Recommended Minimum Guarantee (The Clean Contract)

Separate **three different user artefacts** that are currently conflated into one impossible promise:

| Artefact | Guarantee | Mechanism |
|---|---|---|
| **1. `.cro` Pattern Text & Notation** | **Forever backwards-compatible.** Any valid `.cro` saved today compiles to the same stitch graph forever (breaking changes require explicit `notation: N` bump, kept permanently). | Keep `notation: 1` / `notation: 2`; retire nothing in the notation reader. |
| **2. Saved Designs, Share Links & Curated Presets** | **Exact reproduction forever.** Opening a saved design, share link, or preset never changes mid-project. | Persist canonical `.cro` text (plus lightweight metadata/spec) in IndexedDB / compressed share links (`#p=...` with deflate+base64url) and commit **frozen `.cro` snapshots** for curated presets (with a "Regenerate with latest designer" button if a user wants the new version). |
| **3. Ephemeral Random Seeds ("Surprise me")** | **Deterministic within one app version; NOT guaranteed across releases.** | Label seeds explicitly in UI as `"Variation #42 (this version — Save pattern to keep)"` (and/or hide raw seed numbers under an Advanced toggle). Keep regression tests as committed `.cro` fixtures, not generator-seed hashes. |
| **4. Generator Engines & Flatness/Sim Rules** | **No multi-version matrix in runtime.** | Delete `engine 0–5` and doily `v1–v5` / mandala `v1–v3` after 1 release once saved designs store `.cro` text; make `flatness` v0.4.4 the sole rule (no `rule: 'v0.4.3'` legacy switch once calibrated); delete `network: version: 1`. |

This gives users **100 % protection where it actually matters** (never losing a saved pattern, shared link, or mid-project preset) while cutting ~40–50 % of dead/versioned code and unblocking unified `predict.ts`, swatch-calibrated physics, and fast generation.

---

## Section 6: Python Lab (`06_lab.md`)

### Three Most Serious Problems

1. **The Python lab is NOT an independent check — it is the exact same model ported line-for-line in both directions.**
   - `blocking.py:L2880-2882` literally implements `_js_round(x) = math.floor(x + 0.5)` to match JS `Math.round`.
   - `flatness.py:L3654` mirrors `app/src/core/flatness/index.ts` line-for-line (`v0.4.3` & `v0.4.4` opt-in); `SPEC_NOTES.md:L284, L559` explicitly describes `guided_polygon` and `project.py` as line-for-line ports from TypeScript.
   - `SPEC_NOTES.md:L760-768` documents intentionally copying a **compiler bug** (`simple_doily` Rnd 4 missing 1 of 24 spaces) into the Python test builder so both sides agree!
   - `network.py` and `blocking.py` both call `flatness.analyse()` circularly, and `test_sim.py` is only 43 lines / 3 tests (`06_lab.md:L4691-4733`).
2. **Three concrete bugs in the new Audit-1 `blocking.py` patch (`bar_strain`, `judged_strain`, `need_round`, `06_lab.md:L3180-3201, L3489-3496`) — STOP and fix before porting to TS!**
   - **`bar_strain` taut-chain bypass (`L3185-3195`):**
     ```python
     taut = any(chord_of_chain > r_chain for ...)
     if taut:
         return (0.0, rest)
     ```
     If **any single chain link** inside a bar is stretched by `1e-9`, `bar_strain` immediately returns **`0.0` strain** — even if the two stitch tops at the ends of the bar have collapsed on top of each other (`chord = 0`), AND stretched/cupping chain bars can **never** report positive stretch strain!
   - **`bar_strain` doubled-loop blindness (`L3191-3193`):** for bars with $\ge 2$ chains, `need = sw` (1 stitch width) regardless of chain count, so an absurdly overlong doubled chain mesh still reports `0.0` strain unless anchor stitches literally overlap.
   - **`judged_strain` ignores ALL chain bars whenever any adjacent stitch pair exists (`L3198-3200`):** `return course if course else bars` — in a scalloped/pineapple/mixed round with 24 adjacent `sc` pairs and 12 crumpled chain loops, `bars` is discarded completely!
   - **`need_round` still reads `r1` (at `s = 1.0`) instead of `natural` (`L3496`), and `L3489` prints `(hi_s - 1)*100` instead of stretch relative to `natural["s"]`** — only half-fixing Audit 1's reference-frame bug.
3. **Additional Python crashes, cross-round corruption, and TS drift (`blocking.py`, `sim.py`, `network.py`):**
   - `blocking.py:L2744`: `wave_rounds` calls `flatness.analyse()` with default `v0.4.3` (not `v0.4.4`), caps wave verdicts at `'firm pinning'`, and lacks borders, mid-ring crowding, and ovals (diverging from TS).
   - `np.max(np.abs(r.jac))` crashes with `ValueError` on 0 free DOFs (`blocking.py:L3105`, `sim.py:L2091`); `_place_loops` divides by `S` before checking `S <= 0` (`sim.py:L2390`); legacy `block()` propagates `NaN` on partial solves (`blocking.py:L2594`); `network.py:L1391-1397` N22 fan scan crosses round boundaries into adjacent rounds.

### Direct Answers to Numbered Questions

#### 6.1 Is the Python lab an independent check, or the same model written twice?
**It is the same model written twice by the same author, with active bidirectional port-coupling** (Python → TS for physics, TS → Python for flatness/corners/project). It **is** a useful *port-parity check* (catching accidental JS/Python transcription mistakes in `export_network --check`), and it **is** a great sandbox for prototyping experiments (like adding dihedral bending energy). It provides **zero independent validation** that the physics or flatness equations match real yarn.

#### 6.2 What measurements on real swatches would most cheaply falsify the model?
Order these **6 minimal, high-leverage physical experiments** (about one evening of crocheting in **two yarns**: worsted #4 acrylic/wool + cotton thread #10) — each directly targets a specific untested assumption or magic constant in the model:

| # | Swatch | Measure | Falsifies |
|---|---|---|---|
| **1** | **Flat 20×20 squares** (`sc`, `hdc`, `dc`, `tr`; plus `sc` half-BLO and half-FLO) | Relaxed & wet-blocked `(w, h)` (10-stitch centre gauge), **uniaxial stretch** along course & wale under 100 g / 300 g / 500 g load, and **Pierce cantilever overhang length** $L_{\text{bend}}$ (slide swatch off table edge until tip drops 41.5° → $B \propto m L^3$). | Hardcoded `params` widths/heights, `loopHeight` (currently unmeasured), course/wale stiffness ratio `k_course / k_wale`, and gives the *only* grounded bending-to-stretching ratio $\ell_b = \sqrt{B / EA}$ for the bending experiment! |
| **2** | **Chain length & crowded chain-ring sweep** | `ch 30` relaxed vs taut length (`chain_slack_min`, `w_ch`); then into identical `ch 6` rings work `12, 18, 24, 32, 40 sc` and `12, 24, 36 tr` (2 yarns). Record which lie flat unblocked, flat after blocking, or irreversibly ruffle. | Directly falsifies `RING_OPEN_MAX = 2.6` and `pack_min = 0.67`! |
| **3** | **Controlled flat-circle & negative-class sweep** | 6-round `sc` and `dc` circles at `1.0×` (flat), `1.15×`, `1.30×`, `1.50×` (+ruffle) and `0.85×`, `0.70×` (−cup). Measure edge wave amplitude & chord/arc before AND after wet blocking. | Replaces the degenerate negative class in `flatness` (`tol`, `block_tol`) and calibrates `blocking` strain thresholds (`0.08`, `0.25`) against real fabric! |
| **4** | **Open-lace tight-bar & overlong-loop mesh** | 4-round filet/chain-arch swatches: (a) tight bars (`ch 2` spanning 4 sts → cups), (b) nominal (`ch 4` → flat), (c) doubled loops (`ch 10` over 3 sts → sags/ruffles when covered by `15 sc` on Rnd 4). | Directly calibrates the open-lace chain-mesh ruffling bound (currently missing in `flatness` v0.4.4) and tests `bar_strain`! |
| **5** | **Stuffed vs. unstuffed amigurumi sphere + steep cone** | 12-round `sc` sphere (from your app's own pattern) & 45° cone: photograph silhouettes unstuffed vs firmly stuffed against a ruler. | Tests `realiseCounts` rigid-band height ($h$ vs $h'$) and stuffing radial/axial expansion. |

### What to Change First (Section 6)
1. **Fix `blocking.py` immediately before porting to TS:** remove the `if taut: return (0.0, rest)` early return (measure signed chord strain vs slack/taut envelope cleanly), combine `course` and `bars` strains via `max` (never `course if course else bars`), and fix `need_round` / `stretch_pct` to reference `natural["s"]`.
2. Guard `r.jac.size > 0` (`blocking.py:L3105`, `sim.py:L2091`), `S > 0` (`sim.py:L2390`), and round boundaries in `network.py:L1391` (N22).
3. Run the 5 swatch experiments above before tuning a single further constant in `flatness` or `blocking`.

### Doc-vs-Code Contradictions (Section 6)
- `lab/SPEC_NOTES.md` reuses rule numbers **`N16`** and **`N9`** for two unrelated mechanisms each, claims `blocking_refs --check` runs in CI (`L718`, false), and drifts from `blocking.py`/`flatness.py` in 10+ places (e.g. `wave_rounds` calling `v0.4.3`, `bar_strain` behaviour, `simple_doily` Rnd 4 workaround).

---

## Section 7: Changes Made in Response to Audit 1 (`07_changes_since_audit1.md`, `sheets/`)

### Three Most Serious Problems

1. **`RING_OPEN_MAX = 2.6` in flatness v0.4.4 (`spec/flatness.md:L557-566`, `flatness/index.ts:L899, L1084, L1176-1177, L1482-1483`) is another corpus-fitted magic constant — AND has two concrete numerical bugs:**
   - **Non-monotonic −40 pp cliff in `eMin` (`index.ts:L1176-1177`):** `needLo = needOpen > needMax && cMin / needMax - 1 > tol ? needOpen : needMax`. Because `open = pack * sumW = cMin` below the `2.6` cap, `needOpen = cMin + TAU * h > cMin`, forcing `eMin` sharply negative the instant `cMin / needMax - 1` crosses `+10%`: for `sc` in a `ch-8` ring, **`21 sc` gives `eMin = +8.9%`, while `22 sc` (+1 stitch!) plummets to `eMin = −31.1%`!**
   - **Inconsistent `stitchesOff` (`index.ts:L1482-1483`):** `off = (fit.cMin - fit.fit.needMax) / fit.wBar` subtracts the unopened `needMax` instead of `needLo` (`needOpen`), overstating `stitchesOff` by >3× on crowded rings (e.g. reporting `"about 12 stitches over flat (+17%)"` on a 40-sc `ch-8` ring).
   - **Physical scaling flaw:** `2.6` was read off the corpus maximum (`2.571` → `2.6`), scaling phantom ring circumference linearly with chain count (`ch-22` allows up to **92 sc**, 4.2× flat, before ruffling). Also `spec/flatness.md:L566` claims "about 3.1 ring lengths" by forgetting the `+ 2πh` term (actual threshold is 4.40 for `sc` and 7.43 for `tr` in `ch-8`), and `L562` / `index.ts:L893` misquote White's fringe wheel as `24 tr` instead of `24 sc`.
2. **Seam-split `groupSpans` missed two sites (`targets.ts:L10035`, `index.ts:L1167`), introduced a `cornerEdit` regression (`index.ts:L1734`), and left `shapeVerdict` / `points` gaps:**
   - **Missed border site (`app/src/core/graph/targets.ts:L10035-10036`):** `cornerTargets` still uses `lo = group[0], hi = group[group.length - 1]`, breaking corner propagation on seam-split border rounds.
   - **Missed scallop site (`index.ts:L1167`):** `circleFit` R4 fixed fan chain sums with `groupSpans` (`L1149`), but `L1167` still marks `fanTops` via `q = 1..g.length - 2` — putting seam-middle stitches outside and valley stitches *inside* `fanTops`, inverting "followed scallops" on the next round.
   - **New regression in `cornerEdit` (`index.ts:L1721-1736`):** on a seam-split corner (which `typicalGroup` picks first when signatures tie), `L1734` counts non-counting turning chains (`n.role === 'tch'`) inside `[R.first, s[cut]]` as corner chains — reporting `(sc, ch 2, sc)` as `(sc, ch 3, sc)` and chainless `3 sc` as `(2 sc, ch 1, sc)`.
   - **`spansHold` (`corners.ts:L2072`):** uses inclusive `>=` / `<=` on split spans vs strict `>` / `<` on single spans, risking swallowing leading/trailing chain spaces.
   - **`shapeVerdict` (`corners.ts:L2635-2652, L2684`):** declared-shape fallback forgets `opts.stars && starPolygon(...)` (contradicting `index.ts:L941`), and `shapeWarning(g)` calls `shapeVerdict(g)` with default `{}` (`seam: false, stars: false`). Also on `points` rounds, `index.ts:L1532` shadows `afterBlocking` and `packedFlat` messages even when `verdictLabel()` returns `'flat after blocking'` / `'flat (packed)'`.
3. **Concrete bugs in the new Amigurumi fixes and `parts.ts` (`revolve.ts:L3557-3584, L3669-3673, L4049`, `parts.ts:L2747-2824`):**
   - **Wrong warning on `repeat` + small `startCount` (`revolve.ts:L3669-3673, L3709`):** `if (2 * n < prev)` is not `else if`. For `repeat = 12, startCount = 3`, `L3669` sets `n = Math.floor(6/12)*12 = 0` (`clamped = 'double'`), then `L3670` sees `0 < 3` and overwrites `clamped = 'halve'` — emitting `"capped at halving"` on a round that **doubled `3 → 6`**! Also `snap(x) = Math.max(R, ...)` balloons narrow regions `< R`.
   - **`anchorLoopMarks` + `loopHeight` drift (`revolve.ts:L3557-3584`):** profile-anchored marks (`{ point }` / `{ t }`) map to round indices using unadjusted `K0` *before* `loopHeight` stepping runs, shifting a mark at 75 % to ~94 % (or dropping it past the end) when `loopHeight > 1`.
   - **4 concrete bugs in `parts.ts`:** (a) for `flareDeg > 90°` (`L2766-2769` vs `L2823`), passes `dirs: rounds.map(() => dz)` instead of `Math.sign(u.z) || dz`, flipping realised skirts/brims to the **wrong side** of horizontal; (b) `90°` flat brims drop straight down vertically by full `h` on Rnd 1 and finish 1 round short of `target` (`L2775-2786`); (c) `rsc` corded rim is drawn as a full `h`-tall vertical cylinder (`L2806-2824`); (d) `partPieceName` (`L2747`) runs `.trim().slice(0, 24)` in the wrong order, permitting trailing spaces before `:`. Plus `parts.ts:L2797` hits the `markJoins` `joinAt: 'stitch'` bug in `project/compile.ts:L11320`, and `revolve.ts:L3953-3960` omits generated parts from `totalStitches`/`yarnMm`/`dims`.

### Direct Answers to Numbered Questions

#### 7.1 Flatness v0.4.4: do `RING_OPEN_MAX`, one-sided points, and `groupSpans` answer §4.1, or are they more patches?
- **One-sided points (`index.ts:L1479`) and `groupSpans` (`corners.ts:L2053`):** **Genuine, principled bug fixes** — once you close the missed `cornerTargets`/`fanTops` sites, the `cornerEdit` turning-chain regression, `spansHold`, `shapeVerdict` declared-fallback `stars`, and `points` message shadowing. Note also that a single tiny radial stitch on a 100-stitch round still disables cupping & `slackOnly` for the whole round, and crowded pure-points rounds remain unmeasured (`eMin = -1.0` → `flat`). Leaving chain-mesh ruffling unguessed until physical swatch measurement is the right call.
- **`RING_OPEN_MAX = 2.6` (`index.ts:L1084`):** **Yes, this is another corpus-fitted magic patch** (plus the −40 pp non-monotonic `eMin` cliff at `L1176` and wrong `off` at `L1482`). Physically, stitch feet crowd on a fixed ring radius $r_0$ while tops sit at $r_0 + h$ ($2\pi(r_0+h)$ circumference), not by stretching thread 2.6×. Replace `2.6` using Swatch Experiment #2 (Section 6.2).

#### 7.2 Amigurumi `realiseCounts`: more right, or just differently wrong?
**Physically more right as an unstuffed rigid-band model — keep the formulation, but fix three concrete defects in it and its pairing with `revolve()`:**
- Removing `FLAT_SLACK` (the 8.1° dead zone) fixed the 75° flare (`5.4 → 3.2 mm`) and made the silhouette honest rather than masking rounding overshoot.
- **Why the sphere moved `0.8 → 3.0 mm` (`6.2 → 6.4 cm`):**
  1. **Genuine polar sensitivity:** near flat ($\Delta r \approx h$), $|d(\cos\alpha)/d(\sin\alpha)| = \tan\alpha \approx 3.3$; rounding `+5.5 → +5` (`6 → 11` sc) gives $\Delta z = 0.546 h = 3.39\text{ mm}$ vs the sphere's $1.76\text{ mm}$ (+1.6 mm at each pole), which real yarn absorbs via 1–4 % circumferential stretch rather than popping into a cone.
  2. **Huber threshold `tau` off by 2× (`revolve.ts:L4049, L4067`):** the second difference $\sigma_k - 2\sigma_{k-1} + \sigma_{k-2}$ of a 1-stitch rounding zig-zag (`+1, +2, +1, +2` or `+5, +6, +5`) is **`-2τ`**, not `±τ` — so Huber IRLS immediately classifies ordinary 1-stitch rounding noise as a kink and halves `λ` from `0.25` to `0.125`, undermining polar smoothing!
  3. **`revolve()` vs `realiseCounts` mismatch (`revolve.ts:L3524, L3527, L4044`):** `revolve()` stretches closed-sphere sampling to `h' = L / G` (`6.087 mm` vs `6.175 mm`) and reserves `tail = h` at the closing pole, while `realiseCounts` draws every band at full `h` (+1.3 mm over 15 rounds) and gives the closing gather **0 height** (and leaves `RealiseInput.endDir` dead). Also `fitRadii` is unconstrained (`r[k]` never clamped `>= 0`; `|Δr| <= h` only clamped post-hoc in `sqrt`).
- **UI & Routes (`routes.ts`, `sheets/2026-12-08-ui-nav.jpg`):** `routes.ts:L3283-3322` is clean, terminates in 1 hop, preserves query strings and `:id` encoding without double-encoding (minor: `resolveRoute` splits on `?` only, not `#` fragments). Visual review of `2026-12-08-ui-nav.jpg` confirms the 5-tab layout (`Home | Design | Pattern | Counter | Settings`) and unified `Editor | Chart | 3D` bar are much cleaner; remaining minor rough edges visible in the sheet are `"Shape of revolution"` in Amigurumi, 3 stacked tab bars + text-only presets in Edgings, and raw metadata headers (`params:`, `license:`, `notation: 2`) occupying the first viewport of the Editor.

### What to Change First (Section 7)
1. Fix `index.ts:L1176` (continuous, monotonic `needLo` without the −40 pp cliff), `index.ts:L1482` (`needLo` in `off`), `cornerEdit:L1734` (skip `n.role === 'tch'`), `fanTops:L1167` (use `groupSpans` order), `targets.ts:L10035` (`cornerTargets`), `corners.ts:L2635, L2684` (`shapeVerdict`/`shapeWarning`).
2. Fix `revolve.ts:L3670` (`else if` so doubling rounds don't warn `"halving"`), `revolve.ts:L3557-3584` (`anchorLoopMarks` with `loopHeight`), `revolve.ts:L4049` (Huber `tau` factor of 2 + reconcile `tail`/`h'` between `revolve()` and `realiseCounts`).
3. Fix `parts.ts` (`flareDeg > 90°` `dirs` sign, Rnd 1 vertical drop / 1-round shortfall, `rsc` height, `.slice(0, 24).trim()`, and yarn/stitch totals).

### Doc-vs-Code Contradictions (Section 7)
- `docs/amigurumi_notes.md` (`07_changes_since_audit1.md:L3071-3072`) still states *"The attached part (skirt, brim, hair) is **not generated**"* — contradicted by `parts.ts` (`L2692-2832`); and `L3214` claims `openEnd` triggers only for `endMax === 0`, whereas `revolve.ts` triggers for `endMax < 1`.
- `sheets/2026-12-08-amigurumi-parts.jpg` shows stand-in `Foundation: ch 29`, predating `parts.ts:L2797` (`sc in flo of each st of Rnd ... of Body`).
- `spec/flatness.md:L562, L566` misquotes White's fringe wheel as `24 tr` (L139 says `24 sc`) and states "about 3.1 ring lengths" by omitting the `+ 2πh` term in `needOpen`.

---

## Epistemic Boundary

| Verification Tier | Covered Artefacts |
|---|---|
| **Directly verified** (read verbatim / visually inspected) | `00_AUDIT2_BRIEF.md`; `01_response_to_audit1.md`; `spec/notation.md` (excerpts); `spec/project.md` (full); `parser.ts` (L3550–3960, L4250–4765); `printer.ts` (full); `graph/compile.ts` (L6267–6550, L6900–7420, L7685–7850, L9030–9060); `graph/targets.ts` (full); `graph/validate.ts` (full); `project/compile.ts` (full); `.github/workflows/ci.yml` & `pages.yml`; `audit044.test.ts`, `amigurumi/audit.test.ts`, `loops.test.ts`, `mainidentity.test.ts`, `sim.test.ts`, `blocking.test.ts`; `docs/chart_review_2026-12-08.md`, `layout.ts` (excerpts), `symbols.ts` (excerpts); `predict.ts`, `generate.ts` (L670–760), `random.ts` (L1791–2191), `mirror.ts` (excerpts), `mandala/random.ts` (full); `lab/SPEC_NOTES.md` (excerpts), `blocking.py` (L3000–3500), Python test files (L4540–5010); `07_changes_since_audit1.md`: `spec/flatness.md` (excerpts), `flatness/index.ts` (L1050–1230, L1330–1990), `corners.ts` (L1991–2310, L2430–2691), `parts.ts` (full), `routes.ts` (full), `revolve.ts` (full), `rounds.ts` (full); **all 6 contact sheets** in `sheets/`. |
| **Subagent-audited** (full-file reads by 4 dedicated `research` subagents, with top findings cross-checked directly) | Remaining sections of `parser.ts`, `lexer.ts`, `vocab.ts`, `convert.ts`, `graph/compile.ts`; full 3,655-line `layout.ts` & `svg.ts`; full `generate.ts`, `emit.ts`, `mirror.ts`, `suggest.ts`, `vintage/layers.ts`, `vintage/catalogue3.ts`, `mandala/grammar.ts`; remaining 5 test files in `03_tests.md`; full `lab/SPEC_NOTES.md`, `network.py`, `sim.py`, `blocking.py`, `flatness.py`; full `07_changes_since_audit1.md` (`docs/amigurumi_notes.md`, edge-case traces on `index.ts`, `corners.ts`, `revolve.ts`, `parts.ts`). |
| **Inference** (engineering judgement from verified code) | Recommended 6-module `compile.ts` split; `CourseFrame` + periodic QP refactoring of `layout.ts`; construction-time radius budgeting for `diameterCm`; seed/version policy trade-offs; target mutation kill-rate thresholds; swatch calibration protocol. |
| **Not audited** (absent from package or not executed) | In-progress physics addendum (dihedral bending prototype, updated TS `blockFlat`, L-BFGS fixes, finite-difference tests); motif, edging, and blanket generators (omitted from `05_generators.md`); live execution of `npm test` / `pytest` / browser UI flows; the remaining ~90 test files not in the 11-file sample; `app/src/features/*` UI components beyond `routes.ts` and `sheets/2026-12-08-ui-nav.jpg`. |
