import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkTexts, graphOf, type FrozenTexts } from './texts';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const rec = JSON.parse(readFileSync(new URL('./texts.json', import.meta.url), 'utf8')) as FrozenTexts;

describe('pattern text compiles to the same stitches forever (decision 65)', () => {
  const r = checkTexts(ROOT, rec);

  it('every frozen text still compiles to the stitches recorded for it', () => {
    expect(r.broken, 'a notation or compiler change altered existing patterns: undo it, or get the owner\'s exception and run npm run texts:freeze -- --accept').toEqual([]);
    expect(r.checked).toBeGreaterThan(1000);
  });

  it('every .cro file is recorded (after adding or editing one: npm run texts:freeze)', () => {
    expect({ unrecorded: r.unrecorded, gone: r.gone }).toEqual({ unrecorded: [], gone: [] });
  });

  it('notices other stitches from the same text, and a text that stops compiling', () => {
    const text = rec.texts[0][0];
    const one = (hash: string, t = text): FrozenTexts => ({ about: '', files: {}, texts: [[t, hash]] });
    expect(checkTexts(ROOT, one(graphOf(text))).broken).toEqual([]);
    expect(checkTexts(ROOT, one('0000000000000000')).broken).toHaveLength(1);
    expect(checkTexts(ROOT, one(graphOf(text), 'Rnd 1: 6 zz in ring.')).broken).toHaveLength(1);
  });
});
