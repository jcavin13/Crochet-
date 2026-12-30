# Moving a designer to the new page: the brief

The owner has the new page layout live on lace balls and ornaments, shawls, hats and stuffed animals, and wants the other designers to follow
(2026-12-28: doilies, mandalas and snowflakes, live; 2026-12-29: granny squares, blankets, edgings, live; 2026-12-30: amigurumi, name snowflakes, pixel pictures). Pictures go to the owner before anything goes live. One person works on one page, in an own git
worktree and branch.

## Read first
- `app/src/app/DesignerShell.tsx` and `designerShell.css`: the shared page. The comment at the top is the design.
- Pages that have it: `features/designer/` (doilies: many premade designs, a worker, a list of rounds that open), `features/designer/mandala/` (colours), `features/hats/` (made at once, a drawing as the piece), `features/shawls/`, `features/animals/`, `features/balls/`. See `git log --merges --grep=shell-` for how they were moved.
- `app/src/app/PatternToRead.tsx`, `app/src/app/pageTerms.tsx`, `features/chart/ChartSheet.tsx`.
- `docs/decisions.md` rows 158 to 168, `app/src/features/README.md`, `docs/audit/2026-12-25-design-review/` (PLAN.md; findings F2 to F4 in REPORT-fable.md; the sketch).
- Your own page's folder, whole.

## What the page must be
In this order: title with Crochet it, Print, Save and "…"; what to make (KindRow), if the page has that choice; the piece with Surprise me, Undo
and Redo on it, name and size in one line; safety or warning in one line; trouble, if any; the premade designs in one row, "All" opens them;
then the tabs Change it, Pattern, Chart, and the page's own after them. Settings are Folds that show their present answer when closed.
The written pattern is set for reading (PatternPanel). The piece stays in sight while settings scroll.

Nothing the page can do now may be lost. Before you change anything, write down everything it offers (every control, note, warning, tab, button,
print, link in, address parameter, keyboard key), and at the end account for each one: where it is now, or why it went.
Safety words keep their whole meaning and must be at least as easy to find as now.

## Amigurumi, name snowflakes, pixel pictures: decided
- **Amigurumi** (`page="amigurumi"`): the piece is the shape as it will be turned out (the preview, or the 3D view where it is there at once). "A shape" and "Gauge calculator" are the KindRow (`?tab=gauge`); the calculator has no piece and keeps a plain page of its own under the same title and row. The outline one draws (`ProfileEditor`) is the first fold, open: dragging a point must show on the piece at once and must not fight with scrolling on a phone. The line that leads to whole animals stays.
- **Name snowflakes** (`page="names"`): the field for the name is what one comes for, so it stands where other pages have the KindRow, above the snowflake, with its sentence about privacy; what cannot be read is said right under it. The piece is the snowflake in yarn on its night blue, the lit letter included. "What each letter did" is the first tab ("Letters"), then Pattern, Chart, and the page's own (pinned out in 3D, template, thread); the card and the sheet for the family are choices under Print and have a place of their own to be made. There is no Surprise me and no premade design: leave those places out. The name never goes into an address, a file name one did not ask for, or anywhere off the device; all that the page promises about that stays true and stays in sight.
- **Pixel pictures** (`page="pixel"`): Flat and Round are the KindRow. The piece is the picture, with the switch it has now between squares and yarn. Painting is work for the whole screen: a clear button on the piece ("Paint", or a tap on the picture) opens a room of its own that fills the screen, with the grid as large as it can be, the tools and colours within reach of a thumb, Undo, Redo and Done; Escape and the phone's back button leave it, and nothing is lost either way. On a computer the same room, or the grid beside its tools if that is better: judge by using it. Every tool, key and gesture of now stays. What is not painting (technique, size, colours, yarn, repeats, borders and so on) are Folds under "Change it".
- Nothing of what is decided for the pages before is undone. No modes with a page each; plain words first; a stored page opens with the same pattern.
- Who may change what: `features/amigurumi/`, `features/names/`, `features/pixel/`, each its own. Other pages import from your folder too (`grep`; the names' `yarn2d.ts`, the pixel's `yarnNeeded.ts` among them): what they use stays. From other folders take what is there, or make your own.
- `YarnPanel`, `PatternPanel`, `ChartSheet`, `DesignRow`, `Fold`, `KeptFold` and `Paper` of the pages before are there to be used.
- A style that changes a `.ds-` part stands under a class that only your page carries. A page whose cards are line drawings sets `--ds-card-ground: var(--surface-2)`.
- Look at the finished page in every state it can have, also after the work in the background is done.

## Granny squares, blankets, edgings: decided for all three (done)
- The piece is the drawing that is there at once: the square in its colours, the blanket as its preview shows it, the edging's chart as a strip. It fills its place, whole and still; the large chart to move about in is in the Chart tab. No new way of drawing is made now. Wide or tall pieces use their place well, also in the small strip on a phone.
- Granny squares are two things on one page: one square, and squares laid out. They stand in a KindRow ("One square", "Laid out", or better words you find), each in the shared page with its own piece, tabs and prints; `?tab=layout`, the round trip between the two ("Use in a layout", "Edit this one", "Back to the layout") and My motifs all stay.
- Blankets are made in rows, in the round or from squares: that choice is the KindRow. The steps with numbers become Folds that show their answer; colours and stripes come early, and changing one shows on the piece at once.
- Edgings: an edging or an insertion is the KindRow. Every row is one line that opens on a tap, as the rounds of a doily do.
- No modes with a page each: premade designs are the row and "All"; Surprise me is on the piece and has a fold with its number and choices. What is stored is read as before; a stored page opens with the same pattern.
- Plain words first, exact ones in the detail.
- `page` of the shell: `motifs`, `blanket`, `edging`.
- Who may change what: `features/motif/`, `features/blanket/`, `features/edging/`, each its own. What they import from `features/designer/` (`DoilyDesigner.tsx`, `contract.tsx`, `guard.tsx`, `designer.css` and so on) belongs to nobody now: make your own in your folder, or add something optional and small, and say so. Other pages import from your folder too (`grep`): what they use stays.
- A style that changes a `.ds-` part stands under a class that only your page carries (`designerShell.test.tsx` asks it). A page whose cards are line drawings sets `--ds-card-ground: var(--surface-2)`.
- Look at the finished page in every state it can have, also after the work in the background is done: a fault once went live because the picture was taken too early.

