/** The ball for a design: the quick sketch at once, the ball tried on its balloon after it, the last one standing meanwhile. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CONSTRUCTIONS, dressText, formsOf, ideasOf, liesWell, ordersOf, WAYS, withChoice, type BallDesign, type BallKeep, type BallPlan } from '@/core/ball';
import { ahead, sparing, type AheadOf, type Drawer, type NextOf } from './ahead';
import { frozenTextOf } from './frozen';
import { keyOf } from './key';
import { THREADS } from './threads';
import { room, type Room } from './work';

/** The same stitches under this name and in these colours. */
export const dressed = (p: BallPlan, d: BallDesign): BallPlan => ({ ...p, design: d, text: dressText(p.text, d) });

/** Balls worked out before, in this session: going back to one is instant. */
const known = new Map<string, BallPlan>(), KEEP = 60;
const remember = (p: BallPlan) => { const k = keyOf(p.design); known.delete(k); known.set(k, p); while (known.size > KEEP) known.delete(known.keys().next().value!); };
/** Choices that can or cannot be made, by design. */
const possible = new Map<string, boolean>();

export interface Shown {
  /** The ball on the page. While another is worked out: its sketch, or the last ball that worked. */
  plan: BallPlan | null;
  /** 'tried': on its balloon; 'sketch': with the pencil only; 'last': still the ball before. */
  stage: 'tried' | 'sketch' | 'last';
  busy: boolean;
  /** Why this design cannot be made. */
  error?: string;
}
export type Near = 'looking' | BallPlan | null;

const WAIT_MS = 220;

export function useBall(design: BallDesign): Shown & { near: Near | undefined } {
  const key = keyOf(design), front = useRef<Room | null>(null), aside = useRef<Room | null>(null), first = useRef(true);
  const [at, setAt] = useState<{ key: string; plan?: BallPlan; stage?: 'tried' | 'sketch'; error?: string } | null>(() => (known.has(key) ? { key, plan: known.get(key)!, stage: 'tried' } : null));
  const [last, setLast] = useState<BallPlan | null>(null), [near, setNear] = useState<{ key: string; found: Near } | null>(null);
  const latest = useRef(design); latest.current = design;
  useEffect(() => () => { front.current?.close(); aside.current?.close(); front.current = aside.current = null; }, []);
  useEffect(() => {
    const work = (front.current ??= room()), hit = known.get(key);
    work.drop(); aside.current?.drop();
    if (hit) { setAt({ key, plan: hit, stage: 'tried' }); setLast(hit); return; }
    let on = true;
    const go = async () => {
      const d = latest.current, s = await work.ask({ kind: 'sketch', design: d }); if (!on) return;
      if (!s.ok) { setAt({ key, error: s.message }); return; }
      if (s.plan) { setAt({ key, plan: s.plan, stage: 'sketch' }); setLast(s.plan); }
      const own = frozenTextOf(d), p = await work.ask(own ? { kind: 'text', design: d, text: own } : { kind: 'plan', design: d }); if (!on) return;
      if (!p.ok) { setAt((x) => ({ key, plan: x?.key === key ? x.plan : undefined, stage: 'sketch', error: p.message })); return; }
      if (p.plan) { remember(p.plan); setAt({ key, plan: p.plan, stage: 'tried' }); setLast(p.plan); }
    };
    // (the first ball at once; after that a moment, for a slider that is still moving)
    const t = setTimeout(() => void go(), first.current ? 0 : WAIT_MS); first.current = false;
    return () => { on = false; clearTimeout(t); };
  }, [key]);

  const now = at?.key === key ? at : null, tried = now?.stage === 'tried' ? now.plan : undefined;
  // a ball that lies badly, or cannot be made: look for the nearest that lies well
  const wants = !!now && (!!now.error || (!!tried && !liesWell(tried)));
  useEffect(() => {
    if (!wants) return;
    let on = true; const work = (aside.current ??= room());
    setNear({ key, found: 'looking' });
    void work.ask({ kind: 'near', design: latest.current }).then((a) => { if (!on) return; if (a.ok && a.plan) remember(a.plan); setNear({ key, found: a.ok ? a.plan : null }); });
    return () => { on = false; work.drop(); };
  }, [key, wants]);

  const raw = now?.plan ?? last, plan = useMemo(() => (raw ? dressed(raw, now?.plan ? design : { ...raw.design, title: design.title, ...Object.fromEntries(THREADS.flatMap((t) => (raw.design[t.key] && design[t.key] ? [[t.key, design[t.key]]] : []))) }) : null), [raw, now?.plan, design]);
  return { plan, stage: now?.plan ? now.stage! : 'last', busy: !now || (now.stage === 'sketch' && !now.error), ...(now?.error ? { error: now.error } : {}), near: wants && near?.key === key ? near.found : undefined };
}

