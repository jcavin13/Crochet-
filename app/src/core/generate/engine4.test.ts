/**
 * Engine 4: mirror axes tracked through the round interfaces (mirror.ts), and the granny fixes.
 */
import { describe, expect, it } from 'vitest';
import { paramSetById, paramsFile } from '../params';
import { analyzeSymmetry, declaredSymmetry } from '../symmetry';
import { generateDoily, planDoily } from './generate';
import { engineSpec, generateMandala } from './mandala';
// the engine 4 versions of the recipes (the live presets in recipes.ts stay on engine 2, as on main)
import { DOILY_RECIPES_4 as DOILY_RECIPES, MANDALA_RECIPES_4 as MANDALA_RECIPES } from './mandala/recipes4';
import { buildModel, mirrorStatus, symSpread } from './mirror';
import type { DoilySpec, GenerateResult } from './types';

const T = paramSetById('thread-10_1.5mm')!;
const W = paramSetById('worsted-4_5.0mm')!;
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

const analysed = (r: GenerateResult) => {
  const declared = declaredSymmetry(r.pattern!.meta);
  return { declared, s: analyzeSymmetry(r.pattern!.graph, { intended: declared }) };
};
const recipe = (id: string): GenerateResult => {
  const m = MANDALA_RECIPES.find((x) => x.id === id);
  if (m) return generateMandala(m.spec, paramSetById(m.paramsId) ?? W);
  const d = DOILY_RECIPES.find((x) => x.id === id)!;
  return generateDoily(d.spec, T);
};

describe('mirror model (engine 4)', () => {
  it('a symmetric spread is symmetric about its axis', () => {
    for (const [Pn, m] of [[12, 3], [10, 4], [9, 2], [16, 6], [7, 3]] as const) {
      for (const c of [0, 1, 2, 3]) {
        for (const phase of [0, 0.5] as const) {
          const xs = symSpread(Pn, m, c, phase);
          if (!xs) continue;
          const set = new Set(xs.map((x) => ((x % Pn) + Pn) % Pn));
          expect(set.size, `${Pn} ${m} ${c} ${phase}`).toBe(m);
          for (const x of set) expect(set.has((((c - x) % Pn) + Pn) % Pn), `${Pn} ${m} ${c} ${phase}: ${[...set]}`).toBe(true);
        }
      }
    }
  });

  it('reads a round as the symmetry check does: a centred increase keeps the axes, a lopsided one loses them', () => {
    // 6 sc in a ring, then per repeat (of 6) "2 sc in st": every stitch increased — mirror kept
    const ring = buildModel([{ k: 'into', place: { to: 'ring' }, items: [{ k: 'st', s: { t: 'sc' }, n: 2 }] }], 6, [], {});
    expect(mirrorStatus(ring)).toBe('kept');
    // then, per repeat of 2 stitches: "sc, sc, ch 2" — mirror kept
    const two = buildModel([{ k: 'each', s: { t: 'sc' }, count: 2 }, { k: 'ch', n: 2 }], 6, [ring], {});
    expect(mirrorStatus(two)).toBe('kept');
  });
});

