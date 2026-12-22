/**
 * Types of the generative doily designer (pure; no React/DOM).
 *
 * Model: a doily is a stack of round motifs applied with n-fold symmetry. Each round is written as
 * one *sector* (the repeat) worked n times. A motif is a rule that, given the previous round's
 * interface (the ordered targets of one sector: stitches and chain spaces) and its parameters,
 * emits the ops of one sector and so defines the interface it leaves for the next round.
 */
import type { Pattern } from '../graph';
import type { FlatnessReport, RoundClass } from '../flatness';

/* ------------------------------------------------------------------ stitches and ops */

/** Plain stitch heights the designer works with. */
export type Height = 'sc' | 'hdc' | 'dc' | 'tr';
/**
 * `trtr`: triple treble (long spokes, notation 3.1). `rsc`: reverse sc, crab stitch (3.14) — only in a
 * finishing round, which then walks the round below backwards.
 */
export type Plain = Height | 'dtr' | 'trtr' | 'rsc';

/** A stitch the designer can emit. Clusters are `<legs>-<base> cl` (dcNtog with tag cluster). */
/**
 * `loop` (mandala rounds): 'fp' / 'bp' = worked around the post of the stitch below (relief),
 * 'blo' = into the back loop only (a ridge). Absent = an ordinary stitch (every doily motif).
 */
export type Loop = 'fp' | 'bp' | 'blo';
export type Stitch =
  | { t: Plain; loop?: Loop }
  | { t: 'cl'; base: 'dc' | 'tr'; legs: number }
  | { t: 'puff' }
  | { t: 'pc'; legs: number };

/** A stitch worked into a chain of this round by hook addressing: any designer stitch or a slip stitch. */
export type HookStitch = Stitch | { t: 'slst' };

/** What a group worked into one place contains. */
export type Item =
  | { k: 'st'; s: Stitch; n: number }
  | { k: 'ch'; n: number }
  | { k: 'picot'; n: number }
  /** Inside a group: `sl st in 4th ch from hook` (a stitch with its own target; see Op 'hook'). */
  | { k: 'hook'; s: HookStitch; nth: number }
  /** Inside a group: `sl st in next 5 ch` (see Op 'along'). */
  | { k: 'along'; s: HookStitch; count: number };

/**
 * Where an op is worked. `same` re-uses the place of the previous op (a space or a stitch).
 *
 * Notation 3.13 (optional fields; absent = the ordinary place, written exactly as before):
 *   `rnd`   an earlier round (0-based plan index): `sc in next st of Rnd 2` (its own cursor);
 *   `lp`    front / back loop only: `sc in flo of next st`;
 *   `below` a spike: `sc in next st 2 rnds below` (rounds down from the round just finished, ≥ 2);
 *   `picot` a picot of the round below (or of round `rnd`): `sc in next ch-5 picot`.
 */
export type LoopPart = 'flo' | 'blo';
export type Place =
  /** `between`: `dc between next 2 sts` — the gap after the next stitch (uses it up; notation 3.13). */
  | { to: 'st'; rnd?: number; lp?: LoopPart; below?: number; between?: boolean }
  /**
   * One chain of a chain space (notation 3.13): `dc in 3rd ch of next ch-6 sp` (`same`: `… of same sp`,
   * the space used last). Uses the space up on the cursor.
   */
  | { to: 'chain'; nth: number; len: number; same?: boolean }
  | { to: 'sp'; len: number; rnd?: number; lp?: LoopPart }
  | { to: 'same' }
  | { to: 'ring' }
  | { to: 'picot'; len?: number; rnd?: number };

