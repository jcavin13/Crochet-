/** Preset designs, as data: a DoilySpec each (parameters left on auto are solved for flatness). */
import type { DoilySpec } from './types';

export interface Preset {
  id: string;
  label: string;
  blurb: string;
  spec: DoilySpec;
}

export const PRESETS: Preset[] = [
  {
    id: 'classic-12',
    label: 'Classic 12-point',
    blurb: 'Wheel centre, open shells, a mesh of growing loops and a picot edge.',
    spec: {
      symmetry: 12, title: 'Classic twelve-point doily',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'dc' } },
        { motif: 'spokes', params: { st: 'dc' } },
        { motif: 'shells', params: { gap: 1 } },
        { motif: 'mesh' },
        { motif: 'arches' },
        { motif: 'shells', params: { alt: 0 } },
        { motif: 'mesh' },
        { motif: 'arches' },
        { motif: 'picot' },
      ],
    },
  },
  {
    id: 'spiderweb',
    label: 'Spiderweb',
    blurb: 'Long spokes, then loops on loops that lengthen outwards, finished with scallops.',
    spec: {
      symmetry: 10, title: 'Spiderweb doily', style: { lacy: 0.9 },
      rounds: [
        { motif: 'centre', params: { style: 'spoked' } },
        { motif: 'spokes', params: { st: 'tr' } },
        { motif: 'mesh' },
        { motif: 'arches' },
        { motif: 'arches' },
        // a third arches round (1 sc per loop) can only stay flat with its loops pulled taut
        // (−22% at nominal loop length, review R4), so the outer loop round is a mesh
        { motif: 'mesh' },
        { motif: 'fans', params: { form: 'scallop' } },
        { motif: 'picot' },
      ],
    },
  },
  {
    id: 'shell-fan',
    label: 'Shell fan',
    blurb: 'A solid centre opening into rings of shells and a scalloped fan edge.',
    spec: {
      symmetry: 8, title: 'Shell fan doily', style: { lacy: 0.5 },
      // engine 2: the spoked centre writes the spokes it counts (before it, one a repeat whatever per was solved to)
      engine: 2,
      rounds: [
        { motif: 'centre', params: { st: 'dc' } },
        { motif: 'solid', params: { st: 'dc' } },
        { motif: 'shells', params: { alt: 1 } },
        { motif: 'shells', params: { gap: 2 } },
        { motif: 'mesh' },
        { motif: 'shells', params: { alt: 1 } },
        { motif: 'fans', params: { form: 'scallop' } },
      ],
    },
  },
  {
    id: 'petal-flower',
    label: 'Petal flower',
    blurb: 'A ring of clusters, treble-cluster petals, netting and a picot edge.',
    spec: {
      symmetry: 8, title: 'Petal flower doily',
      // engine 2: the spoked centre writes the spokes it counts (before it, one a repeat whatever per was solved to)
      engine: 2,
      rounds: [
        { motif: 'centre', params: { st: 'dc' } },
        { motif: 'clusters' },
        { motif: 'mesh' },
        { motif: 'petals', params: { base: 'tr' } },
        { motif: 'mesh' },
        { motif: 'arches' },
        { motif: 'vstitch' },
        { motif: 'picot' },
      ],
    },
  },
  {
    id: 'popcorn-mandala',
    label: 'Popcorn mandala',
    blurb: 'Mostly solid: dc bands with popcorn and puff accents, a V-stitch ring and a picot rim.',
    spec: {
      symmetry: 6, title: 'Popcorn mandala', style: { lacy: 0.2 },
      rounds: [
        { motif: 'centre', params: { st: 'dc' } },
        { motif: 'solid', params: { st: 'dc' } },
        { motif: 'accent', params: { kind: 'pc' } },
        { motif: 'solid', params: { st: 'dc' } },
        { motif: 'vstitch' },
        { motif: 'filler' },
        { motif: 'accent', params: { kind: 'puff' } },
        { motif: 'solid' },
        { motif: 'picot' },
      ],
    },
  },
  {
    id: 'coaster',
    label: 'Little coaster',
    blurb: 'Five quick rounds: a solid disc, puffs and a fan edge.',
    spec: {
      symmetry: 6, title: 'Puff coaster', style: { lacy: 0.3 },
      rounds: [
        { motif: 'centre', params: { st: 'dc' } },
        { motif: 'solid', params: { st: 'dc' } },
        { motif: 'puffs' },
        { motif: 'shells', params: { alt: 0 } },
        { motif: 'fans', params: { form: 'shell' } },
      ],
    },
  },
  {
    id: 'ruffle-rim',
    label: 'Ruffled rim',
    // the over-full rounds are solid: extra fullness in fans or chain loops scallops the edge and
    // blocks out flat (spec/flatness.md v0.4), only solid fabric really waves
    blurb: 'A flat lace centre whose last two rounds are solid and deliberately over-full, so the edge waves.',
    spec: {
      symmetry: 12, title: 'Ruffled rim doily', target: { shape: 'ruffle', rounds: 2, amount: 0.15 },
      rounds: [
        { motif: 'centre' },
        { motif: 'spokes' },
        { motif: 'mesh' },
        { motif: 'shells', params: { alt: 1 } },
        { motif: 'mesh' },
        { motif: 'shells', params: { alt: 0, gap: 0 } },
        { motif: 'solid', params: { st: 'dc' } },
        { motif: 'solid', params: { st: 'dc' } },
      ],
    },
  },
  {
    id: 'bowl',
    label: 'Little bowl',
    blurb: 'Solid rounds that stop increasing at the end, so the sides rise into a bowl.',
    spec: {
      symmetry: 6, title: 'Little bowl', target: { shape: 'bowl', rounds: 3, amount: 0.25 }, style: { lacy: 0 },
      rounds: [
        { motif: 'centre', params: { st: 'sc' } },
        { motif: 'solid', params: { st: 'sc' } },
        { motif: 'solid', params: { st: 'sc' } },
        { motif: 'solid', params: { st: 'sc' } },
        { motif: 'solid', params: { st: 'sc' } },
        { motif: 'solid', params: { st: 'sc' } },
        { motif: 'solid', params: { st: 'sc' } },
        { motif: 'solid', params: { st: 'sc' } },
      ],
    },
  },
  {
    id: 'irish-rose',
    label: 'Irish rose',
    blurb: 'A rose of three petal tiers, each on loops worked behind the last into the round below, then arches and a picot edge.',
    spec: {
      symmetry: 8, title: 'Irish rose doily',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'dc' } },
        { motif: 'spokes', params: { st: 'dc' } },
        { motif: 'rose', params: { tiers: 3, petal: 'irish' } },
        { motif: 'arches' },
        { motif: 'picot' },
      ],
    },
  },
  {
    id: 'leaf-rosette',
    label: 'Leaf rosette',
    blurb: 'Two rings of two-sided leaves (after Kerzman, 1883), the tips joined with chains, a mesh and a picot crown.',
    spec: {
      symmetry: 8, title: 'Leaf rosette',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'sc', per: 2 } },
        { motif: 'spokes', params: { st: 'dc', ch: 1 } },
        { motif: 'leaves', params: { tiers: 2, finish: 'sc' } },
        { motif: 'mesh' },
        { motif: 'picotjoin' },
      ],
    },
  },
  // design elements, round two (vintage techniques the designer did not make; docs/technique_mining.md)
  {
    id: 'picot-scallops',
    label: 'Picot scallops',
    blurb: 'A five-point star of long arches, each worked over with sc and studded with three picots (after Beeton, 1870).',
    spec: {
      symmetry: 5, title: 'Picot scallop star',
      // engine 2: the spoked centre writes the spokes it counts (before it, one a repeat whatever per was solved to)
      engine: 2,
      rounds: [
        // two spokes a repeat, as the plan always counted (the arches and picot round stay as they were)
        { motif: 'centre', params: { style: 'spoked', per: 2 } },
        { motif: 'mesh' },
        { motif: 'arches' },
        { motif: 'picotarch', params: { picots: 3 } },
      ],
    },
  },
  {
    id: 'victorian-fans',
    label: 'Victorian fans',
    blurb: 'Open fans with chain loops between, crowned with a V on each fan and a tie in each loop (after Beeton, 1870), then picot scallops.',
    spec: {
      symmetry: 6, title: 'Victorian fan rosette',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'dc' } },
        { motif: 'solid' },
        { motif: 'shellloop', params: { crown: 1, open: 1, size: 3, st: 'tr' } },
        { motif: 'mesh' },
        { motif: 'picotarch' },
      ],
    },
  },
  {
    id: 'trtr-wheel',
    label: 'Long-spoke wheel',
    blurb: 'Triple-treble spokes worked between the stitches, the bars covered with sc, a fine mesh and a crab-stitch edge.',
    spec: {
      symmetry: 10, title: 'Long-spoke wheel',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'dc' } },
        { motif: 'solid' },
        { motif: 'wheel', params: { st: 'trtr', between: 1, cover: 1 } },
        { motif: 'mesh' },
        { motif: 'crab' },
      ],
    },
  },
  {
    id: 'fringe-rosette',
    label: 'Fringed rosette',
    blurb: 'A solid rosette with a ring of puffs, finished with a fringe of chain loops (after the 1888 tea-cosy rosette).',
    spec: {
      symmetry: 8, title: 'Fringed rosette',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'sc' } },
        { motif: 'solid' },
        { motif: 'solid' },
        { motif: 'accent', params: { kind: 'puff' } },
        { motif: 'solid' },
        { motif: 'fringe' },
      ],
    },
  },
  {
    id: 'chain-lace',
    label: 'Chain-mesh lace',
    blurb: 'Loops, then dc worked into single chains of each loop (after the 1888 Mat No. 21), more loops and a loop-fringe edge.',
    spec: {
      symmetry: 8, title: 'Chain-mesh lace',
      // engine 2: the spoked centre writes the spokes it counts (before it, one a repeat whatever per was solved to)
      engine: 2,
      rounds: [
        // two spokes a repeat, as the plan always counted, and the first loops in every other space:
        // left free, the loops take every space and the whole doily doubles to 16-fold
        { motif: 'centre', params: { style: 'spoked', per: 2 } },
        { motif: 'mesh', params: { per: 1 } },
        { motif: 'mesh' },
        { motif: 'chainmesh', params: { k: 3, st: 'dc' } },
        { motif: 'mesh' },
        { motif: 'fringe' },
      ],
    },
  },
  {
    id: 'crab-coaster',
    label: 'Crab-edged coaster',
    blurb: 'A firm coaster with a ring of popcorns and a corded crab-stitch (reverse sc) edge.',
    spec: {
      symmetry: 8, title: 'Crab-edged coaster',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'dc' } },
        { motif: 'solid' },
        { motif: 'accent', params: { kind: 'pc' } },
        { motif: 'solid' },
        { motif: 'crab' },
      ],
    },
  },
  // design elements, round three (corpus batch 5)
  {
    id: 'ridged-rosette',
    label: 'Ridged popcorn rosette',
    blurb: 'Rounds turned to and fro in the back loop, so ridges show on both sides (after Kerzman\'s No. I Square), a ring of popcorns (after Clark\'s belt) and a picot edge.',
    spec: {
      symmetry: 8, title: 'Ridged popcorn rosette',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'sc' } },
        { motif: 'ridges', params: { rounds: 4 } },
        { motif: 'bumps', params: { kind: 'pc' } },
        { motif: 'solid' },
        { motif: 'picot' },
      ],
    },
  },
  {
    id: 'raised-coaster',
    label: 'Raised-cluster coaster',
    blurb: 'Clusters worked down into the round below the last, in two offset tiers (after Kerzman\'s No. XII Shell Stitch), on a firm sc ground with a crab-stitch edge.',
    spec: {
      symmetry: 6, title: 'Raised-cluster coaster',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'sc' } },
        { motif: 'solid' },
        { motif: 'solid' },
        { motif: 'raised', params: { tiers: 2 } },
        { motif: 'solid' },
        { motif: 'crab' },
      ],
    },
  },
  {
    id: 'point-rosette',
    label: 'Graduated-point rosette',
    blurb: 'A solid ring, chain scallops and eleven points worked back from the hook, short to tall, each fastened into the next scallop (after Beeton\'s rosette No. 280); the last point ends beside the first, so the round closes on itself without a join.',
    spec: {
      symmetry: 11, title: 'Graduated-point rosette',
      rounds: [
        { motif: 'centre', params: { style: 'solid', st: 'sc' } },
        { motif: 'solid' },
        { motif: 'gradpoints' },
      ],
    },
  },
  {
    id: 'tiered-star',
    label: 'Five-point shell star',
    blurb: 'Five points in the loops of a spoked centre, then tiers of shells on their tips with loops either side (after the Lady\'s Crochet-Book antimacassar star), closed with a straightening round.',
    spec: {
      symmetry: 5, title: 'Five-point shell star',
      // engine 2: the spoked centre writes the spokes it counts (before it, one a repeat whatever per was solved to)
      engine: 2,
      rounds: [
        // two spokes a repeat, as the plan always counted: left free, engine 2 solves three tr spokes
        // a repeat and two-tier points that need firm pinning
        { motif: 'centre', params: { style: 'spoked', per: 2 } },
        { motif: 'mesh' },
        { motif: 'startier', params: { rounds: 4 } },
        { motif: 'filler' },
      ],
    },
  },
];