describe('recipes under engine 4', () => {
  // the recipes whose every layer now places its groups about the axes the piece keeps
  for (const id of ['quincunx', 'star-outline', 'eight-sixteen']) {
    it(`${id}: the declared dihedral group, as declared`, () => {
      const r = recipe(id);
      expect(r.diagnostics).toEqual([]);
      expect(r.rounds.every((x) => x.class === 'flat'), r.warnings.join('\n')).toBe(true);
      const { declared, s } = analysed(r);
      expect(declared![0]).toBe('D');
      expect(s.group, id).toBe(declared);
      expect(s.intended?.status).toBe('as declared');
      // nothing given up: no rotation-only note
      expect(r.warnings.filter((w) => /Mirror symmetry/.test(w))).toEqual([]);
    }, 300_000);
  }

  it('graded rings declares rotation only (its graded points lean) and analyses as declared', () => {
    // the four-part hub is worked eight-fold from Rnd 2: declared C8, and the stitches are C8
    const r = recipe('graded-rings');
    const { declared, s } = analysed(r);
    expect(declared).toBe('C8');
    expect(s.group).toBe('C8');
    expect(s.intended?.status).toBe('as declared');
  }, 300_000);

  it('a layer that cannot keep the axes is recorded as rotation only, and stays flat', () => {
    // the broad and narrow petal ring of "Fives" needs an even repeat with both axes through
    // stitches; the flat plan below it has an odd one (the recipe itself now declares rotation only,
    // so its layers are asked for mirror symmetry here)
    const fives = { ...MANDALA_RECIPES.find((x) => x.id === 'fives')!.spec, mirror: true };
    const r = generateMandala(fives, W);
    expect(r.diagnostics).toEqual([]);
    expect(r.rounds.every((x) => x.class === 'flat')).toBe(true);
    const plan = planDoily(engineSpec(fives), W);
    expect(plan.mirrorLost).toBeGreaterThanOrEqual(0);
    expect(r.warnings.some((w) => /Mirror symmetry: kept through Rnd \d+; from Rnd \d+ the rounds repeat by rotation only \(C5\)/.test(w)), r.warnings.join('\n')).toBe(true);
  }, 300_000);

  it('the recipes no mirror line runs through declare rotation only and analyse as declared', () => {
    for (const id of ['three-six-twelve', 'fives', 'four-eight-twelve', 'medallion-ring', 'ten-fifteen', 'annulus', 'sixteen-lobed']) {
      const r = recipe(id);
      const { declared, s } = analysed(r);
      expect(declared![0], id).toBe('C');
      expect(s.group, id).toBe(declared);
      expect(r.rounds.every((x) => x.class === 'flat'), id).toBe(true);
    }
  }, 600_000);

  it('rotation-only recipes plan exactly as engine 3 (nothing tracked)', () => {
    for (const id of ['double-lotus', 'triple-whorl']) {
      const m = MANDALA_RECIPES.find((x) => x.id === id)!;
      const ps = paramSetById(m.paramsId) ?? W;
      expect(generateMandala(m.spec, ps).text, id).toBe(generateMandala({ ...m.spec, engine: 3 }, ps).text);
    }
    const d = DOILY_RECIPES.find((x) => x.id === 'leaning-wings')!;
    expect(generateDoily(d.spec, T).text).toBe(generateDoily({ ...d.spec, engine: 3 }, T).text);
  }, 300_000);
});

describe('granny fixes (engine 4)', () => {
  const granny = (n: number, extra: Record<string, string | number>, more: DoilySpec['rounds'] = [{ motif: 'corners' }], engine: 3 | 4 = 4): GenerateResult =>
    generateDoily({ symmetry: n, engine, mirror: true, rounds: [{ motif: 'centre', params: { style: 'granny', st: 'dc', per: 4, ch: 3, ...extra } }, ...more] }, P);

  it('an 8-fold granny centre (4 dc, ch 3) in a chain ring is worked, not skipped', () => {
    expect(granny(8, { ring: 'chain' }, [{ motif: 'corners' }], 3).warnings.join(' ')).toMatch(/skipped/);
    const r = granny(8, { ring: 'chain' });
    expect(r.warnings.filter((w) => /skipped|did not fit/.test(w))).toEqual([]);
    expect(r.rounds[0].text).toMatch(/ch \d+, join to form ring, .*4 dc in ring, ch 3\* x7/);
    expect(r.diagnostics).toEqual([]);
  }, 120_000);

  it('the granny chain ring holds its groups packed (about two stitches a chain)', () => {
    const before = Number(/^Rnd 1: ch (\d+)/.exec(granny(4, { ring: 'chain' }, undefined, 3).rounds[0].text)?.[1]);
    const after = Number(/^Rnd 1: ch (\d+)/.exec(granny(4, { ring: 'chain' }).rounds[0].text)?.[1]);
    expect(before).toBe(16);
    expect(after).toBeLessThanOrEqual(10);
    expect(after).toBeGreaterThanOrEqual(6);
  }, 120_000);

  it('a picot edge on granny corners works along the sides too, and lies flat', () => {
    const edge: DoilySpec['rounds'] = [{ motif: 'corners' }, { motif: 'corners' }, { motif: 'corners' }, { motif: 'picot' }];
    const old = generateDoily({ symmetry: 4, engine: 3, mirror: true, rounds: [{ motif: 'centre', params: { style: 'granny' } }, ...edge] }, P);
    expect(old.rounds[4].class).toBe('cup');
    const r = generateDoily({ symmetry: 4, engine: 4, mirror: true, rounds: [{ motif: 'centre', params: { style: 'granny' } }, ...edge] }, P);
    expect(r.diagnostics).toEqual([]);
    expect(r.rounds.every((x) => x.class === 'flat'), r.warnings.join('\n')).toBe(true);
    expect(r.rounds[4].text).toMatch(/picot, sc in next/);
    const { declared, s } = analysed(r);
    expect(s.group).toBe(declared);
  }, 120_000);
});
