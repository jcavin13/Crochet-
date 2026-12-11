import { describe, expect, it } from 'vitest';
import { PRESETS } from '@/core/generate';
import type { DoilySpec } from '@/core/generate/types';
import { historyOf, record, redo, undo, HISTORY_LIMIT } from './history';
import {
  initialState, migrateState, migrateSnow, initialSnow, lockLayer, resolveUnlocked, moveLayer, duplicateLayer, insertLayer, removeLayer,
  sizeSetsRounds, specOf, toLayers, type DesignerStateV1,
} from './state';

describe('designer state migration', () => {
  it('upgrades a v1 save and keeps the design', () => {
    const v1: DesignerStateV1 = {
      v: 1, mode: 'guided', symmetry: 8, rounds: PRESETS[3].spec.rounds, target: { shape: 'flat' }, lacy: 0.3, heights: ['sc', 'dc'],
      terms: 'UK', paramsId: 'worsted-4_5.0mm', title: 'Mine', random: { seed: 5, roundsMin: 6, roundsMax: 8, maxCm: 30, anySymmetry: true },
    };
    const s = migrateState(v1);
    expect(s.v).toBe(2);
    expect(s.kind).toBe('doily');
    expect(s.symmetry).toBe(8);
    expect(s.rounds).toEqual(PRESETS[3].spec.rounds);
    expect(s.terms).toBe('UK');
    expect(s.title).toBe('Mine');
    expect(s.targetCm).toBe(30);
    expect(s.random.seed).toBe(5);
  });
  it('falls back safely on damaged or unknown saves', () => {
    expect(migrateState(undefined)).toEqual(initialState);
    expect(migrateState({ v: 7 })).toEqual(initialState);
    const bad = migrateState({ v: 2, symmetry: 'x', rounds: [{ nope: 1 }], paramsId: 'gone', kind: 'snowflake', targetCm: 15 });
    expect(bad.symmetry).toBe(initialState.symmetry);
    expect(bad.rounds).toEqual(initialState.rounds);
    expect(bad.paramsId).toBe(initialState.paramsId);
    expect(bad.kind).toBe('snowflake');
    expect(bad.targetCm).toBe(15);
    expect(migrateState(initialState)).toEqual(initialState);
    expect(migrateSnow({ v: 1, spec: { points: 'six' } })).toEqual(initialSnow);
    expect(migrateSnow(initialSnow)).toEqual(initialSnow);
  });
});

describe('undo / redo', () => {
  it('walks back and forth and drops the redo branch on a new edit', () => {
    let h = historyOf(1);
    h = record(h, 2); h = record(h, 3);
    expect(h.present).toBe(3);
    h = undo(h); expect(h.present).toBe(2);
    h = undo(h); expect(h.present).toBe(1);
    h = undo(h); expect(h.present).toBe(1);
    h = redo(h); expect(h.present).toBe(2);
    h = record(h, 9); expect(h.future).toEqual([]);
    expect(redo(h)).toBe(h);
    expect(record(h, 9)).toBe(h); // no duplicate entries
  });
  it('is capped', () => {
    let h = historyOf(0);
    for (let i = 1; i <= HISTORY_LIMIT + 20; i++) h = record(h, i);
    expect(h.past.length).toBe(HISTORY_LIMIT);
  });
});

describe('edit layer by layer', () => {
  it('keeps a layer\'s double and regroup (toLayers)', () => {
    const spec: DoilySpec = {
      symmetry: 6,
      rounds: [{ motif: 'centre' }, { motif: 'solid', double: true, prefer: { inc: 1 } }, { motif: 'mesh', params: { ch: 5 }, regroup: 9 }, { motif: 'picot' }],
    };
    const layers = toLayers(spec);
    expect(layers[1]).toEqual({ motif: 'solid', double: true, params: { inc: 1 } });
    expect(layers[2]).toEqual({ motif: 'mesh', params: { ch: 5 }, regroup: 9 });
    expect(layers[3].double).toBeUndefined();
    const withDouble = PRESETS.find((p) => p.spec.rounds.some((r) => r.double));
    if (withDouble) {
      const ls = toLayers(withDouble.spec);
      expect(ls.map((l) => !!l.double)).toEqual(withDouble.spec.rounds.map((r) => !!r.double));
    }
  });
});

describe('layer operations', () => {
  const rounds = toLayers(PRESETS[0].spec);
  it('move / duplicate / insert / remove keep the centre first', () => {
    expect(moveLayer(rounds, 1, -1)).toBe(rounds);
    expect(moveLayer(rounds, 2, -1)[1].motif).toBe(rounds[2].motif);
    expect(duplicateLayer(rounds, 3).length).toBe(rounds.length + 1);
    expect(duplicateLayer(rounds, 3)[4]).toEqual(rounds[3]);
    expect(insertLayer(rounds, 0, [{ motif: 'mesh' }])[1].motif).toBe('mesh');
    expect(removeLayer(rounds, 0)).toBe(rounds);
    expect(removeLayer(rounds, 2).length).toBe(rounds.length - 1);
  });
  it('locked layers survive "re-solve all"', () => {
    const locked = lockLayer(rounds, 3, { ch: 5, per: 1 });
    const re = resolveUnlocked(locked);
    expect(re[3].params).toEqual({ ch: 5, per: 1 });
    expect(re[3].locked).toBe(true);
    expect(re[2].params).toBeUndefined();
    expect(specOf({ ...initialState, rounds: locked }).rounds[3]).not.toHaveProperty('locked');
  });
});

