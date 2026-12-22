# E. Charts and the running app (audit 2026-12-22, commit 1ba87e9)

Scripts and screenshots: `E/` beside this file. App findings were run against a production build in Playwright Chromium
(phone 412x915 light, desktop 1280x850 dark/light). To rerun:
`cd app && npm run build -- --outDir <E>/dist`, then `node E/serve.mjs E/dist 4199`, then the script named. Chart scripts: `cd app && npx tsx E/<x>.mts`.
(The scripts hold absolute paths to the auditor's worktree.) No prediction here has been compared with real crochet.

## The findings that matter most

1. **Two open tabs: the older tab silently overwrites the newer work (C1).** 2. **A new release reloads the page while the user is typing, and unsaved typing goes with it (C2).**
3. **When the browser refuses a write, the app still says "Saved" (C3).** 4. **Charts draw every stitch worked between two stitches as worked into the first of them (C4)**, because the
layout looks for a mark the compiler never writes; its tests insert that mark by hand. 5. **The chart's correctness check passes almost any wrong chart (C5)**, and
the app offers two rebuilt vintage doilies whose outer rounds are drawn as a tangle, one with all rounds labelled "Flat" (C6, C7).

## Findings

| id | severity | area | claim | how known | reproduction |
|---|---|---|---|---|---|
| C1 | high | data loss | The same pattern open in two tabs (or installed app plus a browser tab): each tab keeps its own copy and never rereads storage. Typing two characters in the stale tab replaces all work done in the other. No warning. The counter does the same: tab 1 at Rnd 2 stitch 2, one tap in tab 2, tab 1 reloads at Rnd 1. The "Continue" list drops the other tab's pattern (its progress record survives). My yarns, My motifs and tallies are saved whole the same way (read, not run). | ran | `node loss.mjs B`, `loss.mjs D`, `idx.mjs`. Cause: `store/library.ts` hydrates once; `store/persistentState.ts` loads a key once; no BroadcastChannel, visibility reread or `updatedAt` check. The comment in `counter/persist.ts` "a write never clobbers other entries" is false across tabs. |
| C2 | high | service worker, data loss | On the first visit after a deploy the page reloads itself as soon as the new worker activates (`registerType: 'autoUpdate'` + `skipWaiting`, no `onNeedReload`). It hit 3.1 s into typing; the whole line was gone and focus was lost. Text is written only after a 400 ms pause, so continuous typing is unsaved however long it lasts; the `pagehide` flush does not finish on reload or navigation (it did when the tab was closed). | ran | `node sw.mjs`; `node loss.mjs C` (reload: lost; navigate: lost; close: kept). Pause-free typing at 120 ms per key; someone who pauses for 0.4 s loses only the last burst. Fix: pass `onNeedReload` and show "New version: reload", flush first; add a maximum wait to the debounce. |
| C3 | high (rare) | data loss, wording | If IndexedDB refuses a write (disk full, storage blocked), new patterns show the badge **Saved**, the designer says "Saved to My patterns", and after a reload the pattern is "not found". An edit sticks at "Saving…", yet Ctrl+S answers "Saved on this device". The counter shows nothing at all. | ran (put() made to throw QuotaExceededError; a real full disk was not produced) | `node loss.mjs A`, `node ui2.mjs E`. Cause: `create()` does `void writeNow()` with no catch and no `saving` mark; `writeNow` deletes its timer before the write, so the next flush has nothing to do; `setPersistent` only logs. |
| C4 | high | chart shows the wrong place | Stitches worked **between** two stitches are drawn into the first one. `layout.ts:498` handles `part === 'gap'`, but the compiler writes `{node, between}` (`graph/types.ts`); the chart engine (except a refusal in `lobes.ts`) never reads `between`. The type has no `'gap'`: `layout.ts` casts to string. The feature is dead code. | ran | `Rnd 1: mr, 12 dc in ring, join. (12)` / `Rnd 2: *2 dc between next 2 sts* x6, join.`: foot to named stitch 0.00, foot to the gap's middle 0.57 (`between.mts`, `shots/b3.svg.png`). Of 15 shipped files with such stitches, 12 draw them on the first stitch, incl. gap-wheel-28 (56 of 56), gap-shell-rosette-6 (72 of 78), linked-ring-25 (25 of 25) (`betcount.mts`). `ahead.test.ts` passes because it writes `part: 'gap'` into the graph itself. |
| C5 | high | the chart's own check | `chartVerdict` tests one symptom (stems crossing 3+ others) and is not given the pattern, so it cannot check the chart against it. Of 13 kinds of layout (one unchanged) over 93 patterns it caught 0 of 93 for ten wrong kinds, including all stitches at the centre, NaN coordinates, last round missing, half the stitches missing, rounds shuffled, rounds spun off their base, inside-out rounds, and every symbol drawn as dc. It flagged none of the real charts run (421 in `vsgraph.mts`, 321 in `sweep2.ts`, sets overlap), including C6. Issue C-verdict-fans records one gap; this is far wider. | ran | `mutate.mts`, table below |
| C6 | medium | chart | V-stitches worked on the edge of two-sided leaves are drawn exactly on top of each other: `(dc, ch 2, dc)` looks like one dc. Shipped preset `after-vintage-white-mat-leaves-8` Rnd 8: 23 of its 24 pairs are coincident; Rnd 9's sc too. Outer rounds of this one and of `after-vintage-kerzman-leaf-rosette-8` (Rnds 10-11) are an unreadable pile, shown with no notice. | ran | Small case, 8 of 8 pairs coincident: `min.mts` "V on dc edge". `shots/charts1.png` (top left, middle), `shots/mat.png`. |
| C7 | medium | rebuild makes a false claim | The designer's "Reconstruction of Crochet Mat No. 21" labels every round Flat. The 1888 source joins the tips of both leaf layers with a ring of ch-6 loops (its Rnd 7). The rebuild replaces that with tr worked up the sides of the back leaves only, so the front leaves are never fastened. The comparison list goes R6, R8: the joining round R7 is simply absent. It reads "6 of 9 rounds exactly as written, 7 with the same technique" (the 7 seems to include the 6). | ran (screen text), read (both .cro files); that it would not lie flat is inferred | `#/designer?after=vintage-white-mat-leaves-8`, `mat2.mjs` |
| C8 | medium | data loss | There is no way to back up everything: patterns download one at a time; yarns, motifs, tallies and counter progress cannot be exported. The app never asks for persistent storage (`navigator.storage.persist`), so a browser may evict it all. | read (search of `app/src` found neither) | no match for `storage.persist`, `backup`, `Export all` |
| C9 | medium | false alarm / wrong agreement | `Rnd 1: mr, 6 sc in ring. (6)` / `Rnd 2: 12 dc in next st, sc in next 5 sts. (17)`: Editor "Every round lies flat", Blocked "should block flat". The rule judges the round's total length, so a 12-dc fan in one stitch beside five sc passes. Whether real yarn lies flat is untested. For the flatness auditor. | ran | `cro/fan.cro`, `node ui2.mjs C`, `shots/v_all.png` |
| C10 | medium | chart view | The hint "Round numbers appear when you zoom in…" lies over the chart's top (88 % opaque) in the default view, on phone and desktop. It hides the last round at 12 o'clock, where that round starts. | ran, looked | `shots/hint.png`; `.ch-labelhint`, `chart.css:357`. Print hides it. |
| C11 | low | check that always fails | `npm run offline:check` fails on a good build: it wants the toast "Ready to work offline", the app says "Ready to use offline". Offline itself works on all 11 routes tried and after a reload. | ran | exit 1, output below |
| C12 | low | import | A `.crochet.json` is accepted if it has three arrays. Bad references, or no `meta`, are saved as a pattern whose Editor, Chart, 3D and Counter pages all crash to "This page hit a snag". It can still be deleted from the Library. | ran | `node evil.mjs B` |
| C13 | low | old or damaged data | One stored pattern without a `title` crashes both Home and Library, so nothing else can be reached from them. Damaged tallies or yarns crash Tally and Settings with no reset button. No route by which the app itself writes such a record was found. | ran (records edited by hand) | `node old.mjs` |
| C14 | low | share link | The size limit is applied after the whole link is unpacked: a 518 kB link expanded to 400 MB in memory before being refused. It did not crash. | ran | `node evil.mjs A`; `share.ts` `decodeShare` |
| C15 | low | accessibility | Contrast 4.29:1 on the count in the selected filter chip on Vintage (needs 4.5). | ran | `a11y.mjs` |

## Question 6: charts

**Do charts show the pattern's stitches, in the right place and order?** Mostly yes. An independent comparison with the stitch graph
(`vsgraph.mts`: 184 corpus and fixture charts, 237 presets; multi-piece excluded) found no missing node, no wrong stitch type, no bad number and no round out of
order. Nearly every stem starts at its parent stitch. Exceptions: the closing rounds of amigurumi, drawn on a second disc and labelled schematic; 28 stems in three presets
(cat3-spikegather, leaning-wings twice) 1.5 to 1.9 units off; C4 (this script accepts either position, so it does not see C4); and C6. Two sc from different rounds in one space also coincide in `vintage-kerzman-leaf-rosette-8` (16)
and star-petals-8 (8). "Order" was checked by the layout's own course coordinate, not by the drawn position.

**Does the check ever fail a wrong chart?** Only for crossed stems:

```
   0 / 93 caught  unchanged
   0 / 93 caught  every stitch drawn at the centre (0,0)
   0 / 93 caught  coordinates NaN
   0 / 93 caught  last round missing
   0 / 93 caught  every second stitch missing
   0 / 93 caught  each round shuffled (stitches swap places, stems and all)
   0 / 93 caught  each round spun by a random angle (stems and all, off its base)
   0 / 93 caught  round order inside out (radius r -> max-r)
   0 / 93 caught  every stem starts one stitch too far along
  40 / 93 caught  every stem starts three stitches too far along
   0 / 93 caught  every stem to the centre
   0 / 93 caught  all symbols drawn as dc
  89 / 93 caught  stitch tops random within the piece
```
A check given the graph is cheap: each node present, finite, right type; each stem foot within about 1.5 units of its anchor; no two stitch tops coincident. On today's charts
the first three hold everywhere, and the last two name C6 plus the few exceptions above. With the anchor taken as the gap's middle it would also name C4.

**Dead or conflicting rules.**
- Dead: the `'gap'` rules (C4), at `layout.ts` 164, 498 and 3791. No compiled pattern can reach them; only tests that forge the mark do (189 hits).
- Alive only in tests: four special cases never ran on 441 charts (corpus, spec, presets) nor on 321 (corpus, spec, 20 seeds of each of six generators), but do run in the chart tests: rings leaning
  over to the ring they join (`layout.ts` 2092), a ring turned to face its join (2183), the chain that dips under such a join (2895), and the quarter-fan shell at a short row's end (1377). They serve hand-written cases only.
- About 11 % of the chart code never ran on real charts. That figure includes the notation 3.17 marks, tier views and yarn colours, which other callers use, so it is not all dead.
- Conflict: rules that place stitches on a leaf's outline take over V-stitches and drop their spread (C6). No systematic hunt for conflicts was made; `layoutChart` is one function of about 3,100 lines
  (`layout.ts` 169 to 3270), which makes that hard to rule out.

## The app: what was tried

Checked, found nothing wrong: all 18 main routes in both sizes and themes, no console errors and no sideways scrolling; `.cro` export identical to the source; share link round trip (533 characters for the simple doily);
script tags in titles and colour names of a shared pattern do not run; a 1.2 MB pattern and a 40,000-stitch round in links show their page in about a second (the end of the 1.2 MB check was not timed); not-JSON, binary and empty files do not crash;
counter keeps its place when a round is inserted after the finished ones; US/UK setting is applied to chart and counter and labelled on the pattern text; damaged settings do not crash;
keyboard reaches every counter control with a visible focus; no unnamed controls; editor, chart and 3D agree on a strongly ruffling pattern (`cro/hyper.cro`).

## Raw output (excerpts)

```
loss.mjs B:  tab1 stored? true | tab2 shows tab1 edit after focus? false | after 2 chars in tab2, tab1 text survives? false rows 1
loss.mjs C:  reload last words kept? false | close last words kept? true | goto last words kept? false
loss.mjs A (put throws):  edit when full: "Saving…"  after ctrl-s toast: [ 'Saved on this device' ]
                          create when full: "Saved\nchecks out"   after reload: Pattern not found
ui2.mjs E:   toast [ 'Save', 'Saved to My patterns' ]   PAGEERROR: full
sw.mjs:      page reloaded by itself? 3141 ms after typing began; navs 1 new version? true
             text in box tail: "Rnd 1: mr, 6 sc in ring. (6)\n"   focus BODY
idx.mjs:     continue list has simple doily: false | flat dc: true
offline-check: offline ✓ (11 routes, reload) ... Offline check failed: no "Ready to work offline" toast   exit 1
min.mts:     V on tr edge coincident 8 | V on dc edge coincident 8 | V on sc edge coincident 8
chart tests with probes: 747 passed; HIT-gap 189, podface 48, bow 24, ringlean 24, quarterfan 8   (probes removed)
```

## Not looked at

Firefox, Safari and real phones; a real full disk; screen reader use; the multi-piece chart (assembly) against its graph; PNG export and print; the pixel, blanket, motif, edging and amigurumi designers beyond opening
them (one automated tour each); 3D behaviour on large pieces; updating with several tabs open. A chart's looks were judged by eye on about ten charts only. UTF-16 files import, but what they turn into was not examined.
