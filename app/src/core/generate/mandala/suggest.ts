/**
 * Data for the mandala mode of `suggestNext` (suggest.ts): the round order offered in the layer
 * builder, how well each round follows another (the "add a round" ranking), the edgings, the
 * three-round continuations and the centres to start with.
 */
import type { MotifId, RoundSpec } from '../types';

/** Rounds the mandala layer builder offers, in menu order. */
export const MANDALA_ORDER: MotifId[] = [
  'centre', 'solid', 'ridge', 'crunch', 'moss', 'relief', 'accent', 'popcorns', 'granny', 'vstitch', 'shells', 'scallops',
  'clusters', 'puffs', 'filler', 'mesh', 'rim', 'fans', 'picot',
];

type W = Partial<Record<MotifId, number>>;
/** How naturally one round follows another (higher = more usual). Heavy after heavy is low. */
export const MANDALA_GRAMMAR: Partial<Record<MotifId, W>> = {
  centre: { solid: 3, clusters: 1.5, granny: 1.5, ridge: 1, popcorns: 1 },
  solid: { ridge: 2.5, crunch: 2, relief: 2, accent: 2, popcorns: 1.5, scallops: 1.5, moss: 1.5, granny: 1, vstitch: 1, solid: 1 },
  ridge: { solid: 2.5, crunch: 2, relief: 1.5, accent: 1.5, scallops: 1, moss: 1 },
  crunch: { solid: 3, ridge: 2.5 },
  moss: { moss: 2.5, filler: 2 },
  relief: { relief: 3, solid: 2, ridge: 1.5 },
  accent: { solid: 3, ridge: 2 },
  popcorns: { filler: 3, granny: 1 },
  granny: { granny: 2.5, filler: 2 },
  vstitch: { filler: 2.5, vstitch: 1, shells: 1 },
  shells: { filler: 3, granny: 1 },
  scallops: { filler: 3 },
  clusters: { filler: 2.5, granny: 1.5 },
  puffs: { filler: 2.5, granny: 1 },
  filler: { solid: 2.5, ridge: 2, crunch: 1.5, relief: 1.5, accent: 1.5, scallops: 1 },
  mesh: { filler: 2, granny: 2 },
  rim: { picot: 2 },
};

/** Edgings offered under "Finish it". */
export const MANDALA_EDGES: { label: string; add: RoundSpec[]; why: string }[] = [
  { label: 'Picot edge', add: [{ motif: 'picot', params: { picot: 3 } }], why: 'sc all round with a picot every few stitches' },
  { label: 'Shell edge', add: [{ motif: 'fans', params: { form: 'shell' } }], why: 'dc shells with an sc between: a scalloped rim' },
  { label: 'Pointed petals', add: [{ motif: 'scallops', params: { form: 'pointed' } }], why: '(dc, tr, picot, tr, dc) petals: a star-like rim' },
  { label: 'Plain sc edge', add: [{ motif: 'rim' }], why: 'a clean, firm round of sc' },
];

/** Three-round continuations, by what the outer round leaves (stitches / chain spaces). */
export const MANDALA_CONTINUATIONS: {
  style: 'lacy' | 'solid' | 'dramatic'; label: string; why: string; solid: RoundSpec[][]; lace: RoundSpec[][];
}[] = [
  {
    style: 'solid', label: 'Textured', why: 'a textured round between plain rounds — a new colour band',
    solid: [[{ motif: 'ridge' }, { motif: 'crunch' }, { motif: 'solid' }], [{ motif: 'solid' }, { motif: 'accent', params: { kind: 'pc' } }, { motif: 'solid' }], [{ motif: 'moss' }, { motif: 'moss' }, { motif: 'filler' }]],
    lace: [[{ motif: 'filler' }, { motif: 'crunch' }, { motif: 'solid' }], [{ motif: 'filler' }, { motif: 'ridge' }, { motif: 'solid' }], [{ motif: 'granny' }, { motif: 'filler' }, { motif: 'ridge' }]],
  },
  {
    style: 'lacy', label: 'Ribs & ridges', why: 'front-post ribs carried over three rounds, or ridges between bands',
    solid: [[{ motif: 'relief', params: { per: 1 } }, { motif: 'relief' }, { motif: 'relief' }], [{ motif: 'relief', params: { per: 2 } }, { motif: 'relief' }, { motif: 'ridge' }], [{ motif: 'ridge' }, { motif: 'solid' }, { motif: 'ridge' }]],
    lace: [[{ motif: 'filler' }, { motif: 'relief', params: { per: 1 } }, { motif: 'relief' }], [{ motif: 'filler' }, { motif: 'ridge' }, { motif: 'ridge' }]],
  },
  {
    style: 'dramatic', label: 'Bold', why: 'petals, popcorns or clusters with a plain round to settle them',
    solid: [[{ motif: 'scallops', params: { form: 'round' } }, { motif: 'filler' }, { motif: 'solid' }], [{ motif: 'popcorns', params: { kind: 'pc' } }, { motif: 'filler' }, { motif: 'solid' }], [{ motif: 'shells', params: { alt: 1, gap: 0 } }, { motif: 'filler' }, { motif: 'ridge' }]],
    lace: [[{ motif: 'scallops', params: { form: 'round' } }, { motif: 'filler' }, { motif: 'solid' }], [{ motif: 'granny' }, { motif: 'granny' }, { motif: 'filler' }]],
  },
];

/** Centres offered on an empty stack. */
export const MANDALA_CENTRES: { label: string; params: RoundSpec['params']; why: string }[] = [
  { label: 'Solid dc centre', params: { style: 'solid', st: 'dc', ring: 'mr' }, why: 'the usual start: dc into a magic ring' },
  { label: 'Solid hdc centre', params: { style: 'solid', st: 'hdc', ring: 'mr' }, why: 'a smaller, firmer start' },
  { label: 'Spoked centre', params: { style: 'spoked', st: 'dc', ring: 'mr' }, why: 'dc with a chain between — granny rounds from round 2' },
];