describe('vintage style in the designer state', () => {
  it('samples a vintage design from the catalogue priors, and "more like this" from a piece', async () => {
    const { specOf, compute, initialState } = await import('./state');
    const cat = (await import('@/core/mine/catalogue.json')).default as unknown as import('@/core/mine/catalogue').Catalogue;
    const st = { ...initialState, mode: 'random' as const, random: { ...initialState.random, seed: 11, vintage: true } };
    const a = specOf(st, cat);
    expect(specOf(st, cat)).toEqual(a);
    expect(compute(st, cat).result.diagnostics).toEqual([]);
    const like = { ...st, random: { ...st.random, like: 'vintage-beeton-doyley-rosette-8' } };
    expect(compute(like, cat).spec.rounds.some((r) => r.motif === 'covered')).toBe(true);
    // without the catalogue (still loading) the ordinary sampler stands in
    expect(specOf(st, null).rounds.length).toBeGreaterThan(2);
  });

  it('samples from the weights pinned for the page\'s version, not the live catalogue', async () => {
    const { specOf, initialState, paramsOf } = await import('./state');
    const { vintageSpec } = await import('@/core/mine/vintage');
    const { VINTAGE_PRIORS } = await import('@/core/generate/vintage/priors');
    const cat = (await import('@/core/mine/catalogue.json')).default as unknown as import('@/core/mine/catalogue').Catalogue;
    const st = { ...initialState, mode: 'random' as const, random: { ...initialState.random, seed: 5, vintage: true } };
    const pick = (s: typeof st, pr: typeof VINTAGE_PRIORS[1]['all']) => ({ ...vintageSpec(s.random.seed, pr, { params: paramsOf(s), rounds: [s.random.roundsMin, s.random.roundsMax], terms: s.terms }), terms: s.terms, style: { lacy: s.lacy, heights: s.heights }, title: s.title || undefined });
    // a save from before the pin (no version): the weights of the catalogue it was made with
    const old = specOf(st, cat);
    expect(old).toEqual({ ...pick(st, VINTAGE_PRIORS[1].all), title: old.title });
    // a page that opted into version 2
    const v2 = { ...st, random: { ...st.random, vintageVersion: 2 as const } };
    expect(specOf(v2, cat)).toEqual({ ...pick(v2, VINTAGE_PRIORS[2].all), title: specOf(v2, cat).title });
    // migrating a saved page keeps it on version 1
    const { migrateState } = await import('./state');
    expect(migrateState(JSON.parse(JSON.stringify(st))).random.vintageVersion).toBeUndefined();
  });

  it('"more like this" varies the piece\'s pinned reconstruction of the page\'s version, not the live catalogue\'s', async () => {
    const { specOf, initialState, paramsOf } = await import('./state');
    const { moreLike } = await import('@/core/mine/vintage');
    const { VINTAGE_PRIORS } = await import('@/core/generate/vintage/priors');
    const { pinsOf } = await import('@/app/frozen/after');
    const cat = (await import('@/core/mine/catalogue.json')).default as unknown as import('@/core/mine/catalogue').Catalogue;
    // Mee's fan wheel: rebuilt better by the regenerated catalogue, pinned again for version 4
    const slug = 'vintage-mee-doily-fan-wheel-8';
    const [first, second] = pinsOf(slug);
    expect(second.like).toBe(4);
    const live = cat.patterns.find((p) => p.slug === slug)!.recon!.spec;
    expect(live).toEqual(second.recon.spec);
    expect(live).not.toEqual(first.recon.spec);
    const st = { ...initialState, mode: 'random' as const, random: { ...initialState.random, seed: 9, like: slug } };
    const want = (base: typeof live, v: 1 | 2 | 3 | 4) => moreLike(base, 9, VINTAGE_PRIORS[v].all, { params: paramsOf(st) }).rounds;
    // a save without a version, and versions 1–3, keep the reconstruction they were made with
    expect(specOf(st, cat).rounds).toEqual(want(first.recon.spec, 1));
    expect(specOf({ ...st, random: { ...st.random, vintageVersion: 3 } }, cat).rounds).toEqual(want(first.recon.spec, 3));
    // version 4 varies the newer one
    expect(specOf({ ...st, random: { ...st.random, vintageVersion: 4 } }, cat).rounds).toEqual(want(second.recon.spec, 4));
  });
});

describe('round-count setting under a size (issues G11)', () => {
  const at = (targetCm: number, roundsMin: number, roundsMax: number, more: Partial<typeof initialState.random> = {}) =>
    ({ ...initialState, mode: 'random' as const, targetCm, random: { ...initialState.random, seed: 7, roundsMin, roundsMax, ...more } });

  it('says when the size decides the layers', () => {
    expect(sizeSetsRounds(at(15, 3, 4))).toBe(true);
    expect(sizeSetsRounds(at(0, 3, 4))).toBe(false);
    // a version 1 save's largest diameter is a size too
    expect(sizeSetsRounds(at(0, 3, 4, { maxCm: 20 }))).toBe(true);
    // the vintage draws take no size: the range stays theirs
    expect(sizeSetsRounds(at(15, 3, 4, { vintage: true }))).toBe(false);
  });

  it('what the page hides at a size is truly unread: any range gives the same design', () => {
    expect(specOf(at(15, 3, 4))).toEqual(specOf(at(15, 12, 16)));
  });
});
