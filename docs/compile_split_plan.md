# Plan: splitting `core/graph/compile.ts` (not started; 2026-12-08)

**Why.** compile.ts is one class of about 3,100 lines. Its per-round state (`RoundState`) has
about 45 mutable fields. Audit 2 found three bug families in it, and fixing them showed where the
seams are:

- `withCursor` swapped some of the state by hand and leaked the rest. Today's fix added 8 more
  fields to its list. Each new field needs the same care.
- The item walkers disagree with each other: `itemsUseUnit` missed leg lists; `usesJoins` in
  project/compile.ts mixed up joins and `worksInto`.
- Fixes for "turn after the starting chain" and the written-out picot had to undo or second-guess
  state that was set earlier in the round (`tchUndo`, `closesPicot`).

**Rule for the whole split.** Behaviour does not change. After every step, the 1,644-text graph
hash comparison (corpus, fixtures, presets, generator output; graph plus diagnostics) must show
zero differences, and mainidentity.test.ts must pass. Each step is one reviewable change. No
step adds notation.

## Steps, in order

1. **`core/notation/walk.ts`: one visitor over items.**
   - `walkItems(items, visit)` visits stitches, legs, joins, skips, groups and repeats in order.
   - Re-express `itemsUseUnit`, `itemsUseRings`, `itemsUseFromHook`, `scanReverse`,
     `slipChainRuns`, `requests` and project `usesJoins` / `usesWorksInto` on it.
   - Leg lists are visited once, in one place.
   - Small and low risk. It removes the "one walker forgot legs" class of bug.

2. **`core/graph/cursor.ts`: `TargetCursor`.**
   - A class holding `targets`, `cursor`, `used`, `lastUsed`, `chainCursor`, `chainStack`,
     `passedOver`, `workedSpaceLens`, the `worked*` flags and `turned`.
   - It also owns `take`, `hasRemaining` and `remaining`.
   - `RoundState` gets a `primary: TargetCursor` and a map of earlier-round cursors.
   - `withCursor` disappears: `resolve` takes the cursor it works on.
   - The hook state (`hookJoin`, `joinLast`, `hookN7`, `probeJ`) belongs to the primary cursor only.
   - This is the step that removes the leak class. It touches every `c.cursor` / `c.targets` use
     (about 150 sites), so do it in two commits: (a) introduce the class and delegate through
     getters; (b) remove the getters.

3. **`core/graph/chains.ts`: chain runs.**
   - `openRun`, `closeRun`, `fromHook`, `takeChain`, `compileOtherSide`, `compileRingJoin`,
     `chainBase` and the skipped-chain notes, with their state (`openRun`, `lastChainRun`,
     `chainsWorked`, `foundation`) in one object per round.
   - Today's two chain fixes (other-side pooling, a mid ring at the start of a row) both lived here.

4. **`core/graph/checks.ts`: end-of-round checks.**
   - `checkCount`, `checkUnworked`, `arcCoversTrailing`, `checkNumbering`, `checkReverse`,
     `finishShortRow` and the `joined` decision (`closesPicot`).
   - They become pure functions of (round record, nodes, spaces, cursor snapshot) that return
     diagnostics.
   - This is the place to settle open questions 6 to 10 (docs/notation_open_questions.md).

5. **`core/graph/emitter.ts`: node emission.**
   - `pushNode` without the join plan.
   - The join-as-you-go plan (`JoinPlan`, today re-entered from `pushNode`) becomes an explicit
     hook that the project compiler installs.

6. **What remains in compile.ts.**
   - Rounds, items, groups and repeats (`compileRound`, `compileItems`, `compileStitch`,
     `compileGroup`, `compileRepeat`, `repeatUntilExhausted`), about 800 lines.
   - The audit's "350 lines" is optimistic while stitches, legs and decreases stay here.

## Order and risk

- 1 and 3 are independent and safe.
- Do 2 before 4, since the checks read cursor state.
- Do 5 last: it is coupled to project/compile.ts and the join-plan tests (projects/*.test.ts).

Rough sizes: 1 is half a day, 2 is two days, 3 is a day, 4 is a day, 5 is a day. Each needs a run
of the notation, graph and project tests plus the hash comparison.

**Not in scope.** New syntax (3.16) and any of the open questions. Those are decisions that change
graphs and should be made after the split, against the hash comparison.
