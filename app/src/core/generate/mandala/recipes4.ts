/**
 * The recipes of recipes.ts as engine 4 plans them (mirror axes tracked through the rounds,
 * mirror.ts), with the declarations and the few layer changes that engine needs: the recipes no
 * mirror line runs through declare rotation only (C), "Graded rings" is planned eight-fold, and
 * "Ten to fifteen" and "Medallion ring" take the rings and stations that block flat.
 *
 * Kept apart from recipes.ts: the recipes there are presets of the live designers and plan on
 * engine 2 exactly as they always have (a saved design or preset never changes); these are the
 * engine 4 versions, for the tests and for a later version of the recipe presets. Same ids.
 */
import type { Preset } from '../presets';
import type { DoilySpec, RoundSpec } from '../types';
import { paletteById, paletteOf } from './colors';
import type { MandalaPreset } from './presets';
import type { Recipe } from './recipes';
import type { MandalaColorPlan, MandalaRound } from './types';

const R = (motif: MandalaRound['motif'], params?: MandalaRound['params'], extra: Partial<MandalaRound> = {}): MandalaRound =>
  ({ motif, ...(params ? { params } : {}), ...extra });
/** The accent colour on a whole band or the hub (palette key B on a one-colour plan). */
const ACCENT = { color: 'B' } as const;


function mandala(id: string, label: string, blurb: string, r: Recipe, o: {
  symmetry: number; mirror?: boolean; paletteId: string; plan?: MandalaColorPlan; rounds: MandalaRound[]; paramsId?: string; sizeCm: number; title: string;
}): MandalaPreset & { recipe: Recipe } {
  const pal = paletteById(o.paletteId)!;
  return {
    id, label, blurb, paramsId: o.paramsId ?? 'worsted-4_5.0mm', sizeCm: o.sizeCm, recipe: r,
    spec: {
      symmetry: o.symmetry, title: o.title, rounds: o.rounds, palette: paletteOf(pal.colors), colorPlan: o.plan ?? { kind: 'single' },
      style: { lacy: 0.15 }, mirror: o.mirror ?? true, engine: 4,
    },
  };
}

