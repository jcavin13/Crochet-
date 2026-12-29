# app/src/features — one folder per page

Each feature is a lazily loaded page: `src/features/<name>/index.tsx` with a **default export**
(a React component, no props). Every address is listed once, in `src/app/routes.ts`
(`ROUTE_TABLE`); `App.tsx` builds the router from it. The five bottom tabs and the pages under
each live in `src/app/nav.ts`. Old addresses that moved are redirects in the same table, and
`src/app/routes.test.ts` lists where every old address lands.

| Tab | Route | Folder | Page |
|---|---|---|---|
| Home | `#/` | `gallery/` | Home: go on where one stopped, my patterns, what one can make in pictures (`app/makes.ts`, `MakeCards.tsx`), ways to bring a pattern, short rows of examples, lace balls and vintage patterns |
| Patterns | `#/library` | `library/` | My patterns, the examples, the way to the vintage ones; the tab always leads here |
| Patterns | `#/vintage/:slug?`, `#/techniques` | `gallery/vintage/` | Vintage patterns and their techniques |
| Settings | `#/help/notation` (`#/help` redirects) | `about/NotationGuide.tsx` | Help and words, how to write a pattern; `?at=<word>` |
| Patterns | `#/shared?p=…` | `shared/` | A pattern shared as a link: the link carries the text itself (`store/share.ts`, decision 67) |
| Patterns | `#/paste` | `paste/` | Paste in a pattern written in ordinary words (`core/paste`, `docs/paste.md`); `?pattern=<id>` shows the words a saved pattern was read from |
| Design | `#/design` | `gallery/DesignHub.tsx` | Everything one can make, in pictures, in the groups of `app/makes.ts`; pictures: `scripts/design-cards.mjs` |
| Design | `#/designer?kind=doily\|snowflake\|mandala` | `designer/` | Round lace designers (one route, told apart by `kind`) |
| Design | `#/motifs`, `#/blanket`, `#/edging`, `#/amigurumi` | `motif/`, `blanket/`, `edging/`, `amigurumi/` | Other designers |
| Design | `#/balls` | `balls/` | Lace balls (`core/ball`): works in Web Workers (`work.ts`, `useBall.ts`; the next surprise ahead of time: `ahead.ts`), shows the quick drawing (`drawing.ts`) at once and then the "On a ball" view; `?design=<id>` opens a design, `?saved=<id>` a saved ball |
| Design | `#/shawls` | `shawls/` | Lace shawls (`core/shawl`): in the shared `DesignerShell`, the shape first (`KindRow`); pictures of the designs by `scripts/shawl-cards.mjs`. The picture is wide and low: `shawls.css` sets its height and what stands above the shawl. The plan and its quick drawing come from `shawl.worker.ts` at once; the trial on the blocking board (`trial.ts`) is the 3D view's own solve, run once in `sim/sim.worker.ts`, and gives both the verdict with the measures and the 3D picture (`SimView` prop `solved`). Its own tabs: pinning plan, yarn; `?design=<id>`, `?saved=<id>` as for the balls |
| Design | `#/ornaments/:shape?` | `ornaments/` | The other lace ornaments, on a cone, a bell, an egg or a jar (`core/form`), one page with the lace balls: the choice of shape (`ShapeBar.tsx`) stands on both, in the shared `DesignerShell`. Built as `balls/` is, whose styles and 3D layers it shares; the worker's room (`room.ts`) serves both. `FormSheets.tsx` prints the card of a cone at true size; `?design=<id>`, `?saved=<id>` as for the balls |
| Design | `#/names` | `names/` | Name snowflakes (`core/name`, docs/christmas/NOTES-name-snowflakes.md): one field, the snowflake that spells the name, what each letter did, the pattern, a family sheet and a card to fold. Design and picture come from `names.worker.ts`; `yarn2d.ts` draws the pinned piece with the 3D view's own pen on a canvas. The name is never put into an address; `?saved=<id>` as for the balls |
| Design | `#/animals` | `animals/` | Stuffed animals (`core/animal`): plans, checks and shapes in a Web Worker (`work.ts`, `useAnimal.ts`), every part remembered by its rounds; one 3D picture for the whole visit (`AnimalView.tsx`, `Scene3D` `keepView`); `?animal=<name>` starts with one, `?saved=<id>` opens a saved one again. Pictures: `scripts/animal-cards.mjs` |
| Design | `#/village` | `village/` | A tiny village (`core/village`): ready villages, "Surprise me", pieces to add and move in one 3D scene (`stage.ts`, plain three.js; one drawing per different piece, shared budget), the list of everything to make, a booklet. Pieces are worked out in a Web Worker (`build.ts`, `useBuilt.ts`); `?ready=<id>`, `?number=<n>`, `&at=day`. Pictures: `scripts/village-cards.mjs`. `Laid.tsx` is the 3D page of its patterns. Notes: `docs/christmas/NOTES-tiny-village.md` |
| Design | `#/anything` | `anything/` | Patterns from a drawn outline or a 3D model (`core/anything`): the sheet to draw on (`Pad.tsx`), the model (`View.tsx`), all work in a Web Worker (`work.ts`, `useAnything.ts`), the piece put together from its text and compared with the wish; `?shape=<id>`, `?model=<id>` start with one of the app's own. An opened file is never stored |
| Design | `#/maths` | `maths/` | Mathematical pieces (`core/maths`): coral, bands with twists, a Klein bottle, rings with holes, knots, links, surfaces on knots. Patterns and shapes in a Web Worker (`work.ts`, `useMaths.ts`); the numbers under the picture come from the stitch graph and from the solved shape (`core/maths/facts.ts`); `?piece=<name>` starts with one, `?saved=<id>` opens a saved one. The 3D view of the pattern pages knows them again by `source:` and stitches (`InSim.tsx`). Pictures: `scripts/maths-cards.mjs` |
| Design | `#/hats` | `hats/` | Hats from the crown down (`core/hat`); its own side drawing (`drawing.ts`) shows folded ribs, rolled edges, stripes and textures |
| Patterns | `#/editor/:id?` (`#/pattern/:id?` redirects) | `editor/` | Workspace view "Editor" |
| Patterns | `#/chart/:id?` | `chart/` | Workspace view "Chart" |
| Patterns | `#/sim/:id?` | `sim/` | Workspace view "3D"; draws as yarn (`yarnFrames` → `yarnPaths` → `yarnScene`) or as a stitch map (`look.ts`). A hat of the designer is known by its `source:` line and its stitches (`hat.tsx`) and opens filled out, here and beside the counter |
| Patterns | `#/sim/:id?grow=1` | `film/` | "Watch it grow": the time-lapse of any pattern, forwards or unravelling, saved as a film on the device. `GrowButton` opens it anywhere a pattern is shown (3D page, 3D controls, designers, finished counter); see `docs/christmas/NOTES-time-lapse.md` |
| Counter | `#/counter/:id?` | `counter/` | Counter and crochet along: the words, and beside them the chart or the piece in 3D as far as it is made (`counter/along/`, `core/along`, docs/crochet_along.md) |
| Settings | `#/settings` (`#/about` redirects) | `about/` | Settings, My yarns, privacy, about |

