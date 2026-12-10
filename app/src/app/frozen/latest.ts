// What "Regenerate with the latest designer" asks today's generators for (issues G9). Heavy (it
// imports the designer pages' state and their samplers): loaded on demand, with generators.ts.
//
// - A "surprise me" design saved with its page settings: the settings drawn again by today's sampler
//   (a seed is a design of one version of the app only, decision 65, so this is usually a new design).
// - A doily or mandala saved with its layers only: the same layers solved by the latest engine.
// - An edging: the same design written by the latest edging generator.
// - Anything else: the same input on today's generator (those designers have no older engines).
import { LATEST_ENGINE } from '@/core/generate/types';
import { GEN_LATEST } from '@/core/edging/generate';
import { latestDoilyCall } from '@/features/designer/state';
import { latestMandalaCall } from '@/features/designer/mandala/state';
import type { SavedDesign } from '@/store/types';
import type { GeneratorCall, GeneratorName } from './key';

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** The generator call the latest designer makes for a saved design (never the saved call when it can do better). */
export function latestCall(d: SavedDesign): GeneratorCall {
  const generator = d.generator as GeneratorName;
  if (d.settings?.designer === 'doily' && generator === 'doily') return latestDoilyCall(d.settings.state);
  if (d.settings?.designer === 'mandala' && generator === 'mandala') return latestMandalaCall(d.settings.state);
  const input = d.input;
  if ((generator === 'doily' || generator === 'mandala') && isObj(input) && isObj(input.spec)) {
    return { generator, input: { ...input, spec: { ...input.spec, engine: LATEST_ENGINE } } };
  }
  if (generator === 'edging' && isObj(input) && isObj(input.spec)) {
    return { generator, input: { ...input, spec: { ...input.spec, gen: GEN_LATEST } } };
  }
  return { generator, input };
}
