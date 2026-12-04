/**
 * Mandala presets, as data. Traditional, generic constructions (bands, ridges, crunch, popcorns,
 * front-post ribs, granny clusters, one-round petals) — no published designer's pattern. Every
 * number left out is solved for flatness; `params` pin only the character of a round.
 */
import { paletteById, paletteOf } from './colors';
import type { MandalaColorPlan, MandalaRound, MandalaSpec } from './types';

export interface MandalaPreset {
  id: string;
  label: string;
  blurb: string;
  /** Yarn the preset is sized for (a parameter-set id). */
  paramsId: string;
  /** Wanted diameter, cm (shown; the rounds are fixed). */
  sizeCm: number;
  spec: MandalaSpec;
}

const R = (motif: MandalaRound['motif'], params?: MandalaRound['params'], extra: Partial<MandalaRound> = {}): MandalaRound =>
  ({ motif, ...(params ? { params } : {}), ...extra });
const centre = (st: 'sc' | 'hdc' | 'dc' = 'dc') => R('centre', { style: 'solid', st, ring: 'mr' });

function preset(id: string, label: string, blurb: string, o: {
  symmetry: number; paletteId: string; plan: MandalaColorPlan; rounds: MandalaRound[]; paramsId?: string; sizeCm: number; title: string;
}): MandalaPreset {
  const pal = paletteById(o.paletteId)!;
  return {
    id, label, blurb, paramsId: o.paramsId ?? 'worsted-4_5.0mm', sizeCm: o.sizeCm,
    spec: { symmetry: o.symmetry, title: o.title, rounds: o.rounds, palette: paletteOf(pal.colors), colorPlan: o.plan, style: { lacy: 0.15 } },
  };
}

