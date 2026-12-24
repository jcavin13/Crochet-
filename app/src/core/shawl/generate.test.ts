import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawShawl, FORMS, planShawl, randomOf, randomShawl, randomTried, SHAWL_COLORS, SHAWL_GENERATOR_VERSION, STYLES, shawlFaults, widthOf, type ShawlKeep } from './index';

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
        "1 d0c42df8",
        "2 51a20048",
        "3 0fb0d282",
        "4 21ce27b9",
        "5 4261a492",
        "6 cd0e5ac3",
        "7 476ce53d",
        "8 c75cf10c",
        "9 62eadcf5",
        "10 71716e2c",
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
  it('no yarn vanishes on the page, light or dark', () => {
    // relative luminance and contrast as WCAG has them; the lightest and the darkest place behind the 3D view in the two themes (ui/theme.css)
    const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const contrast = (a: string, b: string) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const css = readFileSync(new URL('../../ui/theme.css', import.meta.url), 'utf8'), surface = [...css.matchAll(/--surface: (#[0-9a-f]{6})/g)].map((m) => m[1]);
    expect(new Set(surface).size).toBe(2);
    for (const c of SHAWL_COLORS) for (const bg of surface) expect(contrast(c.hex, bg), `${c.name} ${c.hex} on ${bg}`).toBeGreaterThan(1.6);
    // a premade design in one colour as well; of two or three at least the first
    for (const d of STYLES) if (d.colors.length === 1) expect(contrast(d.colors[0].hex, surface[0]), d.title).toBeGreaterThan(1.8);
  });
  it('tried on the board until one lies flat', () => {
    const p = randomTried(2, { size: 'small', yarn: 'worsted', cm: 80 });
    expect(['blocks flat', 'firm pinning']).toContain(p.verdict!.verdict);
  }, 120_000);
});
