# Seed contract — phase 1 (decision 65, row 67)

The owner adopted the auditor's seed contract (audit 2 §5, `docs/issues.md` D2):

1. Pattern text and notation compile to the same stitches forever; notation versions are kept.
2. Saved designs, share links and curated presets reproduce exactly forever, because they **store the pattern text**.
3. Random seeds are deterministic within one app version only, and the UI says so.
4. Old engines are deleted after one release.

**Phase 1** (this change) makes 2 and 3 true. No generator, engine, sampler, flatness rule or network
version was changed or removed; every generator writes exactly what it wrote before
(`app/src/core/generate/mainidentity.test.ts` passes untouched, and the new preset tripwire checks
all 224 curated presets byte for byte). **Phase 2** (pending, separate change) retires old engines
after one release (guarantee 4) and aligns the designers with the current flatness rule.

Line numbers refer to the tree at the end of phase 1.

## 1. What each designer stores

"Working state" is the designer's own page state in IndexedDB (`usePersistentState`): what is on
screen now. It may keep a spec or a seed (guarantee 3 allows it); it is not a saved design.

| Designer | Working state (key → file) | Holds | Saving a design stores, before → now |
| --- | --- | --- | --- |
| Doily (and oval) | `designer:state` → `features/designer/index.tsx:18` | spec (`rounds`, `symmetry`), seed, mode, preset id, yarn | library record with **text** → text **+ `design`** (generator call, preset id) — `DoilyDesigner.tsx:52` `saveDesignText` |
| Mandala | `designer:mandala` → `features/designer/index.tsx:20` | layers spec, seed, palette | text → text + `design` (`MandalaDesigner.tsx`, via `useSaveOpen`) |
| Snowflake | `designer:snowflake` → `features/designer/index.tsx:19` | spec, seed, params id | text → text + `design` |
| Motif | `motif:design` (`STATE_KEY`, `motif/design/state.ts:5`) → `features/motif/index.tsx:47` | motif spec, seed for "Surprise", target | My motifs: **text** + spec (`store/motifs.ts:13`, the text is what compiles); library: text → text + `design` (`motif/design/DesignTab.tsx`) |
| Layout planner (motif projects) | `motif:layout-planner` → `features/motif/layout/usePlanner.ts:14` | projects: **spec only** + kept copies of the motifs | before: spec only, text re-written on every open; **now: spec + `frozen {text, key, at}`**, added on first open (§3) |
| Edging | `edging:state` (`STATE_KEY`) → `features/edging/index.tsx:13` | spec, seed, preset id | text → text + `design` (`EdgingDesigner.tsx:167`) |
| Blanket | `blanket:state` → `features/blanket/index.tsx:13` | spec, shuffle seed | text → text + `design` (`blanket/Studio.tsx:156`) |
| Amigurumi | `amigurumi:shape` → `features/amigurumi/ShapeTab.tsx:30` | shape options (no seed) | text → text + `design` (`amigurumi/PatternOutput.tsx:16`) |

`design` is `PatternRecord.design` (`app/src/store/types.ts`): `{ generator, input, madeAt, preset? }`.
It sits **beside** the text and is never used to reopen the pattern; it only feeds the editor's
"Regenerate with the latest designer", which writes a **new** pattern (`app/src/app/frozen/regenerate.ts`).

## 2. What each persistence path stores

