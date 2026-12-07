/**
 * Doily recipes for the rounds of docs/design_principles.md and docs/round_catalogue.md (engine 5):
 * one preset for each new element, as the designer's presets show it.
 *
 *   held-count      vintage growth (P1, P2, catalogue #31): the count of the centre held, chains
 *                   lengthening, one late ×4 re-cut onto a solid sc band, a fine net to the edge
 *   pineapple-ring  the pineapple panel with a multiplying shell column (#1, #2)
 *   wedge-star      the solid wedge star traded into mesh (corpus batch 7, Priscilla Fig. 80)
 *   star-in-mesh    the same star as Fig. 80 works it: the points turn a stitch a round (rotation only)
 */
import type { Preset } from '../presets';
import type { DoilySpec, RoundSpec } from '../types';

const D = (motif: RoundSpec['motif'], params?: RoundSpec['params'], extra: Partial<RoundSpec> = {}): RoundSpec =>
  ({ motif, ...(params ? { params } : {}), ...extra });

export interface RoundRecipe {
  /** What the preset shows: principle and catalogue numbers. */
  shows: string;
}

function doily5(id: string, label: string, blurb: string, shows: string, spec: DoilySpec): Preset & { recipe: RoundRecipe } {
  return { id, label, blurb, recipe: { shows }, spec: { style: { lacy: 0.6 }, mirror: true, engine: 5, ...spec } };
}

export const ROUND_RECIPES: (Preset & { recipe: RoundRecipe })[] = [
  doily5('held-count', 'Held count, late re-cut', 'Vintage growth: eight repeats from the centre to the last band — covered arches, a mesh growing a chain a round, a net — then one re-cut by ×4 onto a solid sc band and a fine net of 32 loops to a picot edge, as most 1870–1915 doilies grow.', 'P1, P2, P4; catalogue #31', {
    symmetry: 8, title: 'Held count, late re-cut',
    rounds: [
      D('hub', { form: 'disc' }), D('covered', { st: 'sc', crest: 0 }), D('mesh'), D('mesh'), D('filler', { st: 'sc' }),
      D('net', { rounds: 2, grow: 2 }), D('filler', { st: 'sc' }), D('solid', { st: 'sc' }), D('mesh', { per: 1 }, { regroup: 32 }), D('mesh'), D('picotloops'),
    ],
  }),
  doily5('pineapple-ring', 'Pineapple ring', 'Six pineapples on fans of seven dc, each narrowing a mesh a round while the shell column beside it splits in two and then grows a shell between, closed by a net and a picot-loop edge. After the Priscilla Centrepieces and Doilies (1915); the tips are worked as rounds, not finished in short rows.', 'catalogue #1, #2', {
    symmetry: 6, title: 'Pineapple ring',
    rounds: [
      D('centre', { style: 'solid', st: 'dc' }), D('solid', { st: 'sc' }), D('mesh', { per: 2 }),
      D('pineapple', { rounds: 6, m: 6, 'move@2': 'split', 'move@4': 'between' }), D('mesh'), D('picotloops'),
    ],
  }),
  doily5('wedge-star', 'Wedge star', 'Five solid sc wedges grow 2 sc a round round chain corners — a flat five-point star — then each wedge trades 2 sc a round for a chain loop until the star stands in an even net; covered arches and picot loops to finish. After the Priscilla Centrepieces and Doilies (1915), Fig. 80, with straight points.', 'corpus batch 7 §1, §2', {
    symmetry: 5, title: 'Wedge star',
    rounds: [
      D('centre', { style: 'spoked', st: 'sc', ch: 5, per: 1 }), D('wedgestar', { grow: 7, taper: 6, form: 'centred' }), D('mesh'),
      D('covered', { st: 'sc' }), D('picotloops'),
    ],
  }),
  doily5('star-in-mesh', 'Star in mesh', 'Fig. 80 of the Priscilla Centrepieces and Doilies (1915) as it is worked: each round passes the first sc of a wedge and puts 3 sc in the corner, so the five points turn a stitch a round (rotation only), then the wedges trade stitch for loop into a net of 55 loops.', 'corpus batch 7 §1, §2', {
    symmetry: 5, mirror: false, title: 'Star in mesh',
    rounds: [
      D('centre', { style: 'spoked', st: 'sc', ch: 5, per: 1, ring: 'chain', ringCh: 5 }), D('wedgestar', { grow: 10, taper: 10, form: 'spiral', q: 3, c: 3, ch: 5 }),
      D('mesh', { ch: 5 }), D('mesh'), D('picotloops'),
    ],
  }),
];