/** Mandala recipes: worsted, one colour and an accent. */
export const MANDALA_RECIPES_4: (MandalaPreset & { recipe: Recipe })[] = [
  mandala('eight-sixteen', 'Eight and sixteen', 'After traditional round ornament. A disc with eight beads, eight ogee petals with a back row turned half a petal, a bead chain of 24, a knot net, then sixteen woven wedges, a solid band in the accent colour and a loop edge. Adapted: the wedges point outward from the net, not inward from the band.', { n: 1, fit: 'adapted' }, {
    symmetry: 8, paletteId: 'navy-cream', sizeCm: 46, title: 'Eight and sixteen',
    rounds: [
      R('hub', { form: 'ringring' }), R('petalring', { form: 'ogee', alt: 'none', per: 1 }), R('rose', { tiers: 2, petal: 'fan' }),
      R('filler'), R('popcorns'), R('filler'), R('trellis', { knot: 'sc', rounds: 2 }),
      R('solid', { st: 'dc' }), R('solid', { st: 'dc' }, { regroup: 16 }), R('wings', { lean: 'both', per: 1, shape: 'taper', rounds: 3 }), R('filler'),
      R('solid', { st: 'sc' }, ACCENT), R('picotloops'),
    ],
  }),
  mandala('three-six-twelve', 'Three, six, twelve', 'After traditional round ornament. A three-part hub, six tapered wedges (two to each part, broad and narrow), a zig-zag band of twelve points, twelve rounded petals, a solid band and triangular points — the one odd-rooted chain 3 → 6 → 12. Adapted: the wedges alternate by the half-step, not by width. Rotation only: no mirror line runs through every round (the symmetry check reads it as rotation only), so it declares C rather than D.', { n: 2, fit: 'adapted' }, {
    symmetry: 3, mirror: false, paletteId: 'red-white', sizeCm: 39, title: 'Three, six, twelve',
    rounds: [
      R('hub', { form: 'parts' }, ACCENT), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }, { regroup: 6 }), R('solid', { st: 'dc' }),
      R('wings', { lean: 'both', per: 1, rounds: 3 }), R('filler'), R('solid', { st: 'sc' }), R('waveband', { form: 'zigzag', rounds: 2 }, { regroup: 12 }),
      R('petalring', { form: 'rounded', alt: 'none' }), R('filler'), R('solid', { st: 'sc' }, ACCENT), R('gradpoints'),
    ],
  }),
  mandala('fives', 'Fives', 'After traditional round ornament. A ring with five picots, five broad three-lobed petals alternating with five spears, a bead chain of twenty, ten arches, a net of loops and a shell-scallop edge — fives and tens, S = 80. Rotation only: no mirror line runs through every round (the symmetry check reads it as rotation only), so it declares C rather than D.', { n: 4, fit: 'as written' }, {
    symmetry: 5, mirror: false, paletteId: 'navy-cream', sizeCm: 28, title: 'Fives',
    rounds: [
      R('hub', { form: 'picots' }, ACCENT), R('filler'), R('solid', { st: 'dc' }), R('petalring', { form: 'trilobe', alt: 'broadnarrow', per: 1 }),
      R('filler'), R('popcorns'), R('filler'), R('webarches'), R('mesh'), R('fans', { form: 'shell' }),
    ],
  }),
  mandala('double-lotus', 'Double lotus with flame edge', 'After traditional round ornament. A seed-pod disc with beads, eight petals, sixteen petals turned half a step, a plain double line, a wave band, a plain band in the accent colour and 32 flames all leaning one way — rotation only, by design. Adapted: the two-strand interlace is rendered as a wave band.', { n: 5, fit: 'adapted' }, {
    symmetry: 8, mirror: false, paletteId: 'red-white', sizeCm: 30, title: 'Double lotus with flame edge',
    rounds: [
      R('hub', { form: 'ringring' }), R('filler'), R('petalring', { form: 'rounded', alt: 'none' }), R('filler'), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }, { regroup: 16 }),
      R('petalring', { form: 'pointed', alt: 'none' }), R('filler'), R('ridge', { st: 'sc' }), R('waveband', { form: 'wave', rounds: 1 }), R('filler'),
      R('solid', { st: 'sc' }, ACCENT), R('flames', { tip: 'picot' }),
    ],
  }),
  mandala('star-outline', 'Star outline', 'After traditional round ornament. A large solid disc, a bead chain of 24, eight pointed petals, a solid band and eight stepped pyramids for the star points, the gaps between them left open.', { n: 12, fit: 'adapted' }, {
    symmetry: 8, paletteId: 'navy-cream', sizeCm: 30, title: 'Star outline',
    rounds: [
      R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('popcorns', { per: 3 }, ACCENT), R('filler'),
      R('petalring', { form: 'pointed', alt: 'none' }), R('filler'), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }),
      R('wings', { lean: 'both', shape: 'steps', per: 1, rounds: 3 }), R('picot'),
    ],
  }),
  mandala('four-eight-twelve', 'Four, eight, twelve stations', 'After traditional round ornament. An eight-petal flower round a large disc, a plain band, four large popcorn discs on the axes, a scale band, four discs each flanked by two small ones (twelve in all), a solid band in the accent colour, short rays and a heavy plain ring. No direction palette. Rotation only: no mirror line runs through every round (the symmetry check reads it as rotation only), so it declares C rather than D.', { n: 16, fit: 'as written' }, {
    symmetry: 4, mirror: false, paletteId: 'navy-cream', sizeCm: 30, title: 'Four, eight, twelve stations',
    rounds: [
      R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('petalring', { form: 'rounded', alt: 'none', per: 2 }), R('filler'),
      R('solid', { st: 'dc' }), R('stations', { kind: 'pc7', sat: 0 }), R('waveband', { form: 'wave', rounds: 2 }),
      R('stations', { kind: 'pc7', sat: 1 }), R('solid', { st: 'dc' }, ACCENT), R('rays', { rounds: 2, st: 'dc' }), R('solid', { st: 'sc' }), R('rim'),
    ],
  }),
  mandala('triple-whorl', 'Triple whorl', 'After traditional round ornament. A whorl turning one way, then three petal rings with ×2 and ×1.5 growth (6 → 12 → 18), each closed by a ridge, a plain band and a scallop edge — rotation only, by design. Adapted: 6, 12, 18 for 8, 12, 18 (crochet repeats must divide their round).', { n: 18, fit: 'adapted' }, {
    symmetry: 6, mirror: false, paletteId: 'red-white', sizeCm: 30, title: 'Triple whorl',
    rounds: [
      R('hub', { form: 'whorl' }, ACCENT), R('petalring', { form: 'rounded', alt: 'none', per: 1 }), R('filler'), R('ridge', { st: 'sc' }),
      R('solid', { st: 'dc' }, { regroup: 12 }), R('petalring', { form: 'pointed', alt: 'none', per: 1 }), R('filler'), R('ridge', { st: 'sc' }),
      R('solid', { st: 'dc' }, { regroup: 18 }), R('petalring', { form: 'rounded', alt: 'none', per: 1 }), R('filler'), R('ridge', { st: 'sc' }),
      R('solid', { st: 'hdc' }), R('scallops', { form: 'round' }),
    ],
  }),
];

const D = (motif: RoundSpec['motif'], params?: RoundSpec['params'], extra: Partial<RoundSpec> = {}): RoundSpec =>
  ({ motif, ...(params ? { params } : {}), ...extra });