export const MANDALA_PRESETS: MandalaPreset[] = [
  preset('sunburst', 'Sunburst', 'Clusters radiating from a dc centre, granny rounds between solid bands, a shell edge.', {
    symmetry: 12, paletteId: 'bright', plan: { kind: 'cycle' }, sizeCm: 30, title: 'Sunburst mandala',
    rounds: [
      centre(), R('clusters', { legs: 3, ch: 1 }), R('granny', { size: 3, ch: 1 }), R('filler', { st: 'hdc' }),
      R('solid', { st: 'dc' }), R('popcorns', { kind: 'puff', ch: 1 }), R('filler', { st: 'sc' }), R('solid', { st: 'dc' }),
      R('granny', { size: 3, ch: 1 }), R('filler', { st: 'hdc' }), R('fans', { form: 'shell' }),
    ],
  }),
  preset('ripple-rings', 'Ripple rings', 'Solid bands separated by back-loop ridges and a crunch round — rings of colour with a raised line between them.', {
    symmetry: 8, paletteId: 'desert', plan: { kind: 'bands', band: 2 }, sizeCm: 30, title: 'Ripple rings mandala',
    rounds: [
      centre('hdc'), R('solid', { st: 'hdc' }), R('ridge', { st: 'sc' }), R('solid', { st: 'dc' }), R('ridge', { st: 'sc' }),
      R('crunch', { tall: 'dc' }), R('solid', { st: 'hdc' }), R('ridge', { st: 'sc' }), R('solid', { st: 'dc' }), R('ridge', { st: 'hdc' }),
      R('crunch', { tall: 'hdc' }), R('solid', { st: 'hdc' }), R('rim'),
    ],
  }),
  preset('petal-wheel', 'Petal wheel', 'Two rings of one-round petals on solid bands, finished with pointed petals.', {
    symmetry: 8, paletteId: 'rose', plan: { kind: 'gradient' }, sizeCm: 28, title: 'Petal wheel mandala',
    rounds: [
      centre(), R('solid', { st: 'dc' }), R('scallops', { form: 'round' }), R('filler', { st: 'sc' }), R('solid', { st: 'hdc' }),
      R('solid', { st: 'dc' }), R('scallops', { form: 'round' }), R('filler', { st: 'sc' }), R('solid', { st: 'dc' }),
      R('ridge', { st: 'sc' }), R('scallops', { form: 'pointed' }),
    ],
  }),
  preset('ribbed-spokes', 'Ribbed spokes', 'Front-post ribs carried round over round: raised spokes from the centre to the edge, in two stages.', {
    symmetry: 8, paletteId: 'ocean', plan: { kind: 'mirror' }, sizeCm: 32, title: 'Ribbed spokes mandala',
    rounds: [
      centre(), R('solid', { st: 'dc' }), R('relief', { st: 'dc', post: 'dc', per: 1 }), R('relief', { st: 'dc', post: 'dc' }),
      R('relief', { st: 'dc', post: 'dc' }), R('relief', { st: 'dc', post: 'dc' }), R('ridge', { st: 'sc' }),
      R('relief', { st: 'hdc', post: 'dc', per: 2 }, { double: true }), R('relief', { st: 'hdc', post: 'dc' }), R('relief', { st: 'hdc', post: 'dc' }),
      R('relief', { st: 'dc', post: 'dc' }), R('solid', { st: 'hdc' }), R('rim'), R('picot', { picot: 3 }),
    ],
  }),
  preset('granny-mandala', 'Granny mandala', 'Granny clusters round after round from a cluster centre, a straightening round and a picot rim.', {
    symmetry: 6, paletteId: 'boho', plan: { kind: 'cycle' }, sizeCm: 30, title: 'Granny mandala',
    rounds: [
      centre(), R('granny', { size: 3, ch: 1 }), R('granny', { size: 3, ch: 1 }), R('granny', { size: 3, ch: 1 }),
      R('granny', { size: 3, ch: 1 }), R('granny', { size: 3, ch: 1 }), R('granny', { size: 3, ch: 1 }),
      R('filler', { st: 'hdc' }), R('solid', { st: 'dc' }), R('picot', { picot: 3 }),
    ],
  }),
  preset('starburst', 'Starburst', 'Popcorns, then a solid band where the repeats double from 8 to 16, V-stitch rays and pointed petals.', {
    symmetry: 8, paletteId: 'bright', plan: { kind: 'random', seed: 11 }, sizeCm: 34, title: 'Starburst mandala',
    rounds: [
      centre(), R('solid', { st: 'dc' }), R('popcorns', { kind: 'pc', ch: 1 }), R('filler', { st: 'sc' }), R('solid', { st: 'dc' }),
      R('ridge', { st: 'sc' }), R('solid', { st: 'dc' }, { double: true }), R('vstitch', { gap: 1 }), R('filler', { st: 'hdc' }),
      R('crunch', { tall: 'dc' }), R('solid', { st: 'hdc' }), R('scallops', { form: 'pointed' }),
    ],
  }),
  preset('rainbow-rings', 'Rainbow rings', 'One colour per round through the rainbow: solid hdc and dc rounds with back-loop ridges.', {
    symmetry: 12, paletteId: 'rainbow', plan: { kind: 'cycle' }, sizeCm: 30, title: 'Rainbow rings mandala',
    rounds: [
      centre('dc'), R('solid', { st: 'dc' }), R('ridge', { st: 'hdc' }), R('solid', { st: 'dc' }), R('ridge', { st: 'hdc' }),
      R('solid', { st: 'dc' }), R('ridge', { st: 'hdc' }), R('solid', { st: 'dc' }), R('ridge', { st: 'hdc' }), R('solid', { st: 'dc' }),
      R('ridge', { st: 'hdc' }), R('rim'),
    ],
  }),
  preset('popcorn-garden', 'Popcorn garden', 'Popcorns set into dc bands, a ring of bobbles and a moss band — a bumpy, tactile mandala.', {
    symmetry: 6, paletteId: 'boho', plan: { kind: 'bands', band: 3 }, sizeCm: 30, title: 'Popcorn garden mandala',
    rounds: [
      centre(), R('solid', { st: 'dc' }), R('accent', { kind: 'pc', st: 'dc' }), R('solid', { st: 'hdc' }), R('accent', { kind: 'pc', st: 'dc' }),
      R('solid', { st: 'hdc' }), R('popcorns', { kind: 'bobble', ch: 1 }), R('filler', { st: 'sc' }), R('moss', { ch: 1 }), R('moss', { ch: 1 }),
      R('filler', { st: 'sc' }), R('accent', { kind: 'puff', st: 'dc' }), R('solid', { st: 'hdc' }), R('fans', { form: 'shell' }),
    ],
  }),
  preset('moss-medallion', 'Moss medallion', 'Linen-stitch bands between ridges in a two-colour scheme — flat, woven-looking and quick.', {
    symmetry: 8, paletteId: 'navy-cream', plan: { kind: 'bands', band: 2 }, sizeCm: 26, title: 'Moss medallion',
    rounds: [
      centre('hdc'), R('solid', { st: 'hdc' }), R('moss', { ch: 1 }), R('moss', { ch: 1 }), R('filler', { st: 'sc' }), R('ridge', { st: 'sc' }),
      R('moss', { ch: 1 }), R('moss', { ch: 1 }), R('moss', { ch: 1 }), R('filler', { st: 'sc' }), R('ridge', { st: 'hdc' }), R('rim'),
    ],
  }),
  preset('simple-coaster', 'Simple coaster', 'Five quick rounds in cotton: dc, a crunch round, a ridge and a picot edge.', {
    symmetry: 6, paletteId: 'red-white', plan: { kind: 'cycle' }, sizeCm: 11, title: 'Simple coaster mandala', paramsId: 'dk-3_4.0mm',
    rounds: [centre(), R('solid', { st: 'dc' }), R('crunch', { tall: 'dc' }), R('ridge', { st: 'sc' }), R('picot', { picot: 3 })],
  }),
];
