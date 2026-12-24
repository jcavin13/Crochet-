// The next surprise is worked out while this one is looked at: when, with what, and when it is thrown away.
import { describe, expect, it } from 'vitest';
import { ahead, sparing, type Means } from './ahead';
import type { Answer, Ask, Room } from './work';

const soon = () => new Promise((r) => setTimeout(r, 0));
/** A room that answers when the test says so. */
class Hand implements Room {
  got: { a: Ask; done: (x: Answer) => void }[] = []; drops = 0; closed = false; tried?: () => void;
  ask(a: Ask) { return new Promise<Answer>((done) => { this.got.push({ a, done }); }); }
  drop() { this.drops++; this.got = []; } close() { this.closed = true; this.got = []; }
  async say(x: Answer) { this.got.shift()!.done(x); await soon(); }
}
const ball = (n: string): Answer => ({ ok: true, plan: { text: n } as never });
const start = (o: Partial<Means> = {}) => { const rooms: Hand[] = []; let seed = 0, told = 0; const it = ahead({ room: () => { const h = new Hand(); rooms.push(h); return h; }, seed: () => ++seed, sparing: async () => false, hidden: () => false, changed: () => { told++; }, ...o }); return { it, rooms, told: () => told }; };

describe('one ball ahead', () => {
  it('begins when the page is idle, only one; a press shows it at once, and then the next is begun', async () => {
    const { it: a, rooms } = start(); a.settle('{}', false); await soon(); expect(rooms).toHaveLength(0);
    a.settle('{}', true); a.settle('{}', true); await soon(); expect(rooms).toHaveLength(1); expect(rooms[0].got).toHaveLength(1); expect(a.calm()).toBe(false);
    await rooms[0].say(ball('one')); expect(a.calm()).toBe(true); expect(rooms[0].got).toHaveLength(0); // (and no second one)
    expect(await a.next()).toEqual({ seed: 1, plan: { text: 'one' } });
    await soon(); expect(rooms).toHaveLength(1); expect(rooms[0].drops).toBe(0); expect(rooms[0].got.map((g) => g.a)).toEqual([{ kind: 'surprise', seed: 2, keep: {} }]);
  });
  it('a press while it is still being made waits for that very one', async () => {
    const { it: a, rooms } = start(); a.settle('{}', true); await soon(); const n = a.next(); await soon(); expect(rooms[0].got).toHaveLength(1); await rooms[0].say(ball('one')); expect(await n).toEqual({ seed: 1, plan: { text: 'one' } });
    const none = a.next(); await rooms[0].say({ ok: false, message: 'No ball could be made.' }); expect(await none).toBe('none');
  });
  it('a changed choice throws it away, also while somebody waits', async () => {
    const { it: a, rooms } = start(); a.settle('{}', true); await soon(); a.settle('{"idea":"star"}', true); expect(rooms[0].drops).toBe(1); await soon();
    expect(rooms[0].got[0].a).toEqual({ kind: 'surprise', seed: 2, keep: { idea: 'star' } }); await rooms[0].say(ball('star'));
    a.settle('{"idea":"web"}', false); expect(a.calm()).toBe(false); // ready, but no longer what is settled
    const n = a.next(); await soon(); expect(rooms[0].got[0].a).toMatchObject({ seed: 3, keep: { idea: 'web' } }); a.settle('{"idea":"net"}', false); expect(await n).toBe('stopped');
  });
  it('while somebody waits the drafts tried are counted, those of before the press too; and it can be stopped', async () => {
    const { it: a, rooms, told } = start(); a.settle('{}', true); await soon(); rooms[0].tried!(); const quiet = told(); rooms[0].tried!(); expect(told()).toBe(quiet); // (nobody waits: the page is not drawn anew for it)
    expect(a.tried()).toBe(0); const n = a.next(); expect(a.tried()).toBe(2); const then = told(); rooms[0].tried!(); expect(a.tried()).toBe(3); expect(told()).toBe(then + 1);
    a.stop(); expect(await n).toBe('stopped'); expect(rooms[0].drops).toBe(1); expect(a.tried()).toBe(0); await soon(); expect(rooms[0].got[0].a).toMatchObject({ seed: 2 });
    a.close(); expect(rooms[0].closed).toBe(true);
  });
  it('not for a page nobody looks at, nor on a device that is to be spared; a press works all the same', async () => {
    const away = start({ hidden: () => true }); away.it.settle('{}', true); await soon(); expect(away.rooms).toHaveLength(0);
    const low = start({ sparing: async () => true }); low.it.settle('{}', true); await soon(); expect(low.rooms).toHaveLength(0); expect(low.it.calm()).toBe(true);
    const n = low.it.next(); await low.rooms[0].say(ball('asked for')); expect(await n).toMatchObject({ plan: { text: 'asked for' } });
  });
  it('what a device tells about itself', async () => {
    const battery = (charging: boolean, level: number) => ({ getBattery: async () => ({ charging, level }) });
    expect([await sparing({}), await sparing({ connection: { saveData: true } }), await sparing({ connection: { saveData: false } }), await sparing(battery(false, 0.15)), await sparing(battery(true, 0.15)), await sparing(battery(false, 0.8)), await sparing({ getBattery: async () => { throw new Error('no'); } })]).toEqual([false, true, false, true, false, false, false]);
  });
});
