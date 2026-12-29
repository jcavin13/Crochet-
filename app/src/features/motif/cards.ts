// What the pictures of the premade squares and layouts show (pictures.ts, scripts/motif-cards.ts).
import { applyTemplate, DEFAULT_SPEC, type LayoutSpec, type ProjectTemplate, type Region } from '@/core/motif/layout';
import type { MotifDesign } from '@/core/motif/types';

/** A long narrow layout is a thread on a small card: there it is shown shorter than it is made. */
const SHORTER: Record<string, Region> = {
  scarf: { kind: 'rect', cols: 5, rows: 1 }, 'scarf-2': { kind: 'rect', cols: 5, rows: 2 }, runner: { kind: 'rect', cols: 4, rows: 2 }, bunting: { kind: 'rect', cols: 4, rows: 1 },
};
export const cardSpec = (t: ProjectTemplate): LayoutSpec => ({ ...applyTemplate(t, DEFAULT_SPEC, []), ...(SHORTER[t.id] ? { region: SHORTER[t.id] } : {}) });

/** A short mark of what a picture shows (pictures/shown.json): another one when the design has changed. */
export function markOf(x: unknown): string {
  let h = 2166136261;
  for (const c of JSON.stringify(x)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}
const hexOf = (d: Pick<MotifDesign, 'colors'>, key: string) => d.colors.find((c) => c.key === key)?.hex;
export const squareMark = (d: MotifDesign): string => markOf(d.bands.map((b) => [b.outline, b.texture, b.kind, b.rOuter.toFixed(1), hexOf(d, b.colorKey)]));
export const layoutMark = (t: ProjectTemplate, designs: readonly MotifDesign[]): string => markOf([cardSpec(t), [t.motif, t.filler].map((id) => { const d = designs.find((x) => x.id === id); return d && squareMark(d); })]);
