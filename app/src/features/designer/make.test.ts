// The designers' work off the page (audit D5, 2026-12-22): what the worker makes is what the page
// would make, it survives the copy between them, and the newest request replaces the one before it.
import { describe, expect, it, vi } from 'vitest';
import { randomSpec } from '@/core/generate';
import { DOILY_RECIPES } from '@/core/generate/mandala/recipes';
import { initialMandala, mandalaParams, minMandalaCm, surpriseCm, surpriseSpec } from './mandala/state';
import { isQuick, makeDoily, makeMandala, pack, perform, sizeMiss, unpack, type Job, type SnowThumb } from './make';
import { randomSnowflake } from '@/core/generate/snowflake';
import { snowParams } from './snowflake/params';
import { initialSnow, initialState, migrateState, paramsOf, specOf, toLayers, type DesignerState } from './state';
import { workerPool } from './useMade';

const doily = (over: Partial<DesignerState> = {}, random: Partial<DesignerState['random']> = {}): DesignerState =>
  ({ ...initialState, mode: 'random', ...over, random: { ...initialState.random, seed: 5, roundsMin: 6, roundsMax: 9, ...random } });

describe('the copy between the worker and the page', () => {
  for (const [name, job] of [
    ['a surprise doily', { kind: 'doily', state: doily({ heights: ['sc', 'dc'] }), catalogue: false }],
    ['a doily built by hand', { kind: 'doily', state: initialState, catalogue: false }],
    ['a surprise mandala', { kind: 'mandala', state: { ...initialMandala, mode: 'random', targetCm: 20 } }],
  ] as [string, Extract<Job, { kind: 'doily' | 'mandala' }>][]) {
    it(name, () => {
      const page = perform(job);
      const copy = unpack(job, structuredClone(pack(job, perform(job))));
      expect(copy.result.text).toBe(page.result.text);
      expect(copy.spec).toEqual(page.spec);
      expect(copy.result.pattern!.graph.nodes.length).toBe(page.result.pattern!.graph.nodes.length);
      // the stitches of every round of the plan (some candidates write them only when they are read)
      expect(copy.plan.planned.map((p) => p.cand.ops)).toEqual(page.plan.planned.map((p) => p.cand.ops));
      if (job.kind === 'doily') expect((copy as ReturnType<typeof makeDoily>).params).toBe(paramsOf(job.state));
    }, 120_000);
  }

  it('a surprise snowflake and its gallery', () => {
    const wish = { bold: 0.4, spiky: 0.6, ornate: 0.5, sizeCm: [7, 9] as [number, number], version: 2 as const }, paramsId = initialSnow.paramsId;
    const one: Job = { kind: 'snowflake', seed: 4, wish, paramsId };
    const direct = randomSnowflake(4, { ...wish, params: snowParams(paramsId) });
    expect(structuredClone(perform(one))).toEqual(direct);
    const gallery: Job = { kind: 'gallery', seed: 4, count: 2, wish, paramsId };
    const got = perform(gallery) as SnowThumb[];
    expect(got.length).toBe(2);
    expect(structuredClone(got)).toEqual(got);
  }, 120_000);

  it('designs that can take seconds are not made on the page', () => {
    expect(isQuick(doily({ targetCm: 40 }))).toBe(false);
    expect(isQuick({ ...initialMandala, mode: 'random' })).toBe(false);
    expect(isQuick(initialState)).toBe(true);
    expect(isQuick({ ...initialState, rounds: Array.from({ length: 30 }, () => ({ motif: 'solid' as const })) })).toBe(false);
  });

  it('a title typed over a surprise design changes the title alone', () => {
    const body = (t: string) => t.split('\n').filter((l) => l.startsWith('Rnd')).join('\n');
    const a = makeDoily(doily()), b = makeDoily(doily({ title: 'For the hall table' }));
    expect(b.result.text).toContain('title: For the hall table');
    expect(body(b.result.text)).toBe(body(a.result.text));
    expect(b.spec).toEqual(specOf(doily({ title: 'For the hall table' })));
  }, 120_000);
});

