/** The ball for a design: the quick sketch at once, the ball tried on its balloon after it, the last one standing meanwhile. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ballText, CONSTRUCTIONS, formsOf, ideasOf, liesWell, ordersOf, WAYS, withChoice, type BallDesign, type BallKeep, type BallPlan } from '@/core/ball';
import { room, type Answer, type Room } from './work';

/** What decides a ball's stitches: the name, the colours and the number of the variation do not. */
export const keyOf = (d: BallDesign): string => { const { title: _t, color: _c, seed: _s, ...rest } = d; return JSON.stringify(Object.entries(rest).filter(([, v]) => v !== undefined && v !== false).sort(([a], [b]) => (a < b ? -1 : 1))); };
/** The same stitches under this name and in these colours. */
export const dressed = (p: BallPlan, d: BallDesign): BallPlan => { const q = { ...p, design: d }; return { ...q, text: ballText(q) }; };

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
      const p = await work.ask({ kind: 'plan', design: d }); if (!on) return;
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

  const raw = now?.plan ?? last, plan = useMemo(() => (raw ? dressed(raw, now?.plan ? design : { ...raw.design, title: design.title, color: design.color }) : null), [raw, now?.plan, design]);
  return { plan, stage: now?.plan ? now.stage! : 'last', busy: !now || (now.stage === 'sketch' && !now.error), ...(now?.error ? { error: now.error } : {}), near: wants && near?.key === key ? near.found : undefined };
}

/* ------------------------------------------------------------------ surprises, worked out ahead */

const AHEAD = 2;
export const newSeed = () => Math.floor(Math.random() * 1_000_000);
/**
 * "Surprise me" works ahead: while one ball is looked at, the next are made, so that pressing again shows one at once. What is
 * settled is part of it: another choice settled, and the ones ahead are made anew.
 */
export function useSurprises(keep: BallKeep, idle: boolean): { next: () => Promise<{ seed: number; plan: BallPlan } | null>; ready: number } {
  const work = useRef<Room | null>(null), kept = JSON.stringify(keep), ahead = useRef<{ kept: string; list: { seed: number; answer: Promise<Answer>; done?: Answer }[] }>({ kept: '', list: [] }), [ready, setReady] = useState(0);
  useEffect(() => () => { work.current?.close(); work.current = null; }, []);
  const fill = useCallback((n: number) => {
    const w = (work.current ??= room()), a = ahead.current;
    if (a.kept !== kept) { w.drop(); ahead.current = { kept, list: [] }; setReady(0); }
    const list = ahead.current.list;
    while (list.length < n) { const seed = newSeed(), one: (typeof list)[number] = { seed, answer: w.ask({ kind: 'surprise', seed, keep: JSON.parse(kept) as BallKeep }) }; list.push(one); void one.answer.then((x) => { one.done = x; setReady(ahead.current.list.filter((q) => q.done).length); }); }
  }, [kept]);
  // (not while the ball on the page is still being made: that one comes first)
  useEffect(() => { if (idle) fill(AHEAD); }, [idle, fill]);
  const next = useCallback(async () => {
    fill(1);
    const one = ahead.current.list.shift()!; setReady(ahead.current.list.filter((q) => q.done).length);
    const a = await one.answer; fill(AHEAD);
    if (!a.ok || !a.plan) return null;
    remember(a.plan); return { seed: one.seed, plan: a.plan };
  }, [fill]);
  return { next, ready };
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
