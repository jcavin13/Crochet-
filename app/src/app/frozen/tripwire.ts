// The frozen-preset tripwire, shared by the per-designer test files (presets.<designer>.test.ts, one
// file each so the shards split the slow generators). For every curated preset of a designer:
//  - its call is listed in data/presets/manifest.json under the same file and key (the page opens it
//    from its snapshot);
//  - the committed snapshot is the text the manifest recorded (sha256 and length);
//  - the snapshot compiles to the stitch graph recorded for it in compiled.json, with the same
//    warnings (pattern text compiles to the same stitches forever);
//  - today's generator still makes a pattern from the preset's input (the page's live preview and
//    "Regenerate with the latest designer"), though it need not be the frozen text.
// Snapshots are never compared with today's generator output: since the seed contract's phase 2
// (generators v7) a generator may change; a frozen preset is text (decision 65).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { presetCatalog, type Designer } from './catalog';
import { sha16, stitchFingerprint, type CompiledRecord } from './compiled';
import compiledJson from './compiled.json';
import { frozenManifest } from './frozen';
import { runGenerator } from './generators';
import { presetKey } from './key';

const DATA = fileURLToPath(new URL('../../../../data/presets/', import.meta.url));
const compiled = compiledJson as CompiledRecord;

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

  it(`${designer}: every snapshot is the text the manifest recorded`, () => {
    const changed = listed.filter((m) => { const t = readFileSync(`${DATA}${m.file}`, 'utf8'); return sha16(t) !== m.sha256 || t.length !== m.chars; }).map((m) => m.file);
    expect(changed, 'a frozen preset was edited; presets are text forever (decision 65): add a new preset instead').toEqual([]);
  });

  it(`${designer}: every snapshot compiles to the stitches recorded when it was frozen`, () => {
    const moved: string[] = [];
    for (const m of listed) {
      const want = compiled.presets[m.file];
      expect(want, `${m.file}: no compiled graph recorded`).toBeDefined();
      if (stitchFingerprint(readFileSync(`${DATA}${m.file}`, 'utf8')) !== want) moved.push(m.file);
    }
    expect(moved, 'the notation or compiler changed what a frozen preset compiles to (decision 65, guarantee 1)').toEqual([]);
  });

  it(`${designer}: today's generator still makes a pattern from every preset's input`, () => {
    const failed: string[] = [];
    for (const e of entries) {
      let text: string;
      try { text = runGenerator(e.call); } catch (err) { failed.push(`${e.id}: ${(err as Error).message}`); continue; }
      const c = compilePattern(text);
      if (!c.pattern || c.diagnostics.some((d) => d.severity === 'error')) failed.push(`${e.id}: does not compile`);
    }
    expect(failed).toEqual([]);
  }, 600_000); // every preset of the designer is generated: over a minute for the 117 doilies on a loaded machine
}
