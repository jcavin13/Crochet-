// What the designers say about the seed contract (decision 65): a seed is a variation of this
// version of the app only, a saved pattern is kept as text, and a preset opens from its frozen text.
import { Button } from '@/ui';
export { copyShareLink } from '@/app/patternActions';
import type { GeneratorCall } from '@/app/frozen/key';
import type { FrozenEntry } from '@/app/frozen/manifest';
import type { SavedDesign, SavedSettings } from '@/store/types';
import './contract.css';

/** The words beside every seed control. */
export const seedWords = (seed: number | string, what = 'Variation') => `${what} ${seed} — this version of the app. Save the pattern to keep it.`;

/** One line under a seed control: what the number does and does not promise. */
export function SeedNote({ seed, what, className }: { seed: number | string; what?: string; className?: string }) {
  return <p className={`small muted dz-seednote${className ? ` ${className}` : ''}`} data-seed-note>{seedWords(seed, what)}</p>;
}

/**
 * Beside a preset whose frozen text is no longer what the designer makes (never shown until a
 * generator changes): the preset stays as published; the latest designer's version is a choice.
 */
export function FrozenNote({ chosen }: { chosen: { entry?: FrozenEntry; differs: boolean; latest: boolean; useLatest: (on: boolean) => void } }) {
  if (!chosen.entry || !chosen.differs) return null;
  return (
    <div className="dz-frozen small" role="status">
      {chosen.latest
        ? <p>Showing the latest designer's version of “{chosen.entry.label}”. The preset as published is kept.</p>
        : <p>“{chosen.entry.label}” is shown exactly as published. The latest designer now makes it a little differently.</p>}
      <Button size="sm" onClick={() => chosen.useLatest(!chosen.latest)}>{chosen.latest ? 'Back to the published preset' : 'Regenerate with the latest designer'}</Button>
    </div>
  );
}

/** What a saved design keeps beside its text (store/types.ts SavedDesign). */
export function savedDesign(call: GeneratorCall | undefined, entry?: FrozenEntry, settings?: SavedSettings): SavedDesign | undefined {
  if (!call) return undefined;
  return {
    generator: call.generator, input: call.input, madeAt: Date.now(),
    ...(entry ? { preset: { designer: entry.designer, id: entry.id } } : {}),
    ...(settings && !entry ? { settings: structuredClone(settings) } : {}),
  };
}
