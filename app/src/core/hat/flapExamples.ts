/**
 * A few hats with earflaps, for tests and for the 3D view: sizes, stitches and edges that differ.
 * `rounds`: rounds of the hat; its last one carries the flaps. Pieces: Hat, Right flap, Left flap, and Right tie,
 * Left tie where there are ties.
 */
import { planHat } from './plan';
import { hatStyle } from './styles';
import type { HatDesign, HatPlan } from './types';

const DESIGNS: Readonly<Record<string, HatDesign>> = {
  'adult beanie': { ...hatStyle('beanie').design, flaps: {} },
  'adult beanie with ties': { ...hatStyle('beanie').design, flaps: { color: 'B', ties: true } },
  'baby cap': { ...hatStyle('baby').design, brim: 'plain', flaps: { color: 'B' } },
  'child, textured, rib': { ...hatStyle('winter').design, size: 'child', flaps: {} },
  'slouchy in dc, rib': { ...hatStyle('slouchy').design, flaps: { depth: 1.2 } },
  'spiral in sc': { ...hatStyle('beanie').design, title: 'Plain hat', stitch: 'sc', stripes: undefined, colors: [{ key: 'A', name: 'Moss', hex: '#6f7f55' }], flaps: { width: 1.2 } },
  'preemie in dc': { ...hatStyle('beanie').design, size: 'preemie', stitch: 'dc', stripes: undefined, flaps: {} },
};

export function flapExamples(): { name: string; rounds: number; plan: HatPlan; text: string }[] {
  return Object.entries(DESIGNS).map(([name, d]) => { const plan = planHat(d); return { name, rounds: plan.rounds.length, plan, text: plan.text }; });
}
