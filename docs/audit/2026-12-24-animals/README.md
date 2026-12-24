# Animals: parts, sewing lines and the stuffed animal in 3D (2026-12-24)

The code is `app/src/core/animal/` (design to pattern), `app/src/core/project/sewing.ts` (the sewing lines), `app/src/core/sim/toy.ts` (the animal put together).
The rules are in `spec/project.md` 3.y, what the view assumes in `spec/physics.md` 7.7, matters of taste in `docs/overnight/NOTES.md`.

Scripts run from `app/` with `APP=$PWD npx tsx --tsconfig tsconfig.json ../docs/audit/2026-12-24-animals/<script>`. The two that compare need the code from before
(`git archive a73fb49 app data spec docs`, unpacked to `OLD`).

| file | what it is |
|---|---|
| `animals.jpg`, `choices.jpg` | all sixteen animals, and twelve with other choices, from the front, at three quarters and from the side, in the app's own 3D page |
| `labels.mts`, `variants.mts`, `mixed.mts`, `vlabels.mts`, `page.cjs`, `sheet.py` | the patterns, the pictures, the sheets |
| `proof.mts` → `proof.txt` | old compiler: every text with one of the new lines was an error |
| `same.mts` | old code against new: graph, chart, yarn, counter and solved positions of 145 existing patterns, bit for bit |
| `before.cjs` → `views.txt` | old build against new build: pictures and words of the 3D page for six existing patterns, byte for byte |
| `size.mts` → `sizes.txt` | asked, planned and solved height, the lowest point of each part, stitches inside other pieces |
| `warn.mts`, `opts.mts`, `mix.mts` | animals, sizes and yarns; every single choice; random mixtures: does each compile without a word, at its size? |
| `uk.mts` | US to UK and back: the same sewing |
| `mutate.py` | the code broken in one place at a time: do the tests notice? |

## What was found

* **Nothing that existed changes.** 1345 texts keep their graph and their messages (`app/scripts/notation-identity.ts`); 145 patterns keep every number; six pages keep every pixel and word;
  243 presets match their frozen text. With the compiler from before, 0 of 23,080 texts with a new line in them compiled.
* **Compiles.** 288 combinations of animal, size and yarn: no message, but for two that are refused on purpose (under 5 cm). 857 designs with one choice changed: none. 1000 random mixtures with proportions
  from 0.75 to 1.35: one, a back wing over a thick tail, and the pattern says so.
* **Size.** The head's top is within 4 % of the height asked in all 34 cases solved. No stitch of one piece lies inside another.
* **Broken on purpose.** All 22 faults put into the code were noticed. Three were missed at first and got tests of their own (an edge that does not lie on its surface, a part that does not rest, a patch that sinks in).
* **The other tabs.** The chart of a whole animal was refused at first (parts on top of each other, narrowing rounds taken for faults); it is now a sheet with every part beside the next. The counter goes through the parts
  and ends with the list of sewing lines. US and UK texts carry the same sewing.
* **Read as a crocheter** (bear, sheep, penguin): two faults no check had seen. The penguin's safety eyes go through the patches and the body, and the body was closed before the pattern came to them; the pattern now
  stops for them while the head is open, and a test looks for that in every animal. "11 stitches lie between the arms" counted one too many.

## Not checked

No animal has been crocheted. The sizes come from the estimated stitch sizes of the yarn sets, which are for ordinary fabric; a toy is worked tighter and comes out smaller. How far the start of a spiral wanders depends on
the hand, which is why the pattern gives distances and asks for a thread up the front.