function doily(id: string, label: string, blurb: string, r: Recipe, spec: DoilySpec): Preset & { recipe: Recipe } {
  return { id, label, blurb, recipe: r, spec: { style: { lacy: 0.6 }, mirror: true, engine: 4, ...spec } };
}

/** Doily recipes: thread lace, one colour. */
export const DOILY_RECIPES_4: (Preset & { recipe: Recipe })[] = [
  doily('quincunx', 'Quincunx', 'After traditional round ornament. A small wheel, an open net, four popcorn stations on the axes flanked by small puffs, a solid band, narrow rays and a picot-loop edge. Adapted: the narrow leaves on the diagonals are the satellites.', { n: 3, fit: 'adapted' }, {
    symmetry: 4, title: 'Quincunx',
    rounds: [
      D('hub', { form: 'rosette' }), D('mesh'), D('solid', { st: 'dc' }), D('solid', { st: 'dc' }), D('stations', { kind: 'pc7', sat: 1 }),
      D('solid', { st: 'dc' }), D('rays', { rounds: 3 }), D('filler'), D('picotloops'),
    ],
  }),
  doily('ten-fifteen', 'Ten to fifteen', 'After The Priscilla Tatting Book No. 2 (1915). A ring with ten picots, a round of ten rings and chains, fifteen rings (×1.5), a cord, fifteen clover leaves, thirty rings two to a leaf, a cord and chain scallops with picots. The rings are closed and covered in the same round (notation 3.13). Rotation only: no mirror line runs through every round (the symmetry check reads it as rotation only), so it declares C rather than D.', { n: 8, fit: 'as written' }, {
    symmetry: 10, mirror: false, title: 'Ten to fifteen',
    rounds: [
      D('hub', { form: 'disc' }), D('tatring', { per: 1, alt: 0 }), D('mesh'), D('solid', { st: 'sc' }), D('solid', { st: 'sc' }, { regroup: 15 }),
      // the fifteen: ch-6 rings with ch-4 arcs (ch-8 rings covered with 11 sc every 4 sts cross each
      // other and fold, blocking check)
      D('tatring', { per: 1, alt: 0, ring: 6, arc: 4 }), D('mesh'), D('solid', { st: 'sc' }), D('petalring', { form: 'trilobe', alt: 'none', per: 1 }),
      // the thirty: ch-5 rings, two to a leaf, with ch-4 arcs (ch-3 arcs crowd the round and fold)
      D('tatring', { per: 2, alt: 0, ring: 5, arc: 4 }), D('picotloops'),
    ],
  }),
  doily('annulus', 'Annulus on a plain centre', 'After Teneriffe Lace (1904). A large plain centre, a beading, a dotted trellis, a solid band, clover leaves alternating with small rings, and a picot edge. Adapted: the lattice of overlapping loops is rendered as the dotted trellis. Rotation only: no mirror line runs through every round (the symmetry check reads it as rotation only), so it declares C rather than D.', { n: 9, fit: 'adapted' }, {
    symmetry: 12, mirror: false, title: 'Annulus on a plain centre',
    rounds: [
      D('hub', { form: 'disc' }), D('solid', { st: 'dc' }), D('solid', { st: 'dc' }), D('popcorns', { kind: 'puff' }), D('filler'),
      // ch-6 rings with two picots (ch-8 rings with three crowd the round and fold, blocking check);
      // 24 rings on 96 sts: anchors and covered rings about 77 sc wide, arcs taut 131 — the round fits
      D('trellis', { knot: 'pc', rounds: 2 }), D('solid', { st: 'sc' }), D('tatring', { alt: 1, picots: 2, ring: 6 }), D('picotloops'),
    ],
  }),
  doily('sixteen-lobed', 'Sixteen-lobed', 'After Teneriffe Lace (1904). An eight-petal rosette, three knot rings doubling 8 → 16 → 32, a solid band, a zig-zag of sixteen points and sixteen popcorn stations as the lobes, with a loop edge. Adapted: the lobes are stations in the round, not separate small wheels. Rotation only: no mirror line runs through every round (the symmetry check reads it as rotation only), so it declares C rather than D.', { n: 10, fit: 'adapted' }, {
    symmetry: 8, mirror: false, title: 'Sixteen-lobed',
    rounds: [
      D('hub', { form: 'rosette' }), D('trellis', { knot: 'sc', rounds: 3 }), D('solid', { st: 'dc' }), D('waveband', { form: 'zigzag', rounds: 2 }, { double: true }),
      D('stations', { kind: 'pc7', sat: 0 }), D('picotloops'),
    ],
  }),
  doily('graded-rings', 'Graded rings', 'After Teneriffe Lace (1904). A four-part hub, then open and solid rings alternating, the open ones narrowing outward: spokes, a trellis, a narrower trellis, loops, and small points at the edge — counts 8 → 16 → 32 (the four-part hub worked eight-fold). Rotation only, by design: each graded point is worked back along its chain from the hook, so the points all lean one way.', { n: 13, fit: 'as written' }, {
    // declared C8: the four-part hub is worked eight-fold from Rnd 2 on (the symmetry check reads C8),
    // so the design is planned on 8 repeats from the centre (the same stitches as 4 re-cut to 8)
    symmetry: 8, mirror: false, title: 'Graded rings',
    rounds: [
      // ch-5 bars on the rays (from ch 7 they pull the centre out, blocking check) and an hdc band
      // after the narrower trellis (an sc band there is too short to block flat)
      D('hub', { form: 'parts' }), D('solid', { st: 'dc' }), D('rays', { rounds: 3, ch: 5 }), D('solid', { st: 'dc' }), D('trellis', { rounds: 2 }),
      D('solid', { st: 'dc' }), D('trellis', { rounds: 2 }), D('solid', { st: 'hdc' }), D('mesh'), D('gradpoints'),
    ],
  }),
  doily('leaning-wings', 'Leaning wings', 'After Teneriffe Lace (1904). A wheel, a knot ring, six wings all leaning the same way and tapering to a point, a woven band of three rounds, a net and a loop edge — rotation only, by design.', { n: 14, fit: 'as written' }, {
    symmetry: 6, mirror: false, title: 'Leaning wings',
    rounds: [
      D('hub', { form: 'disc' }), D('solid', { st: 'dc' }), D('solid', { st: 'dc' }), D('solid', { st: 'dc' }),
      D('wings', { lean: 'oneway', per: 1, shape: 'taper', rounds: 4 }), D('filler'), D('solid', { st: 'sc' }), D('solid', { st: 'sc' }),
      D('mesh'), D('picotloops'),
    ],
  }),
  doily('medallion-ring', 'Medallion ring', 'After The New Maltese Crochet Designs (1915). A wheel, a net, a braid, twelve popcorn stations with satellites, a beading, a net, a chequer band and a shell-scallop edge. Adapted: the twelve small wheels are stations in the round. Rotation only: no mirror line runs through every round (the symmetry check reads it as rotation only), so it declares C rather than D.', { n: 15, fit: 'adapted' }, {
    symmetry: 12, mirror: false, title: 'Medallion ring',
    rounds: [
      D('hub', { form: 'picots' }), D('mesh'), D('solid', { st: 'sc' }), D('ridge', { st: 'sc' }), D('solid', { st: 'sc' }), D('stations', { kind: 'pc5', sat: 0, st: 'dc' }),
      D('popcorns', { kind: 'puff' }), D('mesh'), D('solid', { st: 'dc' }), D('chequer', { rounds: 2 }), D('filler'), D('fans', { form: 'shell' }),
    ],
  }),
];