export type Op =
  /** Items worked into one place: `dc in next st`, `5 dc in next ch-4 sp`, `(sc, picot, sc) in same sp`. */
  | { k: 'into'; place: Place; items: Item[] }
  /** One stitch into each of the next `count` stitches: `dc in next 3 sts`. */
  | { k: 'each'; s: Stitch; count: number }
  | { k: 'ch'; n: number }
  | { k: 'picot'; n: number }
  | { k: 'skipSt'; n: number; rnd?: number }
  | { k: 'skipSp'; len: number; rnd?: number; /** spaces passed (default 1): `sk next 4 ch-3 sps` */ n?: number }
  /** `sk next 2 picots` (a round worked into picots, notation 3.13). */
  | { k: 'skipPicot'; n: number; rnd?: number }
  /**
   * `dc in other side of next 8 ch [of Rnd 4]`: into the unused bottom loops of the plain chains (a
   * leaf's or point's chain worked back from the hook) of the round just finished, or of round
   * `rnd`, base to tip (notation 3.13). One stitch per chain; a slip stitch counts nothing.
   */
  | { k: 'other'; s: HookStitch; count: number; rnd?: number }
  /** `sk other side of next ch [of Rnd 4]`. */
  | { k: 'skipOther'; n: number; rnd?: number }
  /**
   * `sl st in [blo of] next 9 sts`: slip stitches along the round below (they count nothing).
   * `chain` (one slip stitch, notation 3.13): `sl st in 4th ch of next ch-7 sp` — a point fastened
   * into a chain of a scallop (Beeton's rosette No. 280). Absent = along the stitches, as before.
   */
  /** `between` (count 1): `sl st between next 2 sts` — the gap after the next stitch (uses it up; Priscilla's gap-shell rosette Rnd 4). */
  | { k: 'slip'; count: number; lp?: LoopPart; chain?: { nth: number; len: number }; between?: boolean }
  /**
   * `sl st in 4th ch from hook`: a stitch into the chain run just made (notation.md 3.3), counting
   * back from the hook. The chain run becomes plain chains (no chain space); chains skipped at the
   * hook end stand as a loop / standing chain. Used for snowflake spines, tips and spikes.
   */
  | { k: 'hook'; s: HookStitch; nth: number }
  /** `sl st in next 5 ch`: continue along that chain run, away from the hook (back down a spine). */
  | { k: 'along'; s: HookStitch; count: number }
  /**
   * `tr3tog`: one stitch worked off over the next `legs` stitches (a gathered cluster, a decrease).
   * Leaves one stitch top for the next round.
   */
  | { k: 'tog'; s: 'dc' | 'tr'; legs: number }
  /**
   * A closed ring made in this round and covered at once (the tatting ring, notation 3.13 "chain
   * loops made earlier in this round"): `ch 8, sl st in same st, (3 sc, picot, 3 sc) in last ch-8 sp`.
   * The ring is closed on the place worked last; its covering stitches count, its chain space is
   * covered (no target of the next round).
   *
   * `form: 'hook'` (notation 3.4, a ring made mid-round with identity): `ch 8, sl st in 8th ch from
   * hook to form ring, (3 sc, picot, 3 sc) in ring just made` — the ring is closed on its own first
   * chain, a ring space of the round (`mid`). `join` (hook form only, the items need two picots or
   * more): the ring's first picot is made as a join to the last picot of the ring before it,
   * `… in ring just made, sl st in last picot of 2nd last ring, … in ring just made`.
   */
  | { k: 'ring'; ch: number; items: Item[]; form?: 'hook'; join?: boolean };

/* ------------------------------------------------------------------ interfaces */

/** One target a round leaves for the next (notation.md 3.3), per sector, in working order. */
export type Entry =
  | { kind: 'st'; type: Plain | 'puff' | 'popcorn'; cluster?: boolean; loop?: Loop }
  | { kind: 'sp'; len: number };

export interface Iface {
  /** 'ring': nothing worked yet. 'solid': stitches only. 'lace': has chain spaces. */
  kind: 'ring' | 'solid' | 'lace';
  /** The targets of ONE sector (the pattern repeats it n times). */
  entries: Entry[];
  /**
   * Engine 4, mirror on (mirror.ts): the mirror axes the piece keeps, as centres c in these entries —
   * entry i mirrors entry c − i (mod entries.length); an even c is an axis through entry c/2, an odd
   * c one between two entries. Empty: the mirror is already lost. Absent: not tracked.
   */
  axes?: number[];
}

/* ------------------------------------------------------------------ motifs */

