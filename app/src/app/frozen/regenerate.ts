// "Regenerate with the latest designer" for a saved design that kept its generator call
// (PatternRecord.design). The saved pattern is never changed: the new text becomes a new pattern,
// and only if it differs (seed contract, decision 65). What the latest designer is asked for is in
// latest.ts (issues G9); the generators load on demand.
import { designInTerms } from '@/core/notation';
import { useLibrary } from '@/store/library';
import { textTermsOf } from '../TermsNote';
import type { PatternRecord, SavedDesign } from '@/store/types';
import { GENERATOR_NAMES, type GeneratorCall, type GeneratorName } from './key';

export type Regenerated = { kind: 'same' } | { kind: 'new'; id: string; text: string } | { kind: 'failed'; message: string };

const loadRunner = async () => (await import('./generators')).runGenerator;
const loadLatest = async () => (await import('./latest')).latestCall;

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/**
 * What the action does for this saved design, in the words the menu shows, or null when the latest
 * designer cannot express it (no design kept, an unknown designer, a doily or mandala input without
 * its layers).
 * - `settings`: its "surprise me" settings are drawn again by today's sampler;
 * - `layers`: a doily or mandala saved with its layers only: the same layers, solved by the latest engine;
 * - `input`: the same design input on today's generator.
 */
export function regenerateAction(d: SavedDesign | undefined): { how: 'settings' | 'layers' | 'input'; label: string } | null {
  if (!d || !GENERATOR_NAMES.includes(d.generator as GeneratorName)) return null;
  if (d.settings && d.settings.designer === d.generator && isObj(d.settings.state)) return { how: 'settings', label: 'Regenerate with the latest designer' };
  if (d.generator === 'doily' || d.generator === 'mandala') {
    return isObj(d.input) && isObj(d.input.spec) ? { how: 'layers', label: 'Re-solve its layers with the latest designer' } : null;
  }
  return { how: 'input', label: 'Regenerate with the latest designer' };
}

/** Run the latest designer on the saved design (latest.ts); a different text is saved as a new pattern. */
export async function regenerateWithLatest(
  rec: PatternRecord,
  run: (call: GeneratorCall) => string | Promise<string> = async (c) => (await loadRunner())(c),
  latest: (d: SavedDesign) => GeneratorCall | Promise<GeneratorCall> = async (d) => (await loadLatest())(d),
): Promise<Regenerated> {
  const d = rec.design;
  if (!d || !regenerateAction(d)) return { kind: 'failed', message: 'This pattern was not saved from a designer that can make it again.' };
  let text: string;
  let call: GeneratorCall;
  try {
    call = await latest(d);
    // (the designers write US terms; the new text is in those of the saved one)
    text = designInTerms(await run(call), textTermsOf(rec.text));
  } catch (e) {
    return { kind: 'failed', message: `The latest designer could not make this design: ${(e as Error).message}` };
  }
  if (text === rec.text) return { kind: 'same' };
  const copy = useLibrary.getState().create({
    text, title: `${rec.title} (latest designer)`, origin: 'designer',
    design: { generator: call.generator, input: call.input, madeAt: Date.now(), ...(d.settings ? { settings: d.settings } : {}) },
  });
  return { kind: 'new', id: copy.id, text };
}
