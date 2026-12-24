import { describe, expect, it } from 'vitest';
import { drawShawl, FORMS, planShawl, randomOf, randomShawl, randomTried, SHAWL_GENERATOR_VERSION, shawlFaults, widthOf, type ShawlKeep } from './index';

/** FNV-1a (32 bit), as in the other generators' tests. */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

describe('a shawl from a seed', () => {
  const seeds = Array.from({ length: 10 }, (_, k) => k + 1), plans = new Map(seeds.map((s) => [s, randomShawl(s)]));
  it('the same seed gives the same shawl, another seed another', () => {
    expect(randomShawl(3).text).toBe(plans.get(3)!.text);
    expect(planShawl(plans.get(3)!.design).text).toBe(plans.get(3)!.text);
    expect(new Set([...plans.values()].map((p) => p.text)).size).toBe(seeds.length);
  });
  // A change here means that other shawls are drawn: undo it, or give the generator its next number.
  it('version 1: same seed, same text: golden hashes', () => {
    expect(SHAWL_GENERATOR_VERSION).toBe(1);
    expect(seeds.map((s) => `${s} ${fnv1a(plans.get(s)!.text)}`)).toMatchInlineSnapshot(`
      [
        "1 6c9bde12",
        "2 50089835",
        "3 2d33da6d",
        "4 de14e2b2",
        "5 c480348c",
        "6 891f851a",
        "7 54050b26",
        "8 33c00af9",
        "9 ebb137dd",
        "10 d22e46f2",
      ]
    `);
  });
  it('are sound: rows that fit, the size asked for, a pin for every point', () => {
    for (const p of plans.values()) { expect(shawlFaults(p, widthOf(p.design))).toEqual([]); expect(p.stitches).toBeLessThan(40_000); expect(FORMS[p.design.idea][p.design.shape]).toBeGreaterThan(p.design.form); }
  });
  it('what is settled stays, and does not change what else is drawn', () => {
    const keeps: ShawlKeep[] = [{ shape: 'crescent' }, { idea: 'pineapples' }, { border: 'leaf points', yarn: 'lace' }, { size: 'small', colors: [{ name: 'A', hex: '#111111' }, { name: 'B', hex: '#eeeeee' }] }, { cm: 90 }];
    for (const keep of keeps) for (const s of [11, 12, 13]) expect(drawShawl(randomOf(s), s, keep)).toMatchObject(keep);
    const free = drawShawl(randomOf(5), 5), kept = drawShawl(randomOf(5), 5, { border: 'shells' });
    expect({ ...kept, border: free.border }).toEqual(free);
  });
  it('two colours that are settled are seen: only ideas with stripes', () => {
    for (let s = 1; s < 30; s++) expect(['clusters', 'bands']).toContain(drawShawl(randomOf(s), s, { colors: [{ name: 'A', hex: '#111111' }, { name: 'B', hex: '#eeeeee' }] }).idea);
  });
  it('tried on the board until one lies flat', () => {
    const p = randomTried(2, { size: 'small', yarn: 'worsted', cm: 80 });
    expect(['blocks flat', 'firm pinning']).toContain(p.verdict!.verdict);
  }, 120_000);
});