export type MotifId =
  | 'centre' | 'solid' | 'accent' | 'filler' | 'spokes' | 'mesh' | 'arches' | 'clusters' | 'puffs'
  | 'vstitch' | 'shells' | 'petals' | 'fans' | 'picot'
  // mandala rounds (mandala/rounds.ts; not offered by the doily designer)
  | 'ridge' | 'crunch' | 'moss' | 'relief' | 'popcorns' | 'scallops' | 'granny' | 'rim'
  // vintage layers (vintage/layers.ts): techniques mined from the 1847–1915 corpus (core/mine)
  | 'covered' | 'net' | 'wedges' | 'widen' | 'picotloops' | 'trefoil' | 'points' | 'gathered' | 'webarches' | 'pointmesh'
  // layers worked into earlier rounds, picots and chains (vintage/earlier.ts, notation 3.13)
  | 'leaves' | 'rose' | 'picotjoin' | 'spikes'
  // design elements mined from the vintage corpus, round two (vintage/elements.ts) and the crab-stitch edge
  | 'picotarch' | 'fringe' | 'shellloop' | 'wheel' | 'chainmesh' | 'crab'
  // design elements, round three (vintage/elements3.ts): corpus batch 5
  | 'bumps' | 'raised' | 'ridges' | 'gradpoints' | 'startier'
  // granny corners in rounds (vintage/elements3.ts; White's tidy, 1888)
  | 'corners'
  // zone grammar (mandala/zones.ts): the zones of traditional round ornament and the dated lace books
  | 'hub' | 'petalring' | 'rays' | 'wings' | 'trellis' | 'chequer' | 'waveband' | 'stations' | 'tatring' | 'flames'
  // corpus batch 7 (vintage/batch7.ts): the wedge star and its trade into mesh, the gap round, the pair mesh
  | 'wedgestar' | 'gaps' | 'gapshells' | 'pairmesh'
  // round catalogue #3/#32 and #7 (vintage/batch8.ts): counterchange wedges, crowned points
  | 'exchange' | 'crownpoint'
  // Corticelli No. 449's open star (vintage/wedgewheel.ts): stacked spokes, widening wedges
  | 'stackspokes' | 'wedgefan'
  // corpus batch 9 pieces (vintage/batch9.ts): the pinwheel
  | 'pinwheel' | 'widefan' | 'meshstar'
  // the pineapple panel with its shell column (vintage/pineapple.ts; round catalogue #1, #2)
  | 'pineapple'
  // round catalogue #4, #5, #6, #9 (vintage/catalogue3.ts): lily fans, star lattice, insertion columns, gathered spikes
  | 'lily' | 'starlattice' | 'insertion' | 'spikegather';

/** Where a layer's technique comes from (a vintage pattern of the corpus). */
export interface Credit {
  /** "Beeton's Book of Needlework" */
  book: string;
  year: number;
  /** "D'Oyley No. 5, Pattern No. 1" */
  piece: string;
  /** Corpus slug of the transcription (`data/corpus/<slug>.cro`). */
  slug: string;
  /** Rounds of the source the layer was taken from ("Rnds 1–6"). */
  rounds: string;
  /** Other places in the corpus the technique occurs (slugs). */
  also?: string[];
}

export type ParamValue = number | string;
/** Per-round parameters. A missing key means "auto" (chosen by the flatness solver). */
export type RoundParams = Record<string, ParamValue>;

export interface ParamDef {
  key: string;
  label: string;
  /** Discrete values the solver may choose from (the UI offers them, plus "auto"). */
  values: ParamValue[];
  /** Display text for a value. */
  format?: (v: ParamValue) => string;
  hint?: string;
}

export interface MotifInfo {
  id: MotifId;
  label: string;
  /** One-line description in crocheter's language. */
  blurb: string;
  /** Interfaces it can be worked onto. */
  accepts: Iface['kind'][];
  /** 'lacy' motifs make chain spaces; 'solid' ones close the fabric. Used by the density slider. */
  texture: 'lacy' | 'solid' | 'edge';
  params: ParamDef[];
  /** A vintage layer: where the technique was found. */
  credit?: Credit;
  /**
   * 'pointed': the round's points stand out from the circle and are pinned out when blocking; the
   * solver judges it by the chain between anchors (`flatEntries`), not by every stitch.
   */
  judge?: 'pointed';
  /**
   * Zones of the round-ornament grammar: where the structure comes from, in words ("after traditional
   * round ornament", "after Teneriffe Lace, Designs and Instructions, 1904"). Shown instead of a credit.
   */
  after?: string;
  /** Zones of the round-ornament grammar: the zone type ("Hub", "Petal ring", …), for grouping in menus. */
  zone?: string;
  /** Zones that lean one way (rotation only): offered only when mirror symmetry is off. */
  leans?: boolean;
}