## The designers' shared header and the search

- Every designer page begins with `DesignerHeader` (`src/app/DesignerHeader.tsx`): the menu's name as title (`page` is its key in
  `nav.ts`) with the kind after it, one line and "How this works", the choice of what to make (`picker`), then always in this order
  Start from a design, Surprise me, Undo, Redo; Save and Open in (`SaveOpen`) stand beside the title. `designerHeader.test.tsx` checks that a new
  designer uses it. Premade designs are called "Start from a design" everywhere (`START_WORDS`).
- The page after that is `DesignerShell` (`src/app/DesignerShell.tsx`; so far doilies, mandalas, snowflakes, edgings, blankets, granny squares and their layouts, lace balls, the other ornaments, hats, stuffed animals and lace shawls; how a page is moved: `docs/handoff/DESIGNER_PAGE_BRIEF.md`): title with one bar
  (Crochet it, Print, Save; "…" for the rest), the choice of what to make (`KindRow`), the piece with Surprise me, Undo and Redo on it, its name, size and
  thread in one line, what it is not for, the premade designs (`DesignRow`, the filters behind "All"), then the tabs Change it, Pattern, Chart and a
  page's own. It keeps the piece in sight by CSS alone (`designerShell.css`), so whatever is put into `piece.picture` must fill the place it is given and
  never measure itself on the screen. Settings stand in `Folds` / `Fold`, closed ones show their answer (`now`). The written pattern is set by
  `PatternPanel` / `PatternToRead` (`src/app/PatternToRead.tsx`): short words, part names, bold round numbers, notes; Copy still gives the notation.
  A page that takes it over passes `page` (its key in `nav.ts`); it needs no `DesignerHeader`. `designerShell.test.tsx` holds the order.
- `useUndo(state, setState)` (`src/app/useUndo.ts`) gives a page whose design is one value undo and redo, buttons and keys.
- `app/makes.ts` is the one list of things to make, by what people call them: the Design page shows all of it, Home the first eight, and
  the menu has the designers behind them in the same order (`find.test.ts`).
