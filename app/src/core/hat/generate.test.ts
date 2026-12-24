import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { colorGap, flapsBarred, hatFaults, HAT_GENERATOR_VERSION, HAT_PALETTES, headSize, planHat, randomHat, type HatDesign, type HatKeep } from './index';

/** FNV-1a (32 bit), as in the pixel generator's tests. */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
const textOf = (seed: number, keep?: HatKeep, version?: 1 | 2) => planHat(randomHat(seed, keep, version)).text;
const SEEDS = Array.from({ length: 60 }, (_, k) => k + 1);

describe('"Surprise me"', () => {
  it('version 1: same seed, same text, for ever: 24 golden hashes', () => {
    const kept: HatKeep[] = [{ size: 'adult-m', yarnId: 'worsted-4_5.0mm' }, { size: 'baby', yarnId: 'dk-3_4.0mm' }, { headCm: 57.5, stitch: 'hdc', gauge: { stitches: 15, rows: 12 } }];
    const actual = { free: SEEDS.slice(0, 12).map((s) => fnv1a(textOf(s, {}, 1))), kept: kept.map((k) => [1, 2, 3, 4].map((s) => fnv1a(textOf(s, k, 1)))) };
    expect(actual).toMatchInlineSnapshot(`
      {
        "free": [
          "fee7b096",
          "90c34b2f",
          "26c5518b",
          "a5ab9773",
          "580e2e5c",
          "b2f7d8f9",
          "00d55196",
          "3e64cf71",
          "4e35af14",
          "da01d8b5",
          "67be35a0",
          "da8e6097",
        ],
        "kept": [
          [
            "4fe861c2",
            "7c078803",
            "7c81268c",
            "312e8a41",
          ],
          [
            "ad38120c",
            "6c78dcef",
            "a835193a",
            "5fc22de2",
          ],
          [
            "d486a515",
            "dbfa03f9",
            "03a2d188",
            "74d2133a",
          ],
        ],
      }
    `);
  });
  it('version 2: same seed, same text, for ever: golden hashes of the first 12, and of hats with earflaps', () => {
    expect(HAT_GENERATOR_VERSION).toBe(2);
    const flapped = SEEDS.filter((s) => randomHat(s).flaps);
    expect({ free: SEEDS.slice(0, 12).map((s) => fnv1a(textOf(s))), flapped: flapped.map((s) => `${s} ${fnv1a(textOf(s))}`) }).toMatchInlineSnapshot(`
      {
        "flapped": [
          "6 8e94f2f7",
          "17 2a1b261b",
          "21 0a259554",
          "26 66bc6295",
        ],
        "free": [
          "fee7b096",
          "90c34b2f",
          "26c5518b",
          "a5ab9773",
          "580e2e5c",
          "8e94f2f7",
          "00d55196",
          "3e64cf71",
          "4e35af14",
          "da01d8b5",
          "67be35a0",
          "da8e6097",
        ],
      }
    `);
  });
  it('version 2 is version 1 with earflaps on some hats that can have them, never with ties', () => {
    let n = 0;
    for (const seed of Array.from({ length: 200 }, (_, k) => k + 1)) {
      const a = randomHat(seed, {}, 1), b = randomHat(seed), { flaps, title, ...rest } = b, { title: was, ...old } = a;
      expect(rest).toEqual(old); expect(flaps?.ties).toBeUndefined();
      if (flaps) { n++; expect(flapsBarred(b.brim)).toBeNull(); expect(title).toBe(`${was.split(' ')[0]} earflap hat`); } else expect(title).toBe(was);
    }
    expect(n).toBeGreaterThan(12); expect(n).toBeLessThan(40);
    for (const seed of SEEDS.slice(0, 30)) expect(planHat(randomHat(seed, { size: 'baby' })).text).not.toMatch(/^piece .* tie/m);
  });
  it('60 seeds: every one compiles, fits its size and has none of the faults', () => {
    for (const seed of SEEDS) {
      const d = randomHat(seed), p = planHat(d), c = compilePattern(p.text);
      expect(c.diagnostics.filter((x) => x.severity !== 'info'), `${seed}`).toEqual([]);
      expect(hatFaults(p), `${seed}`).toEqual([]);
      expect(d.title).toMatch(/^[A-Z][a-z]+( [a-z]+)+$/);
      // an adult size unless another is asked for, and only colours that are used
      expect(headSize(d.size).headCm).toBeGreaterThanOrEqual(54);
      expect(new Set(p.rounds.map((r) => r.color))).toEqual(new Set(d.colors.map((x) => x.key)));
    }
  });
  it('60 seeds: varied, and no two alike', () => {
    const ds = SEEDS.map((s) => randomHat(s)), share = (f: (d: (typeof ds)[number]) => boolean) => ds.filter(f).length / ds.length;
    expect(new Set(SEEDS.map((s) => textOf(s).replace(/^title:.*$/m, ''))).size).toBe(60);
    for (const brim of ['folded', 'rib', 'bucket', 'sun'] as const) expect(share((d) => d.brim === brim), brim).toBeGreaterThan(0.08);
    for (const brim of ['plain', 'rolled', 'folded', 'rib', 'bucket', 'sun'] as const) expect(share((d) => d.brim === brim), brim).toBeLessThan(0.36);
    for (const st of ['sc', 'hdc', 'dc'] as const) expect(share((d) => d.stitch === st), st).toBeGreaterThan(0.12);
    expect(share((d) => !!d.textures?.length)).toBeGreaterThan(0.2);
    expect(new Set(ds.map((d) => d.colors[0].hex)).size).toBeGreaterThan(18);
  });
  it('turns down texture lost in dark yarn, and a single round hidden by the posts after it', () => {
    const base: HatDesign = { title: 'T', size: 'adult-m', fit: 'regular', yarnId: 'worsted-4_5.0mm', stitch: 'hdc', crown: 'round', brim: 'rib', colors: [{ key: 'A', name: 'Navy', hex: '#2f4460' }, { key: 'B', name: 'Oat', hex: '#e8dcc3' }] };
    const faults = (d: Partial<HatDesign>) => hatFaults(planHat({ ...base, ...d })).join();
    const basket = { kind: 'basket' as const, at: 0.6, rows: 2 };
    expect(faults({ textures: [basket], brimColor: 'B' })).toContain('too dark');
    expect(faults({ textures: [{ ...basket, color: 'B' }] })).not.toContain('too dark');
    expect(faults({ stripes: [{ color: 'B', at: 1, rounds: 1 }] })).toContain('hidden by posts');
    expect(faults({ stripes: [{ color: 'B', at: 1, rounds: 2 }] })).not.toContain('hidden by posts');
  });
  it('keeps what the person has settled', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const d = randomHat(seed, { size: 'child', yarnId: 'dk-3_4.0mm', stitch: 'hdc', gauge: { stitches: 19, rows: 14 }, hookMm: 4.5 });
      expect(d).toMatchObject({ size: 'child', yarnId: 'dk-3_4.0mm', stitch: 'hdc', gauge: { stitches: 19, rows: 14 }, hookMm: 4.5 });
      expect(planHat(d).text).toMatch(/hook: 4\.5mm/);
      expect(randomHat(seed, { headCm: 40 }).headCm).toBe(40);
    }
  });
  it('a head or gauge that few hats fit still gets one', () => {
    for (const keep of [{ headCm: 24, stitch: 'dc', gauge: { stitches: 9, rows: 5 } }, { headCm: 70 }, { size: 'preemie' }] as HatKeep[]) for (const seed of [1, 2, 3]) {
      const p = planHat(randomHat(seed, keep));
      expect(compilePattern(p.text).diagnostics.filter((x) => x.severity !== 'info')).toEqual([]);
    }
  });
  it('palettes: names and colours are whole, the first two far apart', () => {
    for (const p of HAT_PALETTES) {
      expect(p.colors).toHaveLength(3);
      for (const [name, hex] of p.colors) { expect(name).toMatch(/^[A-Z][a-z ]+$/); expect(hex).toMatch(/^#[0-9a-f]{6}$/); }
      expect(colorGap(p.colors[0][1], p.colors[1][1]), p.words[0]).toBeGreaterThan(130);
    }
  });
});