/* ------------------------------------------------------------------ specs and results */

export type TargetShape = 'flat' | 'ruffle' | 'bowl';

export interface ShapeTarget {
  shape: TargetShape;
  /** For ruffle / bowl: how many final rounds are deliberately off flat (default 2). */
  rounds?: number;
  /** For ruffle / bowl: how far past the flat tolerance, as a fraction (default 0.15 = 15 %). */
  amount?: number;
}

export interface StyleSpec {
  /** 0 = solid … 1 = lacy. Breaks ties between flat candidates (longer chains when lacy). */
  lacy?: number;
  /** Stitch heights the solver may use when a round's height is on auto. */
  heights?: Height[];
  /**
   * Engine 9: the whole design keeps to these heights (heights.ts), not only the rounds whose height is
   * on auto. Set when the maker turned a height off; a layer that cannot be worked in them alone is
   * kept, and the design says which stitch it needs. Absent: no limit.
   */
  only?: Height[];
}

export interface RoundSpec {
  motif: MotifId;
  /**
   * Fixed parameters; anything absent is chosen automatically. A multi-round layer applies them to
   * all its rounds; `key@j` pins a value for its round j only (0-based), e.g. `ch@1: 7`.
   */
  params?: RoundParams;
  /**
   * Double the repeats from this round outward (e.g. 6 → 12 points). Only possible where the round
   * below splits into two identical halves per repeat (e.g. 2 loops per repeat); otherwise it is
   * ignored with a warning.
   */
  double?: boolean;
  /** Soft preferences: used when they cost little flatness (the random sampler's "character"). */
  prefer?: RoundParams;
  /**
   * Regroup the repeats from this round outward to this many (order rules of the zone grammar:
   * 10 → 15, 8 → 12 → 18, or back to a coarser count, 48 → 16). Possible where the round below,
   * read all the way round, repeats with the new period; otherwise ignored with a warning. Absent =
   * the repeats stay (or `double`).
   */
  regroup?: number;
}

/**
 * Generator fixes a design opts into (DoilySpec.engine); each level includes the ones below it.
 * 2: a spoked centre writes the `per` spokes per repeat it counts.
 * 3: round starts written in natural notation-2 wording (natural.ts; same structure as the
 *    converter's form). The granny centre and granny corners layers are offered alongside it.
 * 4: mirror axes tracked through the round interfaces (mirror.ts): with mirror symmetry on, every
 *    layer places its groups, increases and skips symmetrically about an axis the piece keeps, and
 *    the planner prefers the candidates that keep one (docs/issues.md N12). Granny fixes: a picot
 *    edge on granny corners, an 8-fold granny centre, a smaller chain ring.
 * 5: the vintage proportions of docs/design_principles.md: covering loops at about 1.4 sc per chain
 *    and fans at about 1.3 stitches per chain (P4), sc preferred over taller stitches (P5).
 * 6: the symmetry declared is the symmetry the stitches have (docs/issues.md G7): a design meant to be
 *    mirror-symmetric whose finished rounds the symmetry check reads as rotation only declares
 *    `symmetry: C<n> (rotation only)`, and the other way round (doily random v6, mandala random v4).
 * 7: generators v7 (seed contract phase 2, docs/generators_v7_plan.md): the covered arches, the deep
 *    loop net and narrow rays on solid fabric place by the mirror axes; every plan is judged by the
 *    displayed flatness rule (v0.4.4) on its compiled rounds and backtracks on those rounds, keeping
 *    the mirror (no rotation-only re-plan); the finished pattern is judged by rule v0.4.4 too.
 * 8: mirror axes between two stitches (issues G10, 2026-12-11): after a doubling round every axis
 *    of the piece falls between two stitches, where a one-stitch ray, a single loop anchor or a wedge
 *    of odd width cannot sit. Narrow rays may stand side by side (no stitch skipped); covered arches
 *    and the deep loop net may anchor a loop by `sc in next 2 sts` centred on such an axis; star-point
 *    and counterchange wedges, and parallel petals, are also centred on every axis (a leading skip).
 *    Only adds candidates, and only where the round below keeps a mirror axis.
 * 9: the stitch heights allowed are obeyed by whole rounds (`StyleSpec.only`, heights.ts), and a magic
 *    ring holds no more stitches than can be drawn up flat round it (2026-12-22).
 */
