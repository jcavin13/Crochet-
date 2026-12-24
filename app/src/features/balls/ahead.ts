/**
 * "Surprise me" works ahead: while one ball is looked at, the next one is made with what is settled, so that a press shows it at once. One,
 * never more. When something else is settled it is thrown away, and so is one that somebody is waiting for: it would undo what was just chosen.
 * (One worker: a second one looking at the next draws meanwhile would save a tenth of a second on average, as four first draws in five are good.)
 * The other shapes (features/ornaments) are drawn ahead in the same way: `P` is what is worked out, `K` what is kept.
 */
import type { BallKeep, BallPlan } from '@/core/ball';

export type NextOf<P> = { seed: number; plan: P } | 'none' | 'stopped';
export type Next = NextOf<BallPlan>;
type Drawn<P> = { ok: true; plan: P | null } | { ok: false; message: string };
/** The worker, as far as it is needed here. */
export interface Drawer<P, K> { ask(a: { kind: 'surprise'; seed: number; keep: K }): Promise<Drawn<P>>; drop(): void; close(): void; tried?: () => void }
export interface AheadOf<P> {
  /** What is settled (as text), and whether the page has nothing else to do. */
  settle(kept: string, idle: boolean): void;
  /** The next ball: at once when it is ready. 'none': there is none with these choices. */
  next(): Promise<NextOf<P>>;
  /** Gives up the one that is being waited for. */
  stop(): void;
  close(): void;
  /** Drafts tried so far for the one that is being waited for. */
  tried(): number;
  /** Nothing is being worked out ahead: the next one is ready, or the device is spared. */
  calm(): boolean;
}
export type Ahead = AheadOf<BallPlan>;
export interface MeansOf<P, K> {
  room: () => Drawer<P, K>;
  seed: () => number;
  /** Whether the device is to be spared work nobody has asked for. */
  sparing: () => Promise<boolean>;
  hidden: () => boolean;
  /** `tried` or `calm` has changed. */
  changed: () => void;
}

export type Means = MeansOf<BallPlan, BallKeep>;

export function ahead<P, K>(m: MeansOf<P, K>): AheadOf<P> {
  type One = { kept: string; seed: number; /** null: given up */ answer: Promise<Drawn<P> | null>; giveUp: () => void; done: boolean; count: number };
  let now: One | null = null, awaited: One | null = null, work: Drawer<P, K> | null = null, kept = '{}', idle = false, spared = false;
  const begin = (): One => {
    const w = (work ??= m.room()), seed = m.seed(); let giveUp!: () => void;
    const given = new Promise<null>((r) => { giveUp = () => { if (!one.done) w.drop(); r(null); }; });
    const one: One = { kept, seed, answer: Promise.race([w.ask({ kind: 'surprise', seed, keep: JSON.parse(kept) as K }), given]), giveUp, done: false, count: 0 };
    w.tried = () => { one.count++; if (awaited === one) m.changed(); };
    now = one; spared = false;
    void one.answer.then(() => { one.done = true; m.changed(); });
    return one;
  };
  const drop = () => { now?.giveUp(); now = null; };
  const look = () => {
    if (now && now.kept !== kept) drop();
    // (one; not while the ball on the page is still being made, that one comes first; and not for a page nobody looks at)
    void m.sparing().then((spare) => { if (!idle || now || m.hidden()) return; if (spare) spared = true; else begin(); m.changed(); });
  };
  return {
    settle: (k, i) => { kept = k; idle = i; look(); },
    next: async () => {
      if (now && now.kept !== kept) drop();
      const one = now ?? begin();
      if (!one.done) { awaited = one; m.changed(); }
      const a = await one.answer;
      if (awaited === one) awaited = null;
      if (now === one) now = null;
      look();
      return !a ? 'stopped' : a.ok && a.plan ? { seed: one.seed, plan: a.plan } : 'none';
    },
    stop: () => awaited?.giveUp(),
    close: () => { idle = false; drop(); work?.close(); work = null; },
    tried: () => awaited?.count ?? 0,
    calm: () => spared || !!now?.done,
  };
}

type Device = { connection?: { saveData?: boolean }; getBattery?: () => Promise<{ charging: boolean; level: number }> };
/** Whether the device saves data, or its battery is low and not being charged. Where it does not tell, no. */
export async function sparing(n: Device = typeof navigator === 'undefined' ? {} : (navigator as Device)): Promise<boolean> {
  if (n.connection?.saveData) return true;
  try { const b = await n.getBattery?.(); return !!b && !b.charging && b.level <= 0.2; } catch { return false; }
}
