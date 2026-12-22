// A seed gives one design, whatever was made before it (seed contract, decision 65). Every designer
// keeps caches between designs; one whose key misses something it depends on makes a seed's design
// depend on the session's history (2026-12-22: a snowflake's body was kept without the arm length it
// had been pulled out by). Each designer here makes its seeds first to last in one fresh copy of the
// code, and last to first in another: the first design of each run is made cold.
import { describe, expect, it, vi } from 'vitest';

type Make = (seed: number) => string;
const THREAD = 'thread-10_1.5mm', WORSTED = 'worsted-4_5.0mm';

const DESIGNERS: Record<string, { seeds: number[]; load: () => Promise<Make> }> = {
  'doily at a size': {
    seeds: [2, 9, 4, 14],
    load: async () => {
      const { generateDoily, randomSpec } = await import('.');
      const P = (await import('../params')).paramSetById(THREAD)!;
      return (s) => generateDoily(randomSpec(s, { params: P, sizeCm: 9 + (s % 3) }), P).text;
    },
  },
  'doily by rounds, texture and heights': {
    seeds: [1, 2, 3, 6, 11],
    load: async () => {
      const { generateDoily, randomSpec } = await import('.');
      const P = (await import('../params')).paramSetById(THREAD)!;
      return (s) => generateDoily(randomSpec(s, { params: P, rounds: [5, 9], lacy: (s % 3) / 2, ...(s % 2 ? { heights: ['sc', 'dc'] } : {}) }), P).text;
    },
  },
  mandala: {
    seeds: [1, 2, 3],
    load: async () => {
      const { generateMandala, randomMandala } = await import('./mandala');
      const P = (await import('../params')).paramSetById(WORSTED)!;
      return (s) => generateMandala(randomMandala(s, { params: P, sizeCm: 20 }), P).text;
    },
  },
  snowflake: {
    seeds: [66, 45, 5, 12, 141, 52],
    load: async () => {
      const { generateSnowflake, randomSnowflake } = await import('./snowflake');
      const P = (await import('../params')).paramSetById(THREAD)!;
      return (s) => { const r = generateSnowflake(randomSnowflake(s, { params: P, version: 2, sizeCm: [7, 9] }), P); return r.text + JSON.stringify(r.shape); };
    },
  },
  // the same body under short, long and doubled arms, and other valleys: what the missing key mixed up
  'snowflake arms on one body': {
    seeds: [3, 14, 24, 7],
    load: async () => {
      const { SNOWFLAKE_PRESETS, generateSnowflake } = await import('./snowflake');
      const P = (await import('../params')).paramSetById(THREAD)!;
      const base = SNOWFLAKE_PRESETS.find((p) => p.id === 'double-pointed')!.spec;
      return (s) => {
        const r = generateSnowflake({ ...base, arm: { ...base.arm, length: s }, minor: { ...base.minor, length: 2 + (s % 5) }, valley: { depth: s > 10 ? 'shallow' : 'deep', anchor: false } }, P);
        return r.text + JSON.stringify(r.shape);
      };
    },
  },
  motif: {
    seeds: [1, 2, 3, 4, 5, 6, 7],
    load: async () => {
      const { randomMotif } = await import('../motif/random');
      const { designMotif } = await import('../motif/design');
      const P = (await import('../params')).paramSetById(WORSTED)!;
      return (s) => designMotif(randomMotif(s, { version: 6, params: P }), P).text;
    },
  },
  edging: {
    seeds: Array.from({ length: 24 }, (_, i) => i + 1),
    load: async () => {
      const { generateEdging, randomEdging } = await import('../edging');
      const P = (await import('../params')).paramSetById(THREAD)!;
      return (s) => generateEdging(randomEdging(s), P).text;
    },
  },
  blanket: {
    seeds: [1, 2, 3, 4],
    load: async () => {
      const { designBlanket, randomBlanket } = await import('../blanket');
      return (s) => designBlanket(randomBlanket(s, { size: 'lovey' } as never)).text;
    },
  },
  oval: {
    seeds: [0, 1, 2],
    load: async () => {
      const { OVAL_PRESETS, generateOval } = await import('./oval');
      const P = (await import('../params')).paramSetById(THREAD)!;
      return (s) => generateOval({ oval: OVAL_PRESETS[s].oval, title: OVAL_PRESETS[s].title }, P).text;
    },
  },
  'pixel, every technique': {
    seeds: Array.from({ length: 14 }, (_, i) => i),
    load: async () => {
      const { PIXEL_TECHNIQUES, generatePixelDesign, writePixelPattern } = await import('../pixel');
      const P = (await import('../params')).paramSetById(WORSTED)!;
      return (s) => writePixelPattern(generatePixelDesign({ seed: s, technique: PIXEL_TECHNIQUES[s % 7], params: P }), { params: P }).text;
    },
  },
};

describe('a design does not depend on the ones made before it', () => {
  for (const [name, d] of Object.entries(DESIGNERS)) {
    it(name, async () => {
      const run = async (seeds: number[]) => {
        vi.resetModules();
        const make = await d.load();
        const out = new Map<number, string>();
        for (const s of seeds) out.set(s, make(s));
        return out;
      };
      const there = await run(d.seeds), back = await run([...d.seeds].reverse());
      for (const s of d.seeds) expect(back.get(s), `${name} ${s}`).toBe(there.get(s));
    }, 300_000);
  }
});
