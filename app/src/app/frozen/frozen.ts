// Frozen presets at run time (seed contract, decision 65, guarantee 2): a designer page asks for the
// text of its generator call; when the call is a curated preset's (data/presets/manifest.json lists
// the key of each), the page shows, saves, copies and shares the committed text, not today's
// generator output. Each designer passes its own texts (texts.ts), so a page bundles only its own.
import { useMemo, useState } from 'react';
import manifestJson from '../../../../data/presets/manifest.json';
import { presetKey, type GeneratorCall } from './key';
import type { FrozenEntry, FrozenManifest } from './manifest';

export const frozenManifest = manifestJson as FrozenManifest;
const byKey = new Map(frozenManifest.presets.map((e) => [e.key, e]));

/** The frozen preset whose generator input this call is, if any. */
export function frozenEntry(call: GeneratorCall | undefined): FrozenEntry | undefined {
  return call ? byKey.get(presetKey(call)) : undefined;
}

/** Snapshot texts by manifest path ("doily/classic.cro"), from an import.meta.glob of data/presets. */
export type FrozenTexts = Record<string, string>;
export const textsByPath = (glob: Record<string, string>): FrozenTexts =>
  Object.fromEntries(Object.entries(glob).map(([p, t]) => [p.split('/').slice(-2).join('/'), t]));

export interface Chosen {
  /** the text the page shows, saves, copies and shares */
  text: string;
  /** set when the text is a frozen preset's */
  entry?: FrozenEntry;
  /** the frozen text differs from what the generator makes today (never, until a generator changes) */
  differs: boolean;
  /** what the generator makes today */
  live: string;
}

/**
 * The text for a generator call: a frozen preset's committed text when the call is one (unless
 * `latest` asks for the generator's own), else the live text.
 */
export function chooseText(call: GeneratorCall | undefined, live: string, texts: FrozenTexts, latest = false, key = call ? presetKey(call) : ''): Chosen {
  const entry = key ? byKey.get(key) : undefined;
  const frozen = entry ? texts[entry.file] : undefined;
  if (!entry || frozen === undefined) return { text: live, differs: false, live };
  const differs = frozen !== live;
  return { text: latest && differs ? live : frozen, entry, differs, live };
}

/**
 * chooseText for a page, with the choice "Use the latest designer's version" kept for the current
 * preset only (a new design or another preset goes back to the frozen text).
 */
export function useFrozenText(call: GeneratorCall | undefined, live: string, texts: FrozenTexts): Chosen & { latest: boolean; useLatest: (on: boolean) => void } {
  const key = useMemo(() => (call ? presetKey(call) : ''), [call]);
  const [latestFor, setLatestFor] = useState<string | null>(null);
  const latest = latestFor === key && key !== '';
  const chosen = useMemo(() => chooseText(call, live, texts, latest, key), [call, live, texts, latest, key]);
  return { ...chosen, latest, useLatest: (on: boolean) => setLatestFor(on ? key : null) };
}

/** What useFrozenText returns (passed down to a page's notice and save actions). */
export type FrozenChoice = ReturnType<typeof useFrozenText>;