export type Engine = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** The engine new "surprise me" designs use ("Regenerate with the latest designer" solves saved layers on it). */
export const LATEST_ENGINE: Engine = 9;
/** The engine level of a spec or context (0: none). */
export const engineOf = (x: { engine?: Engine } | undefined): number => x?.engine ?? 0;

export interface DoilySpec {
  /** Number of repeats around (3–24). */
  symmetry: number;
  rounds: RoundSpec[];
  target?: ShapeTarget;
  style?: StyleSpec;
  terms?: 'US' | 'UK';
  title?: string;
  /** Recorded in the header so a random design can be reproduced. */
  seed?: number;
  /**
   * 'mandala': dense mode — a solid round that needs chain spaces gets a moss round (`sc, ch 1`)
   * first instead of a chain-loop mesh. Absent = doily.
   */
  mode?: 'doily' | 'mandala';
  /** Free text for the `notes:` header. */
  notes?: string;
  /**
   * Mirror symmetry by design. `false`: rotation only (leaning wings, one-way flames, whorls) — the
   * pattern declares `symmetry: C<n>` and the symmetry check reports that as intended. `true`: the
   * design is meant to be mirror-symmetric (`symmetry: D<n>` is declared). Absent: nothing is declared
   * (every design made before the zone grammar).
   */
  mirror?: boolean;
  /**
   * Generator fixes that change what a design makes, opted into by designs made by the zone grammar
   * and later (doily random v4, mandala random v2, the recipes, designs built fresh in the designer).
   * 2: a spoked centre writes the `per` spokes per repeat it counts (absent: one spoke per repeat,
   * whatever `per` was solved to — kept so every earlier preset and seed is unchanged).
   */
  engine?: Engine;
}

export interface GeneratedRound {
  /** Round number (1-based, as printed). */
  number: number;
  motif: MotifId;
  /** Parameters actually used (fixed + solved). */
  params: RoundParams;
  /** Inserted by the generator to make the user's next motif possible. */
  auto?: boolean;
  /** Why it was inserted: the next motif needs chain spaces / stitches, or did not fit otherwise. */
  autoReason?: 'spaces' | 'stitches' | 'fit';
  /** Index into spec.rounds of the round this was made for (for a transition: the round it serves). */
  source: number;
  /** Nominal excess and class from the real flatness check of the compiled pattern. */
  e: number;
  eMin: number;
  /** Flat only thanks to chain compliance (flatness.md "flat (loose loops)"). */
  slackOnly?: boolean;
  /** Lies flat after blocking (flatness.md v0.4: a little too full, taken up by pinning out). */
  afterBlocking?: boolean;
  eMax: number;
  class: RoundClass;
  /** What the solver aimed for. */
  aim: 'flat' | 'ruffle' | 'cup';
  stitches: number;
  spaces: number;
  message: string;
  /** Notation of this round (one line). */
  text: string;
  /** Repeats around in this round (the spec's symmetry, doubled where a round doubled it). */
  repeats: number;
  /** The targets one repeat of this round leaves for the next (for thumbnails and suggestions). */
  entries: Entry[];
  /** Stitch-top radius and radius handed to the next round, mm (flatness model). */
  rho: number;
  r: number;
  /** This round doubled the repeats. */
  doubled?: boolean;
  /** This round regrouped the repeats (from this many). */
  regroupedFrom?: number;
  /** Multi-round layers: which of the layer's rounds this is (0-based) and how many it has. */
  step?: number;
  span?: number;
}

export interface DoilyStats {
  rounds: number;
  stitches: number;
  chains: number;
  /** Outer diameter in mm (2 × outer radius from the flatness model). */
  diameterMm: number;
  /** Yarn, metres and grams: core/yarn's nominal estimate, net (see generate.ts `yarnOf`). */
  yarnM: number;
  yarnG: number;
}

export interface GenerateResult {
  text: string;
  pattern?: Pattern;
  flatness?: FlatnessReport;
  rounds: GeneratedRound[];
  warnings: string[];
  stats: DoilyStats;
  /** Compiler diagnostics (should always be empty; surfaced if not). */
  diagnostics: { severity: string; code: string; message: string }[];
}
