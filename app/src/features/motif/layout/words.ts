// What the planner's core says, in the words of this page.
import type { LayoutPlan, PlacementRule } from '@/core/motif/layout';

/** Its notes speak of tabs and terms of an earlier page. */
export const plainly = (s: string): string => s
  .replace(/ ?\(sample\)/g, '')
  .replace(/\bin the Design tab\b/g, 'under “One square”')
  .replace(/^Re-solve (.*?) to (\d+) (?:sts|stitches) per side/i, 'Work $1 out again with $2 stitches a side')
  .replace(/\bre-solve (.*?) to (\d+) (?:sts|stitches)(?: per side)?/gi, 'work $1 out again with $2 stitches a side');
/** (its first note is about how the page once was) */
export const joinNotes = (plan: LayoutPlan): string[] => plan.joining.notes.filter((n) => !n.startsWith('The joins below are the planning estimate')).map(plainly);

const NOUN: Record<string, [string, string]> = { square: ['square', 'squares'], hexagon: ['hexagon', 'hexagons'], octagon: ['octagon', 'octagons'], triangle: ['triangle', 'triangles'], pentagon: ['pentagon', 'pentagons'], circle: ['circle', 'circles'] };
/** "80 squares", "50 pieces": what there is to make. */
export const piecesOf = (plan: LayoutPlan): string => { const n = plan.totals.pieces, one = plan.kinds.filter((k) => k.count > 0).length === 1, [a, b] = (one && NOUN[plan.shape]) || ['piece', 'pieces']; return `${n} ${n === 1 ? a : b}`; };
export const fmt = (mm: number, units: 'cm' | 'in', d = 0) => (units === 'cm' ? `${(mm / 10).toFixed(d)} cm` : `${(mm / 25.4).toFixed(d)} in`);
/** "115 × 153 cm" */
export const sizeOf = (plan: LayoutPlan, d = 0) => { const u = plan.spec.units, k = u === 'cm' ? 10 : 25.4; return `${(plan.size.widthMm / k).toFixed(d)} × ${(plan.size.heightMm / k).toFixed(d)} ${u}`; };
export const usedTitles = (plan: LayoutPlan): string[] => [...new Set(plan.totals.rows.map((r) => plainly(r.designTitle)))];

export const PLACEMENTS: { value: PlacementRule; label: string; title?: string }[] = [
  { value: 'no-adjacent', label: 'By chance, no two alike', title: 'Never the same colourway on both sides of a seam' }, { value: 'random', label: 'By chance' }, { value: 'checkerboard', label: 'Checkerboard' }, { value: 'diagonal', label: 'Diagonal stripes' },
  { value: 'rings', label: 'Rings' }, { value: 'rows', label: 'Rows' }, { value: 'columns', label: 'Columns' }, { value: 'gradient-lr', label: 'Gradient →' }, { value: 'gradient-centre', label: 'Gradient from the centre' }, { value: 'mirror', label: 'Mirror' },
];