| Path | Before | Now |
| --- | --- | --- |
| Library ("My patterns", `store/library.ts`, IndexedDB `pattern:<id>`) | `PatternRecord` with the **text** (and an imported graph) | the same, plus optional `design` (above). Old records load unchanged; nothing to migrate: every record already held its text |
| `usePersistentState` designer working state (§1) | spec / seed | unchanged — working state, labelled as per-version (§4) |
| Layout planner projects | spec only | spec + kept text (migrated on first open, §3) |
| My motifs (`motif:mine`, `store/motifs.ts`) | text + spec, compiled from the text on load | unchanged (already text-carrying) |
| Share links | `#/designer?kind=doily&seed=…`, `&vintage=1`, `&after=…`, `&like=…` (`designer/vintage.tsx:127-139`), `#/motifs?preset=…` (`motif/index.tsx:58`), `#/edging?preset=…` (`edging/index.tsx:19`), `#/blanket?demo=…` (`blanket/index.tsx:15`), `#/motifs?…&demo=…` (`motif/layout/LayoutTab.tsx:165`), the doily "design code" (`designer/state.ts:268`) — **all re-ran a generator** | new `#/shared?p=z<base64url(deflate-raw(text))>` (`store/share.ts`), opened by the Shared pattern page (`features/shared/index.tsx`). "Copy share link" in the Editor menu and every designer's "Open in…" menu. Old forms still open their designer and are labelled per-version |
| Curated presets (doily 100 incl. 55 vintage reconstructions, mandala 22, snowflake 9, edging 36, motif 38, amigurumi 9, blanket 10) | generated from their spec on every pick | **opened from committed `.cro` snapshots** in `data/presets/<designer>/`, listed in `data/presets/manifest.json` (`app/src/app/frozen/frozen.ts`) |
| Built-in fixtures, corpus, vintage, "New pattern" templates (`app/builtins.ts`, `app/templates.ts`) | `.cro` text files / text constants | unchanged (already text) |
| Counter (`counter:<id>` progress, checkpoints, `counter/CounterScreen.tsx:123-154`) | position in a library record's text | unchanged (follows the record's text) |
| Export / import (`store/io.ts:17-61`) | `.cro` text, graph JSON | unchanged (already text) |

## 3. Every place where reopening re-ran a generator (and what happens now)

| Where | Before | Now |
| --- | --- | --- |
| Picking a curated preset in any designer (`DoilyDesigner.tsx:148`, `MandalaDesigner.tsx:145`, `SnowflakeDesigner.tsx:107`, `EdgingDesigner.tsx:162`, `motif/index.tsx:53`, `amigurumi/ShapeTab.tsx:65`, `blanket/Studio.tsx:80`) | generator output shown, saved, copied | `useFrozenText` finds the call's key in the manifest and shows, saves, copies and shares the **snapshot**. The generator still runs for the preview; when (only after a generator change) its text differs, `FrozenNote` offers "Regenerate with the latest designer" for this session |
| Designer working state on reload (all designers) | spec / seed re-generated | unchanged by design (guarantee 3); seed controls now say "Variation N — this version of the app. Save the pattern to keep it." (`designer/contract.tsx` `SeedNote`) |
| Old share links (`?seed=`, `?preset=`, `?demo=`, `?after=`, design code) | generator | unchanged; a `?preset=` link lands on a preset, so it now opens from the snapshot |
| Layout planner project | the project text re-written by the worker (`motif/layout/projectCheck.ts`) on every open | the first open stores the written text with a fingerprint of its inputs (`core/motif/layout/state.ts` `freezeProjectText`); later opens with the same inputs show the kept text (`keptProjectText`), with "Use the latest planner's version" if a later planner writes it differently (`ProjectResults.tsx` `PatternCard`) |
| Library record, counter, export | never (text) | never |
| Editor "Regenerate with the latest designer" (`features/editor/index.tsx:70-71, 205`) | — (new) | runs today's generator on `design.input`; a different text becomes a new pattern "… (latest designer)"; the saved one is never touched |

## 4. Seed labels (guarantee 3)

`SeedNote` sits beside every seed control: doily Variation (`DoilyDesigner.tsx:276`), mandala Variation
(`MandalaDesigner.tsx:473`), snowflake Variation and Ideas set (`SnowflakeDesigner.tsx:312, 394`),
edging Variation (`EdgingDesigner.tsx:230`), blanket Shuffle / Reshuffle (`blanket/Studio.tsx:448, 515`),
motif layout placement (`motif/layout/steps.tsx:453`). The doily design code now says "this version
of the app only; to keep the design, save it or copy its share link". "Seed" was renamed "Variation"
in the UI; the URL parameter stays `seed=` so old links open.

