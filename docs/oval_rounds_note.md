# Oval start and oval rounds: what the checks need first

_Design note, 2026-12-07, designers stream. Round catalogue #10 (C&D 1915 Figs. 41 and 70). Nothing of
it is built: the designers cannot yet judge an oval honestly, so an oval layer would ship with
flatness verdicts that mean nothing._

## The figure

Rnd 1 `ch L+3, 7 dc in 4th ch from hook, dc in next L ch, 8 dc in last ch, dc in other side of next L
ch, join` (notation 3.9 / 3.13 "other side of the chain"); every later round is plain along the two
straight sides and puts all its increases round the two ends, which grow as half discs (+6 per end
per dc round, +3 for sc). The notation writes all of it today.

## Why the designers cannot judge it now

1. **Analytic flatness.** `spec/flatness.md`, "Known approximations": ovals worked round a chain are
   judged as circles. The circle rule asks every round for 2π·Δρ of new course; a stadium needs
   2π·Δa round the ends and **nothing** along the sides, so the check calls a correct oval a ruffle
   from the second round on, and an oval that grows evenly all round (which does ruffle) "flat".
   `detectStadium` (`core/flatness/corners.ts`) already finds the shape; only the rectangle form
   (`detectStadiumRectangle`, four corner groups) has its own rule.
2. **The designer's own prediction.** The planner (`core/generate/predict.ts`) carries one radius ρ
   per round and the same circle rule; its candidates are scored against it. It needs the same
   stadium rule the analytic check gets, with a state of (straight length L, end radius a).
3. **Repeats and symmetry.** The designers build n identical sectors round a centre (`MIN_SYMMETRY`
   = 3). An oval is two sectors, each a straight side and a half-disc end (D2), with the increases
   spread round each end only. Whether `analyzeSymmetry` reports such a piece as D2 rather than as
   C1 with defects was not checked here; the symmetry owner should say.
4. **Blocking.** `blockFlat` starts from the chart's reference embedding; the chart draws stadiums
   from their chain, but blockFlat judges compression per round against that drawing, and an end
   round that is too full shows only at the two ends. The sim owner should confirm the verdict reads
   ends and sides separately (or say what it reads).

## What the flatness / sim owners would need to add

* A **stadium rule** in the analytic check, for pieces `detectStadium` finds or that declare
  `shape: oval` (a new value of notation 3.11): per round, the course worked round each end against
  π·Δa (+ the end's share of slack), the sides against zero growth (±1 stitch, as a polygon side);
  verdicts per end, as the polygon rule gives them per corner.
* The same rule exported for `predict.ts` (one implementation, as `polygon.ts` is shared with the
  blanket studio), so the planner can solve the increases of an end round flat.
* A symmetry statement for two-sector pieces (D2 / C2) that the declared-symmetry header can name.
* A blockFlat note or test on one oval fixture (C&D Fig. 70 transcribed would do).

With those, an oval layer is small on the designer side: an `oval` centre (Rnd 1 above, L from the
size asked), then the doily layers worked as two sectors with the increases only in the ends.

## Update (designers round 2, 2026-12-07)

The flatness side is now in place: rule v0.4.3 judges ovals (`core/flatness/oval.ts`, spec/flatness.md
"Ovals": side stitches within 10 % or one stitch per side of the round below). Still not built on the
designer side, for these reasons:

* **The planner.** `predict.ts` still carries one radius per round (the v0.3 circle rule); an oval
  layer needs the stadium state (straight length, end radius) there, scored by the same `oval.ts`
  rule, or every increase choice is solved against the wrong target. This is the main piece of work.
* **Two sectors.** The generators build n identical sectors round a centre (`MIN_SYMMETRY` = 3); an
  oval is two sectors (a straight side and a half-disc end each), which the plan / mirror / emit path
  does not yet accept.
* **Symmetry.** Whether `analyzeSymmetry` names a stadium D2 was not settled in this round: a
  hand-written test oval (`ch 13, 7 dc in 4th ch from hook, dc in next 8 ch, 8 dc in last ch, dc in
  other side of next 8 ch`) needs the "other side" wording the notation accepts, which the next round
  should take from a corpus oval (C&D Fig. 70) rather than guess.
