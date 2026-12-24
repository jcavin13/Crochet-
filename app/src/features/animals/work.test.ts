/** The background work: the same animal as the 3D tab shows, parts shaped once, the latest first, and what comes out can be sent to the page. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { animal, choose, offersOf, planAnimal, SPECIES, type AnimalDesign } from '@/core/animal';
import { compilePattern } from '@/core/notation';
import { paramsFor, simConfig } from '@/core/params';
import { buildNetwork, setupStuffing, setupToy } from '@/core/sim';
import { bench, keyOf, make, TOO_MANY, type Made, type Reply } from './work';
import { dressed, markOf, workshop } from './useAnimal';

const on = async () => true, small = (over: Partial<AnimalDesign> = {}) => animal('bear', { sizeCm: 11, ...over });
const come = async (d: AnimalDesign) => { const a = await make(d, on); if (!a?.ok) throw new Error(a ? a.message : 'dropped'); return a.made; };

describe('an animal worked out', () => {
  it('is the one the 3D tab shows, stitch by stitch, with parts remembered or not', async () => {
    const d = small(), first = await come(d), again = await come({ ...d, ears: 'pointed' }), back = await come(d);
    const c = compilePattern(planAnimal(d).text).pattern!, net = buildNetwork(c.graph, paramsFor(c), simConfig), job = setupToy(net, simConfig, { stretch: 0.08 }, setupStuffing); job.run(Infinity);
    expect(Array.from(first.shape!.positions)).toEqual(Array.from(Float32Array.from(job.positions())));
    expect(Array.from(back.shape!.positions)).toEqual(Array.from(first.shape!.positions));
    expect(first.shaped).toBeGreaterThan(3); expect(again.shaped).toBe(0); expect(back.shaped).toBe(0);
    expect(first.shape!.report.toy!.details.map((x) => x.kind)).toContain('eye'); expect(first.problems).toEqual([]);
    // other yarn: the same rounds take another shape
    expect((await come({ ...d, yarnId: 'worsted-4_5.0mm', sizeCm: 14 })).shaped).toBeGreaterThan(3);
  }, 30000);
  it('can be sent from the worker to the page', async () => { const m = await come(animal('whale', { sizeCm: 6 })); expect(structuredClone(m).shape!.positions.length).toBe(m.shape!.positions.length); }, 20000);
  it('tells its pattern first; one with too many stitches has only that', async () => {
    const early: Made[] = [], a = await make(small(), on, (m) => early.push(m)); expect(early).toHaveLength(1); expect(early[0].shape).toBeNull(); expect(early[0].plan.text).toBe(a!.ok ? a!.made.plan.text : '');
    const big = await come(animal('bear', { sizeCm: 45, yarnId: 'fingering-1_2.75mm' })); expect(big.plan.stitches).toBeGreaterThan(TOO_MANY); expect(big.shape).toBeNull(); expect(big.problems).toEqual([]);
  }, 30000);
  it('says in words what cannot be made', async () => { expect(await make(animal('bear', { sizeCm: 2 }), on)).toEqual({ ok: false, message: 'Enter a height between 5 and 80 cm.' }); });
});

describe('one after the other', () => {
  const until = async (f: () => boolean) => { for (let k = 0; k < 4000 && !f(); k++) await new Promise((r) => setTimeout(r, 2)); };
  it('the latest first, what was begun before it dropped, those ahead when there is nothing else', async () => {
    const got: Reply[] = [], b = bench((r) => got.push(r));
    b.ask({ id: 9, design: animal('cat', { sizeCm: 10 }), ahead: true }); b.ask({ id: 1, design: animal('dog', { sizeCm: 11 }) }); await new Promise((r) => setTimeout(r, 5)); b.ask({ id: 2, design: animal('turtle', { sizeCm: 6 }) });
    await until(() => got.some((r) => r.id === 9));
    const whole = got.filter((r) => !r.early).map((r) => r.id); expect(whole).toEqual([2, 9]);
    expect(got.filter((r) => r.early).every((r) => r.id !== 9)).toBe(true);
  }, 30000);
  it('without workers it is done on the page itself; a worker that breaks says so and the next is done there', async () => {
    const here = workshop(() => null), a = await here.make(animal('turtle', { sizeCm: 6 })); expect(a.ok).toBe(true); here.close();
    let w: { onerror: ((e: unknown) => void) | null; onmessage: unknown; postMessage(): void; terminate(): void } | null = null;
    const broken = workshop(() => (w = { onerror: null, onmessage: null, postMessage() {}, terminate() {} }) as unknown as Worker), p = broken.make(animal('bear'));
    w!.onerror!({}); expect(await p).toMatchObject({ ok: false }); expect((await broken.make(animal('turtle', { sizeCm: 6 }))).ok).toBe(true); broken.close();
  }, 30000);
});

describe('what an animal is known by', () => {
  it('its stitches: not its name or colours, nor the order of its extras', () => {
    const d = animal('dragon'); expect(keyOf({ ...d, title: 'Fred', colours: animal('bear').colours, extras: [...d.extras].reverse() })).toBe(keyOf(d));
    for (const other of [{ sizeCm: 21 }, { eyes: 'stitched' }, { wingSize: 'small' }, { gauge: { stitches: 20, rows: 21 } }, { extras: d.extras.slice(1) }] as Partial<AnimalDesign>[]) expect(keyOf({ ...d, ...other }), JSON.stringify(other)).not.toBe(keyOf(d));
  });
  it('dressed in other colours and under another name it has the text the planner writes for that', async () => {
    const d = small(), m = await come(d), next = choose(d, { title: 'Little one', colours: { ...d.colours, main: { name: 'Sky', hex: '#88aadd' } } }), x = dressed(m, next);
    expect(x.plan.text).toBe(planAnimal(next).text); expect(x.pattern.meta.palette!.find((p) => p.key === 'A')).toMatchObject({ name: 'Sky', hex: '#88aadd' }); expect(x.pattern.graph).toBe(m.pattern.graph); expect(m.pattern.meta.palette!.find((p) => p.key === 'A')!.name).toBe('Honey');
  });
});

describe('the pictures to start from', () => {
  const dir = resolve(__dirname, 'pictures');
  it('one for every animal as it comes today, small enough to load at once', () => {
    const shown = JSON.parse(readFileSync(resolve(dir, 'shown.json'), 'utf8')) as Record<string, string>; let bytes = 0;
    for (const s of SPECIES) { const f = resolve(dir, `${s}.webp`); expect(existsSync(f), s).toBe(true); bytes += statSync(f).size; expect(shown[s], `${s} has changed since its picture was taken: npm run build && node scripts/animal-cards.mjs ${s}`).toBe(markOf({ plan: planAnimal(animal(s)) })); }
    expect(bytes).toBeLessThan(400_000);
  });
});

describe('what a shape is remembered by', () => {
  it('every choice has a key of its own, or it would show the shape of the one before; a name or a colour has not', () => {
    let changed = 0;
    for (const s of SPECIES) {
      const d = animal(s), o = offersOf(d), own = keyOf(d), tries: Partial<AnimalDesign>[] = [
        ...o.postures.map((posture) => ({ posture })), ...o.ears.map((ears) => ({ ears })), ...o.muzzles.map((muzzle) => ({ muzzle })), ...o.arms.map((arms) => ({ arms })), ...o.legs.map((legs) => ({ legs })), ...o.tails.map((tail) => ({ tail })),
        ...o.extras.map((x) => ({ extras: d.extras.includes(x) ? d.extras.filter((y) => y !== x) : [...d.extras, x] })), ...o.sizes.map((k) => ({ proportions: { ...d.proportions, [k]: 1.35 } })),
        { feet: 'round' }, { wingSize: 'small' }, { onePiece: !d.onePiece }, { eyes: 'stitched' }, { sizeCm: d.sizeCm + 4 }, { yarnId: 'worsted-4_5.0mm' }, { gauge: { stitches: 20, rows: 22, over: 100 } as never }];
      for (const t of tries) if (Object.entries(t).some(([k, v]) => JSON.stringify(v) !== JSON.stringify(d[k as keyof AnimalDesign]))) { changed++; expect(keyOf({ ...d, ...t }), `${s} ${JSON.stringify(t)}`).not.toBe(own); }
      expect(keyOf({ ...d, title: 'Another name', colours: { ...d.colours, main: { name: 'Red', hex: '#c0392b' } } })).toBe(own);
    }
    expect(changed).toBeGreaterThan(300);
  });
});
