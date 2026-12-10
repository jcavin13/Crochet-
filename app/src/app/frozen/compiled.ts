// What a frozen preset's text compiles to (seed contract, decision 65, guarantee 1: pattern text and
// notation compile to the same stitches forever). The freeze check and the tripwire tests compare
// each committed snapshot with the stitch graph recorded for it in compiled.json; they never re-run a
// generator to judge a snapshot, so a generator may change (a new designer version) while every
// preset keeps opening, and compiling, exactly as it was frozen.
import { createHash } from 'node:crypto';
import { compilePattern } from '@/core/notation';
import { hash64 } from './key';

/** First 16 hex digits of the SHA-256 of a text (the manifest's `sha256`). */
export const sha16 = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 16);

/**
 * The stitch graph a text compiles to, without source positions, as a 64-bit hash, followed by the
 * codes of its error and warning diagnostics (sorted): `3f…a1` or `3f…a1 W_COUNT_PLACE`.
 * `none …` when the text does not compile.
 */
export function stitchFingerprint(text: string): string {
  const c = compilePattern(text);
  const codes = c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.code).sort();
  const graph = c.pattern ? hash64(JSON.stringify(c.pattern.graph, (k, v) => (k === 'src' ? undefined : v))) : 'none';
  return [graph, ...codes].join(' ');
}

export interface CompiledRecord {
  about: string;
  /** manifest path ("doily/classic.cro") → stitchFingerprint of the committed snapshot */
  presets: Record<string, string>;
}
