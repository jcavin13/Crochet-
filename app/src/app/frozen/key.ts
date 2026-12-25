// The fingerprint of a generator input (seed contract, decision 65): a designer's exact input — the
// spec it hands the generator and the stitch sizes — reduced to a short key. A frozen preset is
// found by this key, so a preset opens from its committed text only when the page asks the
// generator for exactly what the preset was frozen from (data/presets/manifest.json).
// Pure and dependency-free: used by the app, the freeze script and the tests.

/** JSON with object keys sorted and `undefined` members dropped (what IndexedDB and JSON keep). */
export function stableStringify(x: unknown): string {
  if (x === null || typeof x !== 'object') {
    if (typeof x === 'number' && !Number.isFinite(x)) return 'null';
    return JSON.stringify(x) ?? 'null';
  }
  if (Array.isArray(x)) return `[${x.map((v) => (v === undefined || typeof v === 'function' ? 'null' : stableStringify(v))).join(',')}]`;
  const o = x as Record<string, unknown>;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined && typeof o[k] !== 'function').sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
}

/** cyrb53-style 64-bit string hash (two 32-bit lanes), as 16 hex digits. Not cryptographic. */
export function hash64(s: string): string {
  let h1 = 0xdeadbeef ^ s.length, h2 = 0x41c6ce57 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/** The generators whose output can be frozen or regenerated (see generators.ts). */
export const GENERATOR_NAMES = ['doily', 'oval', 'mandala', 'snowflake', 'edging', 'motif', 'amigurumi', 'blanket', 'ball', 'animal', 'lace-form', 'lace-shawl', 'name-snowflake', 'village', 'maths'] as const;
export type GeneratorName = (typeof GENERATOR_NAMES)[number];

/** A generator and its exact input: what a saved design keeps so it can be regenerated later. */
export interface GeneratorCall { generator: GeneratorName; input: unknown }

/** `doily:0123456789abcdef` — the generator and the hash of its input. */
export const presetKey = (call: GeneratorCall): string => `${call.generator}:${hash64(stableStringify(call.input))}`;