/* ------------------------------------------------------------------ the next surprise, worked out ahead */

export { keyOf };
export const newSeed = () => Math.floor(Math.random() * 1_000_000);

/** The next surprise, worked out while this one is looked at (ahead.ts). `keep`: what is settled; `idle`: the ball on the page is done. */
export const useSurprises = (keep: BallKeep, idle: boolean) => useDrawn<BallPlan, BallKeep>(room, remember, keep, idle);
/** The same for anything that is drawn: `room`, `remember` and `seed` must stay the same from one call to the next. */
export function useDrawn<P, K>(room: () => Drawer<P, K>, remember: (p: P) => void, keep: K, idle: boolean, seed: () => number = newSeed): { next: () => Promise<NextOf<P>>; stop: () => void; tried: number; calm: boolean } {
  const kept = JSON.stringify(keep), it = useRef<AheadOf<P> | null>(null), [, tell] = useState(0);
  const get = useCallback(() => (it.current ??= ahead<P, K>({ room, seed, sparing, hidden: () => document.visibilityState === 'hidden', changed: () => tell((n) => n + 1) })), [room, seed]);
  useEffect(() => () => { it.current?.close(); it.current = null; }, []);
  useEffect(() => {
    const look = () => get().settle(kept, idle);
    look(); document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [kept, idle, get]);
  const next = useCallback(async () => { const got = await get().next(); if (typeof got !== 'string') remember(got.plan); return got; }, [get, remember]), stop = useCallback(() => it.current?.stop(), []);
  return { next, stop, tried: it.current?.tried() ?? 0, calm: it.current?.calm() ?? false };
}

/* ------------------------------------------------------------------ what can be made */

/** The other choices next to a design, each a change of one thing: what the page offers beside it. */
export const besides = (d: BallDesign): BallDesign[] => [
  ...ordersOf(d.idea, d.construction).map((order) => withChoice(d, { order })), ...formsOf(d.idea).map((_, form) => withChoice(d, { form })),
  ...WAYS[d.idea].map((construction) => withChoice(d, { construction })), ...ideasOf(d.construction).map((idea) => withChoice(d, { idea })), ...CONSTRUCTIONS.map((construction) => withChoice(d, { construction })),
];
/** Which of the choices beside this design cannot be made in this size: found out one after the other while nothing else is to do. */
export function useBarred(design: BallDesign, idle: boolean): (d: BallDesign) => boolean {
  const work = useRef<Room | null>(null), [, tell] = useState(0), key = keyOf(design), latest = useRef(design); latest.current = design;
  useEffect(() => () => { work.current?.close(); work.current = null; }, []);
  useEffect(() => {
    if (!idle) return;
    let on = true; const w = (work.current ??= room());
    const go = async () => { for (const d of besides(latest.current)) { const k = keyOf(d); if (possible.has(k) || known.has(k)) continue; const a = await w.ask({ kind: 'can', design: d }); if (!on) return; if (a.ok) { possible.set(k, a.can !== false); if (a.can === false) tell((n) => n + 1); } } };
    const t = setTimeout(() => void go(), 400);
    return () => { on = false; clearTimeout(t); w.drop(); };
  }, [key, idle]);
  return useCallback((d: BallDesign) => possible.get(keyOf(d)) === false, []);
}

/* ------------------------------------------------------------------ pictures of designs that have no photograph yet */

/** Quick drawings of designs, one after the other, once the page is idle. */
export function useSketches(designs: readonly { id: string; design: BallDesign }[], idle: boolean): ReadonlyMap<string, BallPlan> {
  const work = useRef<Room | null>(null), [made, setMade] = useState<ReadonlyMap<string, BallPlan>>(new Map()), have = useRef(made), ids = designs.map((d) => d.id).join(' ');
  have.current = made;
  useEffect(() => () => { work.current?.close(); work.current = null; }, []);
  useEffect(() => {
    if (!idle) return;
    let on = true;
    void (async () => { for (const { id, design } of designs) { if (have.current.has(id)) continue; const a = await (work.current ??= room()).ask({ kind: 'sketch', design }); if (!on) return; if (a.ok && a.plan) { const p = a.plan; setMade((m) => new Map(m).set(id, p)); } } })();
    return () => { on = false; work.current?.drop(); };
  }, [ids, idle]); // eslint-disable-line react-hooks/exhaustive-deps
  return made;
}
