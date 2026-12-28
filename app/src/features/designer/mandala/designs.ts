// The premade mandalas, in the order they are shown.
import { MANDALA_PRESETS, type MandalaPreset } from '@/core/generate/mandala';
import { MANDALA_RECIPES } from '@/core/generate/mandala/recipes';
import { OFFERED_MANDALA_RECIPES } from '@/core/generate/mandala/recipes4';
import type { RingRound } from './RingPreview';

export type DesignGroup = 'dense' | 'ornament' | 'checked';
export interface MandalaDesign { preset: MandalaPreset; group: DesignGroup; /** as it stands under the picture */ label: string; /** repeats, rounds, size, yarn */ facts: string; recipe?: string }
const of = (group: DesignGroup) => (p: MandalaPreset & { recipe?: { n: number; fit: string } }): MandalaDesign => ({
  preset: p, group, label: p.label.replace(/ \(symmetry checked\)$/, ' II').replace(/ (with flame edge|stations)/, ''),
  facts: `${group === 'checked' ? 'Symmetry checked. ' : ''}${p.spec.symmetry} repeats${p.spec.mirror === false ? ', turned one way' : ''}, ${p.spec.rounds.length} ${p.recipe ? 'layers' : 'rounds'}, about ${p.sizeCm} cm, ${/dk/.test(p.paramsId) ? 'DK' : 'worsted'}`,
  ...(p.recipe ? { recipe: `recipe ${p.recipe.n}${p.recipe.fit === 'adapted' ? ', adapted' : ''}` } : {}),
});
export const MANDALA_DESIGNS: readonly MandalaDesign[] = [...MANDALA_PRESETS.map(of('dense')), ...MANDALA_RECIPES.map(of('ornament')), ...OFFERED_MANDALA_RECIPES.map(of('checked'))];
export const designById = (id: string | undefined): MandalaDesign | undefined => MANDALA_DESIGNS.find((d) => d.preset.id === id);

/** A short mark of what a picture shows (pictures/shown.json): another one when the design has changed. */
export function markOf(rings: readonly RingRound[]): string {
  let h = 2166136261;
  for (const c of JSON.stringify(rings.map((r) => [r.reps, r.entries, r.r.toFixed(2), r.hex]))) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

/** The name a premade design brings along belongs to its rounds: a draw does not take it over; with the rounds it comes back. */
export const nameForDraw = (title: string): string => (MANDALA_DESIGNS.some((d) => d.preset.spec.title === title) ? '' : title);
export const nameForOwn = (title: string, presetId: string | undefined): string => title || (designById(presetId)?.preset.spec.title ?? '');
