// Pattern texts whose stitches may never change (seed contract, decision 65, guarantee 1), beyond
// the curated presets: every .cro file under data/ and spec/, and a set of short texts that between
// them use the rules of the notation. texts.json records what each compiles to; texts.test.ts fails
// when one compiles to other stitches or no longer compiles.
//
// Warnings are not part of the contract (one may be added to a text that compiled silently), so a
// record holds the stitch graph only.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { sha16, stitchFingerprint } from './compiled';

export interface FrozenTexts {
  about: string;
  /** repo path → [sha16 of the text, stitch graph hash] */
  files: Record<string, [string, string]>;
  /** [text, stitch graph hash] */
  texts: [string, string][];
}

export const TEXT_DIRS = ['data', 'spec'];

/** The stitch graph a text compiles to, or `none` when it has errors. */
export function graphOf(text: string): string {
  const [graph, ...codes] = stitchFingerprint(text).split(' ');
  return codes.some((c) => /^[EG]_/.test(c)) ? 'none' : graph;
}

export function croFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const f of readdirSync(join(root, rel)).sort()) {
      const p = `${rel}/${f}`;
      if (statSync(join(root, p)).isDirectory()) walk(p);
      else if (f.endsWith('.cro')) out.push(p);
    }
  };
  TEXT_DIRS.forEach(walk);
  return out;
}

export interface Findings { broken: string[]; unrecorded: string[]; gone: string[]; checked: number }

/** Compares the record with what the texts compile to now. */
export function checkTexts(root: string, rec: FrozenTexts): Findings {
  const r: Findings = { broken: [], unrecorded: [], gone: [], checked: 0 };
  const files = croFiles(root);
  for (const f of files) {
    const text = readFileSync(join(root, f), 'utf8');
    const was = rec.files[f];
    if (!was || was[0] !== sha16(text)) { r.unrecorded.push(f); continue; }
    r.checked++;
    const now = graphOf(text);
    if (was[1] !== 'none' && now !== was[1]) r.broken.push(`${f}: ${was[1]} → ${now}`);
  }
  const have = new Set(files);
  for (const f of Object.keys(rec.files)) if (!have.has(f)) r.gone.push(f);
  for (const [text, was] of rec.texts) {
    r.checked++;
    const now = graphOf(text);
    if (now !== was) r.broken.push(`${JSON.stringify(text)}: ${was} → ${now}`);
  }
  return r;
}
