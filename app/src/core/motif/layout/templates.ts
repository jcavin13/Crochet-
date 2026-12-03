/**
 * Project templates (tiling, region, typical motif, joins, border) and layout suggestions for a
 * set of designs.
 */
import { SIDES_OF, type MotifDesign } from '../types';
import { judge } from './compat';
import { JOIN_BY_ID } from './join';
import { tilingSide } from './plan';
import { DEFAULT_SPEC, type BorderRoundKind, type JoinMethodId, type LayoutSpec } from './spec';
import { fitCounts, TILINGS, type Region, type TilingId, type TilingOptions } from './tilings';

export interface ProjectTemplate {
  id: string;
  name: string;
  blurb: string;
  tiling: TilingId;
  region: Region;
  options?: TilingOptions;
  /** suggested motif (a sample id) and the typical motif size */
  motif: string;
  filler?: string;
  motifCm: string;
  copies?: number;
  join: JoinMethodId;
  border: BorderRoundKind[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  { id: 'baby', name: 'Baby blanket', blurb: 'About 90 × 90 cm of granny squares.', tiling: 'square-grid', region: { kind: 'size', widthCm: 90, heightCm: 90 }, motif: 'sample:granny', motifCm: '12–15 cm squares', join: 'sc-ridge', border: ['sc', 'dc', 'sc'] },
  { id: 'throw', name: 'Throw', blurb: 'A sofa throw, about 127 × 152 cm.', tiling: 'square-grid', region: { kind: 'size', widthCm: 127, heightCm: 152 }, motif: 'sample:granny', motifCm: '12–20 cm squares', join: 'jayg', border: ['sc', 'hdc', 'sc'] },
  { id: 'hex-throw', name: 'Hexagon throw', blurb: 'Honeycomb with half hexagons straightening the sides.', tiling: 'hex-pointy', region: { kind: 'size', widthCm: 110, heightCm: 140 }, options: { straighten: true }, motif: 'sample:hexagon', motifCm: '11–15 cm hexagons', join: 'slst', border: ['sc', 'sc'] },
  { id: 'oct-throw', name: 'Octagon throw', blurb: 'Octagons with small squares on point between them.', tiling: 'oct-square', region: { kind: 'size', widthCm: 110, heightCm: 130 }, options: { straighten: true }, motif: 'sample:octagon', filler: 'sample:small-square', motifCm: '15–20 cm octagons', join: 'whip-blo', border: ['sc', 'dc', 'sc'] },
  { id: 'scarf', name: 'Scarf', blurb: 'One motif wide, about 170 cm long.', tiling: 'strip', region: { kind: 'size', widthCm: 170, heightCm: 10 }, motif: 'sample:solid', motifCm: '8–12 cm', join: 'slst', border: ['sc'] },
  { id: 'scarf-2', name: 'Wide scarf (2 × N)', blurb: 'Two motifs wide.', tiling: 'strip', region: { kind: 'rect', cols: 16, rows: 2 }, motif: 'sample:solid', motifCm: '8–12 cm', join: 'slst', border: ['sc', 'picot'] },
  { id: 'runner', name: 'Table runner', blurb: 'Squares on point with setting triangles, about 35 × 140 cm.', tiling: 'square-diamond', region: { kind: 'size', widthCm: 140, heightCm: 35 }, options: { straighten: true }, motif: 'sample:solid', motifCm: '10 cm squares', join: 'whip-blo', border: ['sc', 'shell'] },
  { id: 'cushion', name: 'Cushion cover', blurb: 'Two 3 × 3 panels joined round three sides, plus an edging.', tiling: 'square-grid', region: { kind: 'rect', cols: 3, rows: 3 }, copies: 2, motif: 'sample:granny', motifCm: '13 cm for a 40 cm cushion', join: 'slst', border: ['sc', 'sc'] },
  { id: 'coasters', name: 'Coaster set', blurb: 'Six separate motifs with their own edging.', tiling: 'strip', region: { kind: 'rect', cols: 3, rows: 2 }, motif: 'sample:circle', motifCm: '10 cm', join: 'none', border: ['sc'] },
  { id: 'bunting', name: 'Bunting', blurb: 'Ten triangles on a chain cord.', tiling: 'bunting', region: { kind: 'rect', cols: 10, rows: 1 }, options: { gapMm: 40 }, motif: 'sample:triangle', motifCm: '15–20 cm triangles', join: 'cord', border: [] },
  { id: 'tote', name: 'Tote bag panels', blurb: 'Two 3 × 3 panels of solid squares, sewn firmly.', tiling: 'square-grid', region: { kind: 'rect', cols: 3, rows: 3 }, copies: 2, motif: 'sample:solid', motifCm: '10–12 cm', join: 'whip-both', border: ['sc', 'sc'] },
  { id: 'hex-rug', name: 'Hexagon rug', blurb: 'A big hexagon of 19 hexagons.', tiling: 'hex-pointy', region: { kind: 'hex', n: 3 }, motif: 'sample:hexagon', motifCm: '15–20 cm (bulky yarn)', join: 'sc-ridge', border: ['sc', 'sc'] },
];

/** A spec from a template (keeps the palette, seed and units of `base`). */
export function applyTemplate(t: ProjectTemplate, base: LayoutSpec = DEFAULT_SPEC, designs: MotifDesign[] = []): LayoutSpec {
  const has = (id: string) => designs.some((d) => d.id === id);
  const kinds: LayoutSpec['kinds'] = { [t.tiling === 'oct-square' ? 'O' : 'A']: { designs: [{ id: t.motif, weight: 1, colorways: [] }], blocks: 'checkerboard' } };
  if (t.filler) kinds.S = { designs: [{ id: t.filler, weight: 1, colorways: [] }], blocks: 'checkerboard' };
  // keep the user's own motif if it already has the right shape
  const keep = Object.values(base.kinds)[0]?.designs[0];
  if (keep && !keep.id.startsWith('sample:') && has(keep.id)) {
    const d = designs.find((x) => x.id === keep.id)!;
    const want = designs.find((x) => x.id === t.motif)?.shape;
    if (!want || d.shape === want) Object.values(kinds)[0]!.designs = [{ ...keep }];
  }
  const joinColor = base.join.color;
  return {
    ...base, name: t.name, template: t.id, tiling: t.tiling, region: t.region, options: t.options ?? {}, mask: [], kinds, paint: {},
    join: { method: t.join, color: joinColor },
    border: { enabled: t.border.length > 0, rounds: t.border.map((k, i) => ({ kind: k, color: i % 2 ? base.palette[2]?.key ?? joinColor : joinColor })) },
    copies: t.copies ?? 1,
  };
}

export interface LayoutSuggestion {
  id: string;
  name: string;
  why: string;
  tiling: TilingId;
  region: Region;
  options: TilingOptions;
  kinds: LayoutSpec['kinds'];
  score: number;
}

/** Layouts that suit the given designs (and an optional finished size). */
export function suggestLayouts(designs: MotifDesign[], constraints: { widthCm?: number; heightCm?: number } = {}): LayoutSuggestion[] {
  const out: LayoutSuggestion[] = [];
  const W = (constraints.widthCm ?? 100) * 10, H = (constraints.heightCm ?? 120) * 10;
  const kindOf = (id: string) => ({ designs: [{ id, weight: 1, colorways: [] }], blocks: 'checkerboard' as const });
  const whip = JOIN_BY_ID['whip-blo'];
  for (const d of designs) {
    if (!d.id) continue;
    for (const t of TILINGS) {
      const main = t.kinds.find((k) => k.role === 'main')!;
      if (main.shape !== d.shape || t.id === 'rows') continue;
      const s = tilingSide(d);
      const fillers = t.kinds.filter((k) => k.role === 'filler');
      const kinds: LayoutSpec['kinds'] = { [main.id]: kindOf(d.id) };
      let score = 1, why = `${d.title} in a ${t.name.toLowerCase()}`;
      let ok = true;
      for (const f of fillers) {
        if (t.fillersOption) continue;
        let best: { d: MotifDesign; diff: number } | undefined;
        for (const e of designs) {
          if (!e.id || e.shape !== f.shape || e.id === d.id) continue;
          const j = judge(d, e, [main.id, f.id], whip);
          if (!best || j.diff < best.diff) best = { d: e, diff: j.diff };
        }
        if (!best) { ok = false; break; }
        kinds[f.id] = kindOf(best.d.id!);
        score += best.diff <= 0.04 ? 2 : best.diff <= 0.1 ? 0.5 : -2;
        why += `, ${f.label.toLowerCase()}: ${best.d.title}${best.diff <= 0.04 ? ' (sides match)' : ` (sides ${Math.round(best.diff * 100)} % apart)`}`;
      }
      if (!ok) continue;
      const fit = fitCounts(t.id, s, d.shape, W, H, {});
      const region: Region = t.id === 'bunting' ? { kind: 'rect', cols: 10, rows: 1 } : t.id === 'ring' ? { kind: 'rect', cols: Math.max(6, Math.round(600 / s)), rows: 1 } : t.id === 'strip' ? { kind: 'rect', cols: Math.max(4, Math.round(1700 / s)), rows: 1 } : { kind: 'rect', cols: fit.cols, rows: fit.rows };
      if (t.family === 'line') score -= 0.5;
      if (SIDES_OF[d.shape] === 0 && t.family !== 'circle') score -= 0.5;
      out.push({ id: `${t.id}|${d.id}`, name: t.name, why, tiling: t.id, region, options: t.straighten ? { straighten: true } : {}, kinds, score });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 12);
}
