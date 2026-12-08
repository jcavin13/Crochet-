// "Regenerate with the latest designer" for a saved design that kept its generator call
// (PatternRecord.design). The saved pattern is never changed: the new text becomes a new pattern,
// and only if it differs (seed contract, decision 65). The generators load on demand.
import { useLibrary } from '@/store/library';
import type { PatternRecord } from '@/store/types';
import { GENERATOR_NAMES, type GeneratorCall, type GeneratorName } from './key';

export type Regenerated = { kind: 'same' } | { kind: 'new'; id: string; text: string } | { kind: 'failed'; message: string };

const loadRunner = async () => (await import('./generators')).runGenerator;

/** Run today's generator on the saved design's input; a different text is saved as a new pattern. */
export async function regenerateWithLatest(rec: PatternRecord, run: (call: GeneratorCall) => string | Promise<string> = async (c) => (await loadRunner())(c)): Promise<Regenerated> {
  const d = rec.design;
  if (!d || !GENERATOR_NAMES.includes(d.generator as GeneratorName)) return { kind: 'failed', message: 'This pattern was not saved from a designer that can make it again.' };
  let text: string;
  try {
    text = await run({ generator: d.generator as GeneratorName, input: d.input });
  } catch (e) {
    return { kind: 'failed', message: `The latest designer could not make this design: ${(e as Error).message}` };
  }
  if (text === rec.text) return { kind: 'same' };
  const copy = useLibrary.getState().create({
    text, title: `${rec.title} (latest designer)`, origin: 'designer',
    design: { generator: d.generator, input: d.input, madeAt: Date.now() },
  });
  return { kind: 'new', id: copy.id, text };
}
