// The frozen-preset tripwire, shared by the per-designer test files (presets.<designer>.test.ts, one
// file each so the shards split the slow generators). For every curated preset of a designer:
//  - its call is listed in data/presets/manifest.json under the same file and key;
//  - the committed snapshot is byte-identical to what the generator makes today.
// A failure means a generator changed a published preset. Do not re-freeze to make it pass unless
// the change is meant: the snapshot is what saved links and users already rely on (decision 65).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { presetCatalog, type Designer } from './catalog';
import { frozenManifest } from './frozen';
import { runGenerator } from './generators';
import { presetKey } from './key';

const DATA = fileURLToPath(new URL('../../../../data/presets/', import.meta.url));

export function tripwire(designer: Designer): void {
  const entries = presetCatalog(designer);
  const listed = frozenManifest.presets.filter((e) => e.designer === designer);

  it(`${designer}: every curated preset has a snapshot in the manifest, and nothing else does`, () => {
    expect(entries.length).toBeGreaterThan(0);
    expect(listed.map((e) => e.file).sort()).toEqual(entries.map((e) => `${designer}/${e.file}.cro`).sort());
    for (const e of entries) {
      const m = listed.find((x) => x.file === `${designer}/${e.file}.cro`)!;
      expect(m.key, e.id).toBe(presetKey(e.call));
      expect(m.generator).toBe(e.call.generator);
    }
  });

  it(`${designer}: every snapshot equals today's generator output (the tripwire)`, () => {
    const changed: string[] = [];
    for (const e of entries) {
      const snap = readFileSync(`${DATA}${designer}/${e.file}.cro`, 'utf8');
      if (runGenerator(e.call) !== snap) changed.push(e.id);
    }
    expect(changed, `generator output no longer matches the frozen snapshot of: ${changed.join(', ')}. Saved presets still open from the snapshots; run \`npm run presets:freeze\` only if the change is meant (decision 65).`).toEqual([]);
  });
}