/**
 * The engine-4 recipes the designers offer (docs/issues.md G10), under new preset ids next to the live
 * ones of recipes.ts (which keep their ids and their engine-2 text): only those every round of which
 * is flat by the designer's own check and whose declared group is the group the symmetry check reads
 * from the stitches (mirror-true D, or honestly rotation only C). Measured 2026-12-12; the tests in
 * engine4.test.ts and zones.test.ts hold every one of them to it.
 */
export const OFFERED_RECIPE_IDS: readonly string[] = [
  // mirror-symmetric as declared (D)
  'eight-sixteen', 'star-outline', 'quincunx',
  // rotation only, declared and read so (C)
  'three-six-twelve', 'fives', 'four-eight-twelve', 'ten-fifteen', 'annulus', 'sixteen-lobed', 'graded-rings', 'leaning-wings', 'medallion-ring',
  // not offered: 'double-lotus' and 'triple-whorl' write the same text as their live presets (rotation
  // only by design, nothing tracked), so a second preset would be a duplicate
];
/** The id an offered engine-4 recipe has in the designers (never an id the live presets use). */
export const offeredId = (id: string) => `${id}-checked`;
function offered<T extends { id: string; label: string; blurb: string; spec: { mirror?: boolean } }>(p: T): T {
  const how = p.spec.mirror === false
    ? 'Symmetry checked: rotation only, as the stitches have it.'
    : 'Symmetry checked: every round placed about the mirror lines, mirror-symmetric as declared.';
  return { ...p, id: offeredId(p.id), label: `${p.label} (symmetry checked)`, blurb: `${p.blurb} ${how}` };
}
export const OFFERED_MANDALA_RECIPES = MANDALA_RECIPES_4.filter((p) => OFFERED_RECIPE_IDS.includes(p.id)).map(offered);
export const OFFERED_DOILY_RECIPES = DOILY_RECIPES_4.filter((p) => OFFERED_RECIPE_IDS.includes(p.id)).map(offered);
