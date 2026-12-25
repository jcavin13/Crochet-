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

## The page (`#/animals`)

`compare.jpg`: feet, wings, spout and the sheep's faces, both ways. `surprises.jpg`: twelve draws in a row as they came. (`animals.jpg` and `choices.jpg` are from before the page: round feet, small wings, no spout.)

Scripts in `page/`, run from `app/` with `APP=$PWD DIST=<a build>`; the browser scripts start their own preview and take a `PORT`.

| file | what it is |
|---|---|
| `every.cjs` | every choice of every animal clicked once: errors, sideways scrolling, bad patterns, time to the new picture (`FAST=1`: without waiting for each picture) |
| `keys.cjs`, `focus.cjs` | the page with the keyboard alone; is what has the focus ever covered on a phone; turning it while the next one arrives |
| `flow.cjs` | save, open in the 3D tab, counter and editor, come back, open again from My patterns |
| `switch.cjs`, `differ.py` | each animal opened by itself and reached from another in the same picture: the same pixels? |
| `twins.mts` | does each left part stand like its right twin, over many draws and all kinds of ears |
| `crowd.mts`, `noroom.mts`, `mutate-face.py` | is anything on a face nearer to another thing than it should be, by real distances (`core/animal/onFace.ts`): animals as they come, every single choice, all corners of the sliders, yarns, surprises; draws that end in "no room"; the planner broken on purpose |
| `gap.mts` | free space between the eyes and the muzzle on the solved animal |
| `mutate.py` | the code broken in one place at a time, on a copy: do the tests notice? |
| `warm.mts`, `big.mts`, `hash.mts` | begun from its outline against begun from its counts; the largest sizes; every single choice before and after a change of the view |
| `pics.cjs`, `sheets.py`, `look.cjs`, `print.cjs`, `sharp.cjs`, `ulp.mts`, `time.cjs` | pictures, paper, sharpness after turning, last digits of sines, times |

What was found by using it, and is mended:

* **Marks hung in the air.** When one animal takes the place of another in the same picture, an object that had been an eye was used again for the mouth and kept the eye's place: the whale's mouth hung above it.
  No check saw it, for each animal by itself was right; twelve surprises side by side showed it. Now each mark says its own place, and `toy.test.tsx` changes from one animal to the next.
* **An ear lay down while its twin stood.** A wide upright ear touches the head beside its seam. The view turned it back to get clear, without an end. 24 pairs of 899 did not match before, 6 after (the whale's jets, two bunnies' inner ears).
* **Eyes under the muzzle** when either was made large (up to 4 mm deep), and in many surprises.
* **Things on a face lay in each other.** A person saw a sheep's cheeks in its eyes (surprise 998017). Measured everywhere: 105 of 400 surprises, 542 of 812 corners of the sliders, 61 of 263 single choices, and the dragon
  and the penguin as they come. Each part had a fixed place and only the eyes looked at the muzzle. Now all of them ask for room (`room.ts`): none left in 16 + 263 + 800 surprises + 812 corners + 189 in other yarns and sizes.
* **The disc inside an ear** was wider than a pointed ear, and sat one stitch beside the middle.
* **On a phone 48 of 70 stops of the Tab key lay behind the picture or the bottom bar;** now none.
* **A whale of 23 cm took 37 s,** now 3 s: each part is begun from its outline.
* The arrows that turn the animal looked like undo; hanging ears were a dog's brown on every animal; a slider that changes no stitch now says so.

In numbers, on the final build (headless browser drawing without a graphics card, four cores shared with other work, so slower than a real computer):

* Every choice of every animal clicked once: 864 on a computer (1440 × 900) and 864 on a phone (390 × 844). No error, nothing to scroll sideways. These two runs did not wait for each picture; the run that did
  (bear, dragon, whale: 152 changes) had the new picture 1.1 s after the click in the middle, 2.9 s in the slowest tenth, 7.3 s at most (the first dragon). The pattern is there after about 0.3 s.
* All sixteen animals reached from another one in the same picture: at most 9 pixels differ from the same animal opened by itself.
* `mutate.py`: 13 faults put into the page and the core, 12 noticed. The one that is not changes the time a shape takes, not the shape. One more was missed at first and got a test (two designs that differ in their feet sharing one remembered shape).
* Existing patterns against `engine-merge` (`same.mts`): graph, chart, yarn, counter and solved positions of 146 patterns are the same to the last bit. 267 presets match; 1345 texts keep graph and messages.

## Not checked

No animal has been crocheted. The sizes come from the estimated stitch sizes of the yarn sets, which are for ordinary fabric; a toy is worked tighter and comes out smaller. How far the start of a spiral wanders depends on
the hand, which is why the pattern gives distances and asks for a thread up the front.
