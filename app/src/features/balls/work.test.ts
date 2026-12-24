import { describe, expect, it, vi } from 'vitest';
import type { FrozenEntry } from '@/app/frozen/manifest';
import { BALL_STYLES, dressText, planBall, planOfText, sketchBall } from '@/core/ball';
import { ballCall } from './call';
import { frozenTextOf, frozenTexts } from './frozen';
import { besides, dressed, keyOf } from './useBall';
import { answer, room, type Answer, type Ask } from './work';

const net = BALL_STYLES.find((s) => s.id === 'one-thread')!.design;
/** A worker of the test's own: it answers when it is told to. */
class Fake { static all: Fake[] = []; onmessage: ((e: { data: unknown }) => void) | null = null; onerror: ((e: { preventDefault(): void }) => void) | null = null; got: { id: number; a: Ask }[] = []; dead = false; constructor() { Fake.all.push(this); } postMessage(m: { id: number; a: Ask }) { this.got.push(m); } terminate() { this.dead = true; } say(k: number, a: Answer) { this.onmessage?.({ data: { id: this.got[k].id, a } }); } }
const plan = (n: string): Answer => ({ ok: true, plan: { text: n } as never });

describe('the work in the background', () => {
  it('answers what is asked, and says in plain words what cannot be made', () => {
    const s = answer({ kind: 'sketch', design: net }); expect(s.ok && s.plan?.text).toBe(sketchBall(net).text);
    expect(answer({ kind: 'can', design: net })).toEqual({ ok: true, plan: null, can: true });
    const no = { ...net, idea: 'pineapple' as const, construction: 'halves' as const, order: 6, diameterCm: 5 };
    expect(answer({ kind: 'can', design: no })).toEqual({ ok: true, plan: null, can: false });
    const bad = answer({ kind: 'plan', design: no }); expect(bad.ok).toBe(false); expect(!bad.ok && bad.message).toMatch(/cannot be worked out in this size/);
    // a mistake in the program is not dressed up as a refusal
    const broken = answer({ kind: 'plan', design: null as never }); expect(!broken.ok && broken.message).toMatch(/^Something went wrong/);
  });
  it('each question gets its own answer; what is dropped is never answered, and its worker is stopped', async () => {
    Fake.all = []; const r = room(() => new Fake() as unknown as Worker), told = vi.fn();
    const a = r.ask({ kind: 'sketch', design: net }), b = r.ask({ kind: 'plan', design: net }); Fake.all[0].say(1, plan('b')); Fake.all[0].say(0, plan('a'));
    expect([await a, await b]).toEqual([plan('a'), plan('b')]);
    r.drop(); expect(Fake.all[0].dead).toBe(false); // nothing was waiting: the worker stays for the next
    void r.ask({ kind: 'plan', design: net }).then(told); r.drop(); expect(Fake.all[0].dead).toBe(true);
    const c = r.ask({ kind: 'plan', design: net }); expect(Fake.all).toHaveLength(2); Fake.all[0].say(2, plan('old')); Fake.all[1].say(0, plan('c')); expect(await c).toEqual(plan('c')); expect(told).not.toHaveBeenCalled();
  });
  it('a draft that has been tried is told of beside the answers', async () => {
    Fake.all = []; const r = room(() => new Fake() as unknown as Worker), told = vi.fn(); r.tried = told; const a = r.ask({ kind: 'plan', design: net });
    Fake.all[0].onmessage!({ data: { tried: true } }); Fake.all[0].onmessage!({ data: { tried: true } }); Fake.all[0].say(0, plan('a')); expect(await a).toEqual(plan('a')); expect(told).toHaveBeenCalledTimes(2);
  });
  it('a worker that fails says so; where there are none, the page does the work itself', async () => {
    Fake.all = []; const r = room(() => new Fake() as unknown as Worker), a = r.ask({ kind: 'plan', design: net }); Fake.all[0].onerror!({ preventDefault() {} });
    expect(await a).toMatchObject({ ok: false, message: expect.stringMatching(/Reload the page/) });
    const here = await room(() => null).ask({ kind: 'sketch', design: net }); expect(here.ok && here.plan?.text).toBe(sketchBall(net).text);
  });
});

describe('one ball or another', () => {
  it('name, colour and number do not make another ball: it is only dressed anew, and the pattern is the one worked out from scratch', () => {
    const d = { ...net, title: 'Evening', color: { name: 'Plum', hex: '#7b4a68' }, seed: 4 };
    expect(keyOf(d)).toBe(keyOf(net)); for (const other of [{ diameterCm: 8.25 }, { order: 17 }, { picots: true }, { threadId: 'x' }]) expect(keyOf({ ...net, ...other })).not.toBe(keyOf(net));
    expect(dressed(planBall(net), d).text).toBe(planBall(d).text);
  });
  it('the choices beside a design are changes of one thing, and include what is there', () => {
    const near = besides(net); expect(near.map(keyOf)).toContain(keyOf(net)); expect(new Set(near.map((d) => d.construction)).size).toBe(3);
  });
});

describe('designs open from their frozen texts', () => {
  // as after `npm run presets:freeze -- --only ball`, for one design; its text is not what the designer of today makes
  const own = planBall({ ...net, diameterCm: 7 }).text, entry = { file: 'ball/one-thread.cro' } as FrozenEntry, among = frozenTexts({ 'ball/one-thread.cro': own }, (c) => (c && JSON.stringify(c) === JSON.stringify(ballCall(net)) ? entry : undefined));
  it('the design is found by what decides its stitches: in another colour it is still that design, in another size it is not', () => {
    expect(among.size).toBe(1); expect(frozenTextOf(net, among)).toBe(own);
    expect(frozenTextOf({ ...net, title: 'Mine', color: { name: 'Plum', hex: '#7b4a68' } }, among)).toBe(own);
    expect(frozenTextOf({ ...net, diameterCm: 9 }, among)).toBeUndefined(); expect(frozenTextOf(BALL_STYLES[0].design, among)).toBeUndefined();
  });
  it('the pattern is the frozen text but for name and colours; size, balloon and thread are read off it, not off today\'s designer', () => {
    const d = { ...net, title: 'Mine', color: { name: 'Plum', hex: '#7b4a68' } }, a = answer({ kind: 'text', design: d, text: own });
    if (!a.ok || !a.plan) throw new Error('no plan');
    const lines = (t: string) => t.split('\n').filter((l) => !/^(title|colors): /.test(l));
    expect(lines(a.plan.text)).toEqual(lines(own)); expect(a.plan.text).toMatch(/^title: Mine$/m); expect(a.plan.text).toMatch(/^colors: A Plum #7b4a68$/m);
    const seven = planBall({ ...net, diameterCm: 7 }), today = planBall(net); expect(a.plan.finishedCm).toBe(seven.finishedCm); expect(a.plan.threadM).toBe(seven.threadM); expect(a.plan.balloon).toEqual(seven.balloon); expect(a.plan.finishedCm).not.toBeCloseTo(today.finishedCm, 1);
    expect(a.plan.offPct).toBeLessThan(-8); // seven centimetres where eight are asked for
  });
  it('a text that is no ball is refused', () => {
    expect(() => planOfText(net, 'title: x\n\nRnd 1: mr, 6 sc in ring. (6)\n')).toThrow(/does not close round a ball/); expect(() => planOfText(net, 'Rnd 1: 6 zz.')).toThrow(/could not be read/);
    expect(dressText('title: a\ncolors: A b #000000\nnotes: title: c\n', net)).toBe(`title: ${net.title}\ncolors: A ${net.color.name} ${net.color.hex}\nnotes: title: c\n`);
  });
});
