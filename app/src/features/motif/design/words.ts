// What the page says of a square, in few and plain words.
import type { DesignResult, MotifDesign, MotifShapeKind } from '@/core/motif';

export const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
export const pct = (x: number) => (Math.round(Math.abs(x) * 100) === 0 ? '±0 %' : `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)} %`);
export const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const SHAPE_LABEL: Record<MotifShapeKind, string> = { triangle: 'Triangle', square: 'Square', pentagon: 'Pentagon', hexagon: 'Hexagon', octagon: 'Octagon', circle: 'Circle' };
export const shapeName = (s: MotifShapeKind) => SHAPE_LABEL[s].toLowerCase();

/** How the whole of it lies, as sure as its least sure round. */
export function lying(d: Pick<DesignResult, 'rounds' | 'flat'>): { words: string; bad: boolean } {
  const off = d.rounds?.filter((r) => r.class === 'cup' || r.class === 'ruffle') ?? [];
  if (off.length) return { words: off[off.length - 1].class === 'cup' ? 'Cups' : 'Ruffles', bad: true };
  if (!d.flat) return { words: 'Not sure to lie flat', bad: true };
  return { words: d.rounds?.some((r) => r.loose) ? 'Lies flat, with loose loops' : 'Lies flat', bad: false };
}
export const across = (d: Pick<MotifDesign, 'edge'>) => 2 * d.edge.apothemMm;
export const sizeWords = (d: Pick<MotifDesign, 'edge'>) => `${cm(across(d))} across`;
/** "15 dc a side"; a circle has none: "72 stitches round". In US terms. */
export const sideWords = (d: Pick<MotifDesign, 'edge'>) => (d.edge.sides ? `${d.edge.stitchesPerSide} ${d.edge.stitch} a side` : `${d.edge.stitchesPerSide} ${d.edge.stitch} round`);

/** What its edge is like, and what it joins with. In US terms. */
export function edgeWords(d: Pick<MotifDesign, 'edge'>): { edge: string; size: string } {
  const e = d.edge;
  if (!e.sides) return { edge: `${e.stitchesPerSide} ${e.stitch} round.`, size: `${cm(2 * e.apothemMm)} across.` };
  const corner = e.cornerKind === 'ch-sp' ? `ch-${e.cornerChains} corners` : e.cornerKind === 'stitch' ? 'stitch corners' : 'no marked corners';
  return {
    edge: `${e.stitchesPerSide} ${e.stitch} along each side${e.hasChainSpaces ? ` (with ${e.spacesPerSide} chain spaces)` : ''}, ${corner}. It joins with anything that has ${e.stitchesPerSide} stitches along a side.`,
    size: `${cm(2 * e.apothemMm)} from side to side, ${cm(2 * e.circumradiusMm)} from corner to corner, each side ${cm(e.sideMm)}.`,
  };
}