## 5. Frozen presets

- `npm run presets:freeze` (`app/scripts/presets-freeze.ts`) writes one `.cro` per preset (exact
  generator text), `data/presets/manifest.json` (designer, id, label, file, generator, key, sha256,
  chars), and one `data/MANIFEST.csv` row per file. `--check` fails on any difference; `--only <designer>`.
- The catalogue (`app/src/app/frozen/catalog.ts`) builds each preset's call with the **same pure
  functions the pages use** (`presetPick`, `ovalPick`, `afterPick`, `doilyCall`, `mandalaPresetPick`,
  `snowParams`, `shapeCall`, …), so a preset picked in the UI has the same key as its snapshot.
- The key (`app/src/app/frozen/key.ts`) is the generator name plus a 64-bit hash of the input
  serialised with sorted keys. A preset opened with other settings (another yarn, other terms) is a
  different call: it is generated live, as working state.
- Tripwire: `app/src/app/frozen/presets.<designer>.test.ts` (one file per designer for the shards)
  asserts every snapshot equals today's generator output and every catalogue entry is in the manifest.
  If it fails, a generator changed a published preset: the app still opens the snapshot; re-freeze
  only when the change is meant.
- Size: 224 snapshots, about 567 KB of text; each designer page bundles only its own (doily is the
  largest, about 222 KB raw, about 63 KB gzipped).

## 6. Share-link lengths (measured)

Full link with a 51-character origin, `https://example.github.io/crochet-tools/#/shared?p=`:

| Pattern | Text | `p=` value | Link |
| --- | --- | --- | --- |
| 20-round doily (`doily/after-vintage-lambert-star-bottom-7`, 21 rounds) | 2,993 chars | 765 | 816 |
| 20-round doily (`doily/after-vintage-priscilla-plate-doily-15`, 21 rounds) | 3,473 chars | 1,091 | 1,142 |
| Largest preset (`blanket/granny-stripe-baby`) | 21,257 chars | 1,708 | 1,759 |
| Longest link of any preset (`blanket/motifs`, 14,876 chars) | | 2,873 | 2,924 |

Median over all 224 presets: 792 characters. None is over 8,000 (the practical limit of most chat
apps and browsers); two are over 2,000.

## 7. Tests

- `app/src/app/frozen/contract.test.ts` — with the generators mocked to write something else:
  presets of all seven designers open from their snapshots; the doily UI builds the catalogue's call;
  a saved design reopens byte-identical; "Regenerate with the latest designer" makes a new copy and
  leaves the original; an old record without `design` loads unchanged; share links round-trip
  (short, largest preset, accents and CRLF), the plain form opens, damaged links give plain errors,
  the router opens `/shared`, old `?seed=` / `?preset=` links still route; saving a shared pattern
  keeps its text once.
- `app/src/app/frozen/presets.<designer>.test.ts` (7 files) — the tripwire.
- `app/src/core/motif/layout/frozenText.test.ts` — project text kept on first open, not replaced by a
  later planner, replaced when the project is edited, survives reload; old projects migrate.
- `app/src/app/routes.test.ts` — a `/shared?p=` row in NEW_ROUTES.

## 8. Not text-carrying, and why

- **Designer working state** keeps its spec and seed (allowed by guarantee 3; labelled).
- **Old share links** (`?seed=`, `?after=`, design code, `?demo=`) cannot carry text that was never in
  them; they still open, per-version. A `?preset=` link now opens the frozen snapshot.
- **A preset with changed settings** (other yarn or terms) is a new design, generated live.
- **Layout projects** keep their text only from their first open in this version: a project last
  opened under an older planner gets today's text (the older text was never stored anywhere).
- **Sample motifs in the layout planner** are generated from their spec; the project's kept text covers them.

## 9. Phase 2 (pending)

Delete old engines and `network version: 1` after one release (guarantee 4), align designers with
the current flatness rule, and re-freeze the presets whose output then changes (a deliberate,
reviewed `npm run presets:freeze`, with the tripwire showing exactly which presets moved).