describe('one worker, the newest request wins', () => {
  class Fake {
    static made: Fake[] = [];
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: ((e: { message?: string }) => void) | null = null;
    sent: { id: number }[] = [];
    ended = false;
    constructor() { Fake.made.push(this); }
    postMessage(m: { id: number }) { this.sent.push(m); }
    terminate() { this.ended = true; }
  }
  const job: Job = { kind: 'suggest', spec: randomSpec(1, { rounds: [3, 4] }), params: paramsOf(initialState), options: {} };
  const ears = () => ({ done: vi.fn(), error: vi.fn(), work: vi.fn(), broken: vi.fn() });
  const open = () => { Fake.made = []; return workerPool(() => new Fake() as unknown as Worker); };

  it('a new job ends a running one at once and its answer is never heard', () => {
    const pool = open(), a = ears(), b = ears();
    pool.start(job, a); pool.start(job, b);
    const [one, two] = Fake.made;
    expect(one.ended).toBe(true);
    one.onmessage!({ data: { id: one.sent[0].id, ok: true, done: 'old' } });
    two.onmessage!({ data: { id: two.sent[0].id, ok: true, done: 'new' } });
    expect(a.done).not.toHaveBeenCalled();
    expect(b.done).toHaveBeenCalledWith('new');
  });
  it('a finished worker is used again; stop ends a running one', () => {
    const pool = open(), a = ears(), b = ears();
    pool.start(job, a);
    Fake.made[0].onmessage!({ data: { id: Fake.made[0].sent[0].id, ok: true, done: 1 } });
    const run = pool.start(job, b);
    expect(Fake.made.length).toBe(1);
    run.stop();
    expect(Fake.made[0].ended).toBe(true);
  });
  it('passes progress and errors on; a worker that never loads hands the work back', () => {
    const pool = open(), a = ears();
    pool.start(job, a);
    const w = Fake.made[0], id = w.sent[0].id;
    w.onmessage!({ data: { id, work: { draw: 2, plans: 9 } } });
    w.onmessage!({ data: { id, ok: false, error: 'no' } });
    expect(a.work).toHaveBeenCalledWith({ draw: 2, plans: 9 });
    expect(a.error).toHaveBeenCalledWith('no');
    const pool2 = open(), b = ears();
    pool2.start(job, b);
    Fake.made[0].onerror!({});
    expect(b.broken).toHaveBeenCalled();
  });
});

describe('settings kept with the page', () => {
  it('the old start of the rounds range (layers) becomes the new one (finished rounds); a chosen range stays', () => {
    const old = (roundsMin: number, roundsMax: number) => migrateState({ ...initialState, random: { ...initialState.random, version: 8, roundsMin, roundsMax } }).random;
    expect(old(7, 10)).toMatchObject({ version: 9, roundsMin: 12, roundsMax: 18 });
    expect(old(4, 6)).toMatchObject({ version: 9, roundsMin: 4, roundsMax: 6 });
    // a range of 7 to 10 finished rounds, chosen since
    expect(migrateState({ ...initialState, random: { ...initialState.random, roundsMin: 7, roundsMax: 10 } }).random).toMatchObject({ roundsMin: 7, roundsMax: 10 });
  });

  it('a surprise design opened layer by layer is the same design, and heights switched off still bind it', () => {
    const body = (t: string) => t.split('\n').filter((l) => l.startsWith('Rnd')).join('\n');
    for (const seed of [1, 2, 3]) {
      const st = doily({ heights: seed === 3 ? ['sc', 'dc'] : initialState.heights }, { seed, roundsMin: 12, roundsMax: 18 });
      const drawn = makeDoily(st);
      const opened = migrateState({ ...st, mode: 'guided', symmetry: drawn.spec.symmetry, rounds: toLayers(drawn.spec), mirror: drawn.spec.mirror, engine: drawn.spec.engine, drawHeights: drawn.spec.style?.heights });
      expect(body(makeDoily(opened).result.text), `seed ${seed}`).toBe(body(drawn.result.text));
    }
  }, 120_000);

  it('layers already chosen that need a height switched off are named', () => {
    const recipe = DOILY_RECIPES.find((p) => p.spec.rounds.some((r) => r.motif === 'petalring'))!;
    const st: DesignerState = { ...initialState, symmetry: recipe.spec.symmetry, rounds: recipe.spec.rounds, engine: recipe.spec.engine, heights: ['sc'] };
    expect(makeDoily(st).strays).toMatch(/^Stitch heights: Rnd \d+ .*although only sc was asked for\.$/);
    expect(makeDoily({ ...st, heights: initialState.heights }).strays).toBeUndefined();
  }, 120_000);
});

describe('the mandala size (audit D8)', () => {
  it('starts where the sampler can reach it, for each yarn', () => {
    const cm = (paramsId: string) => minMandalaCm(mandalaParams({ paramsId }));
    expect([cm('worsted-4_5.0mm'), cm('dk-3_4.0mm'), cm('fingering-1_2.75mm'), cm('thread-10_1.5mm')]).toEqual([20, 16, 11, 10]);
    // a smaller size kept from before asks for the smallest there is
    expect(surpriseCm({ paramsId: 'worsted-4_5.0mm', targetCm: 10 })).toBe(20);
  });
  it('a design at the smallest size is within 10 % of it', () => {
    for (const seed of [1, 2, 3, 4]) {
      const st = { ...initialMandala, mode: 'random' as const, seed, anySymmetry: true, targetCm: 10, paramsId: 'worsted-4_5.0mm' };
      const got = makeMandala(st).result.stats.diameterMm / 10;
      expect(Math.abs(got - 20) / 20, `seed ${seed}: ${got} cm`).toBeLessThan(0.1);
      expect(surpriseSpec(st)).toEqual(surpriseSpec({ ...st, targetCm: 20 }));
    }
  }, 300_000);
  it('a miss is said beside the slider', () => {
    expect(sizeMiss(24.3, 20)).toBe('No design tried came out flat at 20 cm: this one is 24.3 cm. ');
    expect(sizeMiss(21, 20)).toBe('');
  });
});
