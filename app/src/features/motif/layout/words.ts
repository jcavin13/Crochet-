// What the planner's core says, in the words of this page.
import type { LayoutPlan, PlacementRule } from '@/core/motif/layout';

/** Its notes speak of tabs, slots and compiling, as an earlier page did. */
export const plainly = (s: string): string => s
  .replace(/ ?\(sample\)/g, '')
  .replace(/^(half|quarter) slots without a (?:half|quarter) motif: they are estimated as (?:half|a quarter) of (.*?) — make a (?:half|quarter) motif in the Design tab to compile them$/, 'They are reckoned as a $1 of $2. How to work one is under “One square”, “Join”')
  .replace(/^one of the two motifs is not in the compiled project \(see above\)\.?$/, 'One of the two is a part of a motif that is not checked')
  .replace(/^part of the assembly is joined in words only, so the compiled pieces do not make one closed outline$/, 'some of the joins are in words only')
  .replace(/\bin the Design tab\b/g, 'under “One square”')
  .replace(/\bleft out of the compiled project\b/, 'not in the checked pattern')
  .replace(/^The (?:project|border) does not compile\b/, 'It cannot be written out').replace(/\bNothing to compile yet\b/, 'There is nothing to join yet')
  .replace(/ ?— the sides must offer the same number of join points; /, ', and they must have the same number: ').replace(/, or add ["“”], easing["“”] to ease the difference in/, ', or ease the difference in')
  .replace(/ — all sides match\b/, ', and all sides fit').replace(/\bdo not match$/, 'do not fit')
  .replace(/^Re-solve (.*?) to (\d+) (?:sts|stitches) per side/i, 'Work $1 out again with $2 stitches a side')
  .replace(/\bre-solve (.*?) to (\d+) (?:sts|stitches)(?: per side)?/gi, 'work $1 out again with $2 stitches a side');
export const borderNotes = (plan: LayoutPlan): string[] => plan.border.notes.filter((n) => !n.startsWith('The planning estimate')).map(plainly);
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
