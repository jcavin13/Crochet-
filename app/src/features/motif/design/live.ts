// Colours at once: a colour that is chosen is put on the rounds that are there, exactly as the pattern will have it, while the pattern
// itself is still being written again.
import { DEFAULT_PALETTE, planColors, type DesignResult, type MotifColor, type MotifSpec } from '@/core/motif';

/** Everything that decides the stitches, without the colours. */
const stitchKey = (s: MotifSpec) => JSON.stringify([s.shape, s.repeats, s.gen, s.lacy, s.layers.map((l) => [l.kind, l.params ?? null])]);

/** The design with the colours of `spec` on it; as it is where other stitches are asked for. */
export function colouredNow<D extends DesignResult>(spec: MotifSpec, d: D): { bands: D['bands']; palette: MotifColor[] } {
  if (stitchKey(spec) !== stitchKey(d.spec as MotifSpec)) return { bands: d.bands, palette: (d.spec as MotifSpec).palette?.length ? (d.spec as MotifSpec).palette! : d.colors };
  const palette = spec.palette?.length ? spec.palette : DEFAULT_PALETTE, rounds = d.extras.plan.rounds, planned = planColors(spec.colorPlan, rounds.map((r) => r.stage), palette);
  return { palette, bands: d.bands.map((b, i) => {
    const r = rounds[i], own = r && r.source >= 0 && !r.auto ? spec.layers[r.source]?.color : undefined;
    return { ...b, colorKey: own && palette.some((c) => c.key === own) ? own : planned[i] };
  }) };
}