- `src/app/find.ts` is the search on Home and the Design page: words people use, and where they lead. A new designer adds its own; the
  test asks for every designer, animal, hat, ornament and kind of lace. Links it uses: `#/hats?style=<id>`, `#/blanket?made=rect|round|motif`,
  `#/pixel?shape=flat|round`, `#/animals?animal=<name>`, `#/anything?shape=<id>`, `#/anything?model=<id>`, `#/help/notation?at=<word>`.
- A new part is marked with the word "New" in the menu, on the Design page and on its own page; on small tiles with a dot
  (`LabelWithNew … dot`), and one line beside them says what it means (`NEW_WORDS`).

The three Pattern views share one set of tabs (Editor | Chart | 3D) drawn by the shell
(`src/app/Layout.tsx`), so a page does not need its own buttons to reach the other two.

## Getting the current pattern

```tsx
import { useCurrentPattern, PatternPicker } from '@/app';

export default function ChartPage() {
  const { id, status, record, text, pattern, diagnostics, pending, readOnly, setText, duplicate, select } = useCurrentPattern();
  if (status !== 'ready') return null;            // 'loading' (library hydrating) | 'missing' (unknown id)
  return <>
    <PatternPicker value={id} />                   {/* navigates /<this-feature>/<id> */}
    {pattern ? <MyChart graph={pattern.graph} /> : <p>Fix the errors in the Editor first.</p>}
  </>;
}
```

* `id` — route `:id` if present, else the last pattern opened anywhere, else `fixture:simple_doily` with `chosen` false: the
  page then shows `NoPatternYet` instead of an example nobody chose.
  Ids: `fixture:<file>` and `corpus:<file>` for built-ins, `p-…` for the user's patterns.
* `pattern: Pattern | undefined` — the compiled stitch graph (`spec/pattern.schema.json`);
  undefined while the notation has errors. Compilation is debounced (250 ms) and cached, so several
  components can call the hook without recompiling.
* `diagnostics: Diagnostic[]`, `pending` (a debounced compile is outstanding).
* `setText(text)` — persist new notation (no-op on read-only built-ins; call `duplicate()` first,
  which copies to My patterns and navigates to the copy on the same feature route).
* `select(id)` — navigate this feature to another pattern.

Other helpers in `@/app`: `usePatternRecord(id)`, `useAllPatterns()` → `{ mine, builtins, hydrated }`,
`useCompiled(text, ms?)`, `patternHref(feature, id)` (e.g. `patternHref('chart', id)` →
`/chart/<id>` for `<Link to>`), `PatternGlyph` (decorative rosette thumbnail),
`builtins` / `fixtures` / `corpus`, `templates`.

Types (`Pattern`, `Diagnostic`, `GraphNode`, `GraphSpace`, `GraphRound`, `StitchType`, `Anchor`) are
re-exported from `@/app`. The shell reaches `src/core` only through `src/app/coreApi.ts`; features
import core modules they need (flatness, sim, generate…) directly from `@/core/<dir>`.

## Stitch parameters

```ts
import { useStitchParams } from '@/app';
const { selected, selectedId, sets, setting, setSelectedId, file } = useStitchParams(pattern);
// selected: { id, label, hook_mm, stitches: { sc: { width, height, stiffness }, … } }
```

Selection: the user's setting (About & settings) unless it is `'auto'`; then the pattern's
`params:` header (`pattern.meta.params`, or pass the text / an id); else `default_set`.
`setSelectedId('auto' | id)` changes the global setting.

## Stitch terms (the rule, issue A3)

- **Every new pattern a designer makes is in the terms chosen in Settings** (F1): shown, copied, printed,
  saved, handed to the counter. The designers write US terms; the page puts the text into its own terms
  with `useDesignText(text, terms)` (`designInTerms` in `core/notation`: through the printer, notes too, the
  same stitches; some older designers have an `inTerms` of their own that also keeps their lines), so a
  design, its frozen text and its generator call are the same in both. `usePageTerms(page)` says which terms
  a page uses and `<TermsSwitch page=… value=… />` is the one switch, beside the written pattern
  (in round lace and edgings with the title and the yarn; `app/pageTerms.tsx`). A switch that was moved holds for that page until the choice in Settings changes
  (`Settings.pageTerms`); it is no step for Undo. A new designer uses these three; do not keep terms in a page's
  own state.