## Doilies, mandalas, snowflakes: decided for all three (done)
- The piece is the drawing that is there at once: the doily's chart, the mandala's rings or chart in its colours, the snowflake's own picture. It fills its place, whole and still; the build-up slider and the large chart to move about in are in the Chart tab. No new way of drawing is made now.
- What stands under the picture says "lies flat" (or not) once, with rounds and size. Every round is one line in Change it, its numbers open on a tap.
- "Repeats around" keeps its stepper in sight; the numbered chips, mirror symmetry and the like come after it in the same fold.
- The ways to work (building it, a random variation, the premade designs) are no longer modes with a page each: premade designs are the row and "All"; Surprise me is the button on the piece and a fold with the variation's number and choices. What is stored (`mode` and the rest) is read as before; a stored page opens with the same pattern.
- Plain words first: "12 repeats", not "12-fold symmetry"; "Try another", not "seeded". Exact words may stand in the detail.
- The three kinds stand in the KindRow that `designer/index.tsx` hands in (`kindSwitch`): put it into `kinds` as it is.
- `page` of the shell: `lace`, `mandala`, `snowflake`.
- Who may change what: `designer/*` (all files directly in it, also `DoilyDesigner.tsx`, `LayerBuilder.tsx`, `Suggestions.tsx`, `designer.css`) belongs to the doily; `designer/mandala/` to the mandala; `designer/snowflake/` to the snowflake. The other two need something changed there? Make your own in your folder, or add something optional and small, and say so. Many pages import from `DoilyDesigner.tsx`, `contract.tsx`, `guard.tsx`, `yarn.ts` and `designer.css`: what they use stays. The doily keeps every export that others import.

## Rules
- Only the page changes. Nothing in `app/src/core/`, `data/`, `spec/`, `lab/`, `app/src/app/frozen/`: same design, same pattern text, same saved form, same storage key, so that what people have saved or half made opens as before.
- Never skip, weaken or delete a test to get green. A test that describes the old page may be rewritten to ask the same of the new one; list each in your report with old and new.
- `DesignerShell.tsx`, `designerShell.css` and `PatternToRead.tsx` are shared: change them only if your page truly cannot do without, only by adding something optional, as small as possible, and say so in your report. The pages that have the layout must look and act as they do now.
- `grep` for a class in the whole app before you take a style away.
- Units, US/UK terms, dark mode, text size "Larger" (chosen in Settings), left-handed where it applies, keyboard and screen reader names all work as before.
- Words for people who crochet: short, plain, concrete, no jargon of ours. Mandalas are geometry only, no sacred imagery.
- No personal name, address or other private detail in any file, commit or picture. Do not open `/root/.claude/uploads`. Nothing from the internet is needed.
- Four cores are shared by four people. Run only the tests you need (`npx vitest run <paths>`), in parts of under two minutes, one at a time. Do not run the whole suite; the lead does. Print exit codes: a command cut off by a time limit is not a pass.
- `app/node_modules` is a link shared by all: never install or change anything in it.
- Stop only processes you started, by their id; never pkill. No bare `git stash`. Do not remove anything you did not make.
- Commit in small steps on your own branch, early and often. Do not push, do not open pull requests, do not touch other worktrees. Do not edit `docs/decisions.md`, `docs/issues.md`, `docs/handoff/RESUME.md` or `features/README.md`: put what belongs there in your report.
- Commit messages end with:
  Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01UMQowqdXjqFEaWJpRQsUYC
- If something is refused by a permission or a safety check, do not work around it: go on without and say so.

## Look at it, really
Build your worktree to your own folder in the scratch folder you are given (`npx vite build --outDir <folder>`, check the exit code) and serve it on your own port; the live
version is built there too (`live-dist`), for "before". `lib.cjs` opens a phone (390 x 844, touch) or a computer (1440 x 900).
Look at your own pictures and mend what looks wrong: phone, computer, phone on its side (844 x 390), tablet (820 x 1180), dark, "Larger" text, 320 px wide.
Measure: nothing wider than the screen; the piece starts within the first phone screen; no page errors; the picture stays in sight in Change it;
changing a setting is no slower than before.
Walk through once on the phone size: pick a design, change three settings, Undo, Redo, Surprise me, Pattern, Chart, Crochet it, back, Save, open the saved one again.
Try the prints (`page.pdf`) too.

## Hand over
In your scratch folder's `owner/`: `1-phone-before-and-after.png` (first screen and changing it, before and after) and `2-computer-before-and-after.png`, each with a short
label over every picture (`compose.py`), at most 2400 px wide.
Report, short: branch and last commit; what was checked and what came out, with numbers; the account of everything the page offered; tests rewritten; shared files changed; what
you are unsure about or what looks worse than before. Say plainly what was not checked.
