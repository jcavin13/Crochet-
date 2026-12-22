# core/generate — the round designers' generators

Pure TypeScript (no React, no DOM). The doily, mandala and oval designers write their patterns here;
the snowflake designer lives in `snowflake/`, the edging designer in `core/edging`.

## Seed contract (decision 65)

- **Pattern text is what is kept.** Saved designs, share links and the curated presets store pattern
  text; the presets are frozen in `data/presets/` (`npm run presets:freeze -- --check` verifies each
  snapshot against its recorded hash and the stitch graph it compiled to, recorded in
  `app/src/app/frozen/compiled.json`; it never re-runs a generator). A generator may therefore change.
- **A seed is deterministic within one app version only**, and the pages say so.
- A spec's `engine` level (types.ts `Engine`) selects generator fixes. Each designer has one
  "surprise me" sampler, which turns a seed into a spec; its `version` is recorded but no longer
  selects anything.

## Doily version 9, engine 9 (audit 4, 2026-12-22)

What new doilies use now: "surprise me" **version 9** on **engine 9** (`LATEST_ENGINE`). The mandala
stays at version 6 on engine 8. Doily version 8 was removed with its seeds; designs made by layers or
kept with an engine below 9 are made exactly as before.

- **Stitch heights bind (`heights.ts`).** Heights switched off reach the planner as `style.only`: a
  candidate that uses another is not offered, and the zone grammar draws only layers with a form in the
  heights allowed (`layerFits`, table `NEEDS`). Before, `style.heights` was a preference two layers
  read. What counts as what: chain loops are held by sc in any design; popcorns, bobbles and clusters
  are dc, puffs hdc, dtr and taller tr. Where layers are already chosen (by hand, a preset, "more like
  this") a round with no form in the heights keeps its own, and `straysOf` names it for the page.
- **No crowded magic ring.** A first round with more stitches than a ring can hold is worked into a
  ring of chains, whichever heights are allowed.
- **Rounds are finished rounds.** `rounds: [lo, hi]` counts rounds as the pattern numbers them, 3 to 30
  (`ROUNDS_MIN`, `ROUNDS_MAX`), 12 to 18 by default; it counted layers, a layer being one to five
  rounds. `size.ts` `cutToRounds` cuts the draft; the judge prefers a draw in the range, and a miss is
  written in the notes. With a size, the size decides.
- **Texture is drawn, not a tie-break.** `lacy` weighs dense zones against open ones and, near the lacy
  end, opens closed rounds between them (`airier`).
- **Independent of what was made before.** Cache keys hold everything the value depends on;
  `order.test.ts` makes every designer's designs forwards and backwards in fresh modules and compares.
  Snowflakes keep one grown body per set of rounds and start every arm length's pull from the same
  reference pull. A new module-level cache belongs in that test.
- **Cost.** Candidates write their stitches and symmetry model when read (`LazyCandidate`), and the
  plan the judge settles on is compiled once. The designs are the same.
- **`watchWork`** tells a listener how many draws and layouts have been made (the designers' progress
  line). It only listens: no design depends on it, or on the clock.

## Doily version 8, engine 8 (issues G10, G12; 2026-12-11)

What new designs used: doily "surprise me" **version 8** and mandala "surprise me" **version 6**,
both on **engine 8** (each the previous version's draws and judge on the new engine),
edging generator 3, the oval generator.

- **Why doilies at a size lost the mirror (G10).** Measured with `generator-stats.ts` (doily, 15 cm,
  seeds 1–200, the first planned round whose mirror model is lost): rays 28, petal ring 12, wedges 10,
  covered 9, filler 8, star lattice 5 of 81 losses; 28 at round 3 alone, all the same case. A hub or
  solid round that doubles (`2 dc in each st`) leaves every mirror axis between two stitches (an even
  repeat with centre odd); a one-stitch ray with a skip beside it, a single loop anchor, an odd wedge
  or a petal on one stitch can only sit on an axis through a stitch, so the layer had no candidate
  that kept the mirror. Without a size the judge drew again until a draw kept it (71 %); with a size
  each draw costs the size cut's plans too, so the judge stopped at the first flat, fitting draw.
- **Engine 8** adds candidates, only where the round below keeps an axis: rays side by side (no skip),
  loops anchored by `sc in next 2 sts` (`covered`, `net`), star-point and counterchange wedges and
  parallel petals centred on every axis (`symWedges`, a leading skip). Engine 0–7 output is unchanged
  (200-seed hashes at 15 cm equal). Doily version 8 = version 7's draws on engine 8; its judge
  keeps drawing while the best draw is flat but misses the size by more than 10 % (`FIT_PLANS` 150).
- **Hand-off and determinism.** A result handed from the sampler to the page (`handOffResult`) now
  counts the plans it cost when taken, so a second "surprise me" of a seed in one session gives the
  same design as the first.
- **Ovals (G12).** An end's increases are spread symmetrically about its middle (an odd count on an
  even end, which cannot be, costs a little), the side beads land alike from either end of the side,
  a skip past an end's middle is written `sk next st, dc in next st, ch 1`, picots are placed within
  each side and end symmetrically, and the chain space after an end's last bead counts with the side.
  All three oval presets and 118 of 120 grid ovals read and declare D2 (before: none; C2 or no
  header). The frozen oval presets keep their text.

Numbers before → after (doily, the page's defaults, seeds 1–200; same shared machine): see
`docs/generators_v7_plan.md` "Follow-up G10 / G12".

## Generators v7 (seed contract phase 2, 2026-12-10)

What new designs used: doily "surprise me" **version 7**, mandala "surprise me" **version 5**, both on
**engine 7**; edging **generator 3** ("surprise me" version 6); the oval generator. See
`docs/generators_v7_plan.md` for the measurements.

| Piece | File | What v7 does |
|---|---|---|
| Engine 7 search | `generate.ts` `planSearch7`, `realMissesOf` | every plan is judged by the displayed flatness rule (v0.4.4) on its compiled rounds; backtracking mends those rounds and keeps the mirror; no rotation-only re-plan. The closed-form predictor (`predict.ts`) still ranks a round's candidates. |
| Mirror-aware layers | `vintage/layers.ts` (`covered`, `net`), `mandala/zones.ts` (`rays`) | anchors and rays placed at every arrangement symmetric about the axes the round below keeps |
| Size budget | `size.ts` `cutToSize` | the draft is planned once; the cut whose finished radius (tail and edge planned on top) lands closest to the size wins |
| Samplers | `random.ts` `randomSpec`, `judgeDraws`; `mandala/random.ts` `randomMandala` | mirror chosen once per seed; draws ranked by rounds off flat, size within 10 %, mirror kept, distance to size |
| Edging heading | `core/edging/crosswise.ts` | `2 sc in each of next 8 row ends` (gen 3) |
| Oval header | `oval.ts` | symmetry read with the foundation chain as a line; rule v0.4.4 |

`npx tsx scripts/generator-stats.ts --designer doily|mandala|snowflake [--size cm] [--seeds a-b]`
measures mirror share, size error, flatness (v0.4.4), chart tangles and time per sample.

## Older versions

Removed on 2026-12-11: doily "surprise me" version 7 and mandala version 5 (their draws live on in
doily version 8 and mandala version 6, on engine 8).
Removed in generators v7: doily "surprise me" versions 1–6, mandala versions 1–4 (and the mandala
page's four style tabs), edging versions 1–5. A saved page opens on the one sampler left; a saved
pattern keeps its text.

Kept:

- **Engine levels 0–6** in the planner. The presets, recipes, "after this vintage piece"
  reconstructions and saved designs carry them in their generator input. A preset's text is frozen in
  `data/presets/` whatever the engine does.
- **"Regenerate with the latest designer"** (`app/frozen/latest.ts`, issues G9) never reruns a saved
  design's own engine: a "surprise me" design saved with its page settings (seed, size, symmetry…)
  is drawn again by today's sampler; a doily or mandala saved with its layers only ("Re-solve its
  layers with the latest designer") keeps the layers and is solved on `LATEST_ENGINE`; an edging is
  written by the latest edging generator. Always a new copy; the saved text is never replaced.
- **`testing/fuzz.ts`**: the first doily grammar (versions 1–3) and the mandala band grammar, as test
  inputs only — the planner tests' broadest source of engine-0 designs. Not exported, not on any page.
- **`GRAMMAR`** in `random.ts`: no sampler draws from it; the layer suggestions rank with it.
- **`skipsp.specs.json`**: six specs from the removed doily v6 / mandala v4, kept as a regression
  test (round3.test.ts).
- The snowflake sampler (versions 1 and 2) and the motif and blanket samplers were not changed.