- **A pattern that exists is shown as written** (saved, pasted, examples, vintage), in the terms of its own
  `terms:` line (US when there is none), and is never rewritten in storage. The Editor's "Written in" switch
  is the one place that rewrites it, on request, through the printer
  (lossless: refused when the stitches would change; comments stay where they are, word for word,
  `core/notation/rewrite.ts`), and it does not change the setting.
- **The counter speaks the pattern's own terms**, since it is read beside the pattern; Settings → UK, or
  the switch in the counter's menu, changes that. The written line beside the steps then changes with
  them ("shown in UK terms, written in US", `counter/along/written.ts`), with "Show as written" one tap away. If a text
  could not be rewritten with the same stitches it would stay as written, and say so.
- **Everything else the app writes itself follows Settings → Stitch terms**: chart legend and stitch
  tips (and the SVG/PNG export), round lines and counts, designer summaries and
  preset descriptions, stitch names in labels and tooltips. App copy is written in US terms and
  shown through `useCopy()` (`copyIn` in `core/notation/copyTerms.ts`); generated step text comes
  from the printer with the setting's terms.
- **A check about the text quotes the text in its own terms** (the Editor's Check tab): the word a
  message suggests is the word to type into that text.
- **Where both appear on one screen and they differ, the screen says which terms each uses**
  (`TermsNote` in `app/TermsNote.tsx`; the chart legend's "Stitch names in UK terms · the pattern is written in US terms").
- A designer's own switch chooses the terms of the pattern it writes; its summaries still follow the setting.
- The pixel grid's row-by-row guide and grid-chart legend are read stitch by stitch against the
  pattern beside them, so they use the pattern's own terms (its "Pattern written in" switch), and
  each carries a line saying so ("Stitch names in UK terms, as the pattern is written · the app's
  own notes use US terms (Settings)"; `pixelTermsLabel`); the chart's key is titled with its terms.

## Settings and per-feature persistence

```ts
import { useSettings, usePersistentState } from '@/store';
const terms = useSettings((s) => s.terms);              // 'US' | 'UK' — new patterns and the app's own stitch names (see above)
const copy = useCopy();                                  // app copy written in US terms → the setting's terms
const theme = useSettings((s) => s.theme);              // 'system' | 'light' | 'dark'
const [progress, setProgress, hydrated] = usePersistentState(`counter:${id}`, { round: 0, stitch: 0 });
```

`usePersistentState(key, initial)` is `useState` stored in IndexedDB (values must be
structured-cloneable). Namespace keys with your feature name. For the things that belong to the person (counters, yarns, motifs, tallies, layout projects) the change is made again on what is stored at that moment, so two tabs do not overwrite each other: pass a function to the setter and keep it free of side effects. Say "Saved" only through `app/savedToast.ts`, which waits for the write. Components using
the same key share the value. `hydrated` is false until the stored value has been read — do not
let the user write before that if overwriting matters.

The pattern library itself: `useLibrary` (`create`, `setText`, `retitle`, `duplicate`, `remove`, `flush`; rename through
`renamePatternText` in `app/renamePattern.ts`, which refuses a rename that would change a stitch) from
`@/store`. The designer saves generated patterns with
`useLibrary.getState().create({ text, origin: 'designer' })` and can navigate to
`patternHref('editor', rec.id)`.

## UI kit (`@/ui`)

Layout: `Page` (`wide` for tool pages), `PageHeader` (`title`, `kicker`, `description`, `actions`),
`Section`, `SplitPane` (`panes=[{id,label,content}]`, side by side ≥ 900 px, tabs on phones;
optional controlled `active`/`onActiveChange`, `columns`).

Controls: `Button` (`variant` default|primary|ghost|danger, `size` md|sm, `icon`), `buttonClass()`
for styling a `<Link>` as a button, `IconButton` (`icon`, `label` required), `SegmentedControl`
(`options=[{value,label}]`, e.g. relaxed/blocked), `Slider` (`label`, `value`, `min`, `max`, `step`,
`format`), `Select` (`label`, native `<option>` children), `Input`, `NumberField` (typed numbers: can be emptied, settle on leaving or Enter), `Toggle`, `Tabs`, `Menu`
(`items=[{label, icon, onSelect, danger} | 'separator']`). `SegmentedControl` and `Menu` follow
the WAI-ARIA radio-group and menu-button keyboard patterns (arrow keys, Home/End, Escape).

Display: `Card` (`flush`, `interactive`), `Badge` (`tone`: neutral|ok|error|warning|info|accent|outline|flat|cup|ruffle,
`dot`), `ShapeBadge shape="flat|cup|ruffle" qualifier?="after-blocking|loose-loops|tendency|expected"` (a qualified badge is drawn hollow and says the hedge in words), `EmptyState`, `Dialog` (`sheet` = bottom sheet on
phones), `ConfirmDialog`, `toast(message, { tone })`, `Icon name=…` (see `ui/icons.tsx`), `BrandMark`.

Tokens (CSS variables in `ui/theme.css`, light + dark): `--bg --surface --surface-2 --border --ink
--ink-2 --ink-3 --accent --accent-soft --indigo --error --warning --info --ok`, and for shape classes
**`--shape-flat --shape-cup --shape-ruffle`** (+ `-soft` variants; Okabe–Ito, colour-blind safe —
always pair colour with a label or pattern). Spacing `--s-1…--s-8` (4 px grid), radii
`--radius-sm/--radius/--radius-lg`, fonts `--font-body --font-display --font-mono`, `--tap: 44px`.
In canvas/WebGL code read them with `getComputedStyle(document.documentElement).getPropertyValue('--shape-flat')`
and re-read when the theme changes (`useSettings((s) => s.theme)` plus `prefers-color-scheme`).

## Showing the checks honestly (review R1, R4, R7, R12)

* Analytic flatness (`@/core/flatness`): besides `class`, show `slackOnly` rounds as
  **flat (loose loops)** (the round is flat only because its chain loops may sag or stretch) and use
  the round's `message`, which already says "closes the shape … 3D form" for `closing` rounds and
  "(+3 sts, within tolerance)" for flat ones.
* The sim is a second model with a different sensitivity, not an arbiter: present its class as a
  tendency ("tends to cup"), never tell the user to trust it over the count rule, and mark a state
  as approximate when `converged === false` or `accuracy === 'fast'` (see `sim/explain.ts`).
  Without stuffing a closed piece relaxes like an empty bag; say so wherever a closed shape is shown.
  The Stuffed view (`sim/stuffed.tsx`) is an estimate on an assumed stretch; keep its label wherever it is shown.
  "On a form" (`sim/onForm.tsx`, `sim/Forms.tsx`) is offered where a pattern names its form (`form:`, spec/notation.md 1) and opens there; `core/form` designs such patterns (`ornaments/`).

## Conventions

* Feature CSS: a plain `.css` file imported by your `index.tsx`, classes prefixed with a short
  feature code (`ch-`, `sim-`, `ctr-`…). No CSS frameworks. Use the tokens; no hard-coded colours.
* Phones first: touch targets ≥ 44 px (`--tap`; the kit's segmented controls, toast buttons and
  bottom tabs meet it, check your own chips), no hover-only affordances, test at 390×844.
  The bottom tab bar is fixed; `Page` already pads for it. Keep at most one row of tabs or
  segments between the header and the first real control; put long explanations in a
  collapsed "How this works" (`designer/Header.tsx` has `DesignerHeader` for this).
* Numbers computed from typical stitch sizes are estimates: say "estimated, not measured" (or
  "est.") next to them unless the yarn has been measured on a swatch (`yarn/words.ts`).
* Respect `prefers-reduced-motion` (global CSS shortens transitions; pause auto-running animation
  in JS too, e.g. the sim should not auto-spin).
* Heavy dependencies (three.js etc.) are only imported from your feature folder so they stay in
  your lazy chunk.
* Screenshots: add your routes to `ROUTES` in `app/scripts/screenshots.mjs`, then
  `npm run build && node scripts/screenshots.mjs <name>`; output in `docs/screenshots/`.
* Unit tests: `*.test.ts(x)` next to the code (vitest, node environment — no DOM).

## Motif projects (`features/motif/layout`)

The layout planner's Results are built on the compiled project (`core/motif/layout` emit.ts +
compiled.ts), run off the main thread by `useProjectCheck` (`project.worker.ts`; a 8 × 10 granny
throw is ≈ 24 000 nodes, ≈ 0.5 s with the checks): the verified badge (`CheckBanner`, errors
tappable to their motifs), checked numbers and yarn (`CheckedNumbers`), the pattern
(`PatternCard`: definitions, how each motif joins, seams, border, full notation; copy / .cro /
print / save / open in Editor, Chart, 3D, Counter), the assembled chart and 3D (`ProjectViews`,
whole or labelled patch), and the join fit per seam on the preview (`LayoutPreview fit`). The
Design tab's "Try a 2 × 2 join" (`design/TryJoin.tsx`) compiles four copies on the main thread
(tiny). The blanket studio's motif mode compiles the same kind of project in its worker
(`features/blanket/withProject.ts` → `core/blanket/motifProject.ts`).

