/** The design on the page: the quick sketch at once, the one tried on its form after it, the last one standing meanwhile. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { certainForm, dressForm, edgesFor, formLiesWell, ideasFor, LOOK_FOR, nameWord, ordersFor, takesSecond, tooLarge, VARIANTS, withForm, type FormDesign, type FormKeep, type FormPlan } from '@/core/form';
import { newSeed, useDrawn } from '@/features/balls/useBall';
import { keyOf } from './state';
import { room, type Room } from './work';

/** The same stitches under this name and in these colours. */
export const dressed = (p: FormPlan, d: FormDesign): FormPlan => { const design = { ...p.design, title: d.title, color: d.color, ...(p.design.second && d.second ? { second: d.second } : {}), ...(d.seed === undefined ? {} : { seed: d.seed }) }; return { ...p, design, text: dressForm(p.text, design) }; };

/** Worked out before, in this session: going back to one is instant. */
const known = new Map<string, FormPlan>(), KEEP = 60;
const remember = (p: FormPlan) => { const k = keyOf(p.design); known.delete(k); known.set(k, p); while (known.size > KEEP) known.delete(known.keys().next().value!); };
/** Choices that can or cannot be made, by design. */
const possible = new Map<string, boolean>();

export interface Shown {
  /** What is on the page. While another is worked out: its sketch, or the last one that worked. */
  plan: FormPlan | null;
  /** 'tried': on its form; 'sketch': with the pencil only; 'last': still the one before. */
  stage: 'tried' | 'sketch' | 'last';
  busy: boolean;
  /** Drafts tried on so far for the one that is being worked out. */
  tried: number;
  /** The person has given up waiting for it. */
  stopped?: boolean;
  /** Why this design cannot be made. */
  error?: string;
}
/** `sure`: not the nearest, but one that is known to lie well. */
export type Near = 'looking' | { design: FormDesign; sure?: boolean } | null;
/** What there is to offer when the search has come to nothing. */
const instead = (d: FormDesign): Near => { const c = certainForm(d); return c && { design: c, sure: true }; };
const WAIT_MS = 220;

export function useForm(design: FormDesign): Shown & { near: Near | undefined; /** gives up the work in hand; what is on the page stays as it is */ stop: () => void; stopped: boolean; resume: () => void } {
  const key = keyOf(design), front = useRef<Room | null>(null), aside = useRef<Room | null>(null), first = useRef(true);
  const [at, setAt] = useState<{ key: string; plan?: FormPlan; stage?: 'tried' | 'sketch'; error?: string } | null>(() => (known.has(key) ? { key, plan: known.get(key)!, stage: 'tried' } : null));
  const [last, setLast] = useState<FormPlan | null>(null), [near, setNear] = useState<{ key: string; found: Near } | null>(null), [count, setCount] = useState(0), [stopped, setStopped] = useState<string | null>(null), [turn, setTurn] = useState(0);
  const latest = useRef(design), began = useRef(0); latest.current = design;
  useEffect(() => () => { front.current?.close(); aside.current?.close(); front.current = aside.current = null; }, []);
  useEffect(() => {
    const work = (front.current ??= room()), hit = known.get(key);
    work.drop(); aside.current?.drop(); setCount(0); setStopped(null);
    if (hit) { setAt({ key, plan: hit, stage: 'tried' }); setLast(hit); return; }
    let on = true; work.tried = () => { if (on) setCount((n) => n + 1); };
    const go = async () => {
      began.current = performance.now();
      const d = latest.current, s = await work.ask({ kind: 'sketch', design: d }); if (!on) return;
      if (!s.ok) { setAt({ key, error: s.message }); return; }
      if (s.plan) { setAt({ key, plan: s.plan, stage: 'sketch' }); setLast(s.plan); }
      const p = await work.ask({ kind: 'plan', design: d }); if (!on) return;
      if (!p.ok) { setAt((x) => ({ key, plan: x?.key === key ? x.plan : undefined, stage: 'sketch', error: p.message })); return; }
      if (p.plan) { remember(p.plan); setAt({ key, plan: p.plan, stage: 'tried' }); setLast(p.plan); }
    };
    // (the first at once; after that a moment, for a slider that is still moving)
    const t = setTimeout(() => void go(), first.current ? 0 : WAIT_MS); first.current = false;
    return () => { on = false; clearTimeout(t); };
  }, [key, turn]);

  const now = at?.key === key ? at : null, tried = now?.stage === 'tried' ? now.plan : undefined;
  // one that lies badly, or cannot be made: look for the nearest that lies well
  const wants = !!now && (!!now.error || (!!tried && !formLiesWell(tried)));
  useEffect(() => {
    if (!wants) return;
    let on = true; const work = (aside.current ??= room());
    setNear({ key, found: 'looking' }); setCount(0); work.tried = () => { if (on) setCount((n) => n + 1); };
    // (what is left of the time for a design that does not lie well, and always enough for a few drafts)
    const d = latest.current, within = Math.max(8, LOOK_FOR - (performance.now() - began.current) / 1000);
    void work.ask({ kind: 'near', design: d, within }).then((a) => { if (!on) return; if (a.ok && a.plan) remember(a.plan); setNear({ key, found: a.ok && a.plan ? a.plan : instead(d) }); });
    return () => { on = false; work.drop(); };
  }, [key, wants]);
  const stop = useCallback(() => { front.current?.drop(); aside.current?.drop(); setStopped(key); setNear((n) => (n?.found === 'looking' ? { ...n, found: instead(latest.current) } : n)); }, [key]), resume = useCallback(() => setTurn((n) => n + 1), []);

  const raw = now?.plan ?? last, plan = useMemo(() => (raw ? dressed(raw, now?.plan ? design : { ...raw.design, title: design.title, color: design.color, second: design.second }) : null), [raw, now?.plan, design]), halted = stopped === key;
  return { plan, stage: now?.plan ? now.stage! : 'last', busy: !halted && (!now || (now.stage === 'sketch' && !now.error)), tried: count, stop, stopped: halted, resume, ...(now?.error ? { error: now.error } : {}), near: wants && near?.key === key ? near.found : undefined };
}

/** Numbers whose names begin with a word that the last ones do not have: no two in a row are called the same. */
const lately: string[] = [];
export function freshSeed(make: () => number = newSeed): number {
  let s = make(); for (let k = 0; k < 40 && lately.includes(nameWord(s)); k++) s = make();
  lately.push(nameWord(s)); if (lately.length > 12) lately.shift(); return s;
}
/** The next surprise, worked out while this one is looked at (features/balls/ahead.ts). */
const seed = () => freshSeed();
export const useSurprises = (keep: FormKeep, idle: boolean) => useDrawn<FormPlan, FormKeep>(room, remember, keep, idle, seed);

/** The other choices next to a design, each a change of one thing: what the page offers beside it. */
export const besides = (d: FormDesign): FormDesign[] => [
  ...ordersFor(d.shape, d.idea, d).map((order) => withForm(d, { order })), ...(VARIANTS[d.idea] ?? []).map((_, form) => withForm(d, { form })), ...edgesFor(d).map((edge) => withForm(d, { edge })), ...ideasFor(d.shape).map((idea) => withForm(d, { idea })),
].map((x) => (takesSecond(x) ? x : { ...x, second: undefined }));
/** Which of the choices beside this design cannot be made in this size: found out one after the other while nothing else is to do. */
export function useBarred(design: FormDesign, idle: boolean): (d: FormDesign) => boolean {
  const work = useRef<Room | null>(null), [, tell] = useState(0), key = keyOf(design), latest = useRef(design); latest.current = design;
  useEffect(() => () => { work.current?.close(); work.current = null; }, []);
  useEffect(() => {
    if (!idle) return;
    let on = true; const w = (work.current ??= room());
    const go = async () => { for (const d of besides(latest.current)) { const k = keyOf(d); if (tooLarge(d) || possible.has(k) || known.has(k)) continue; const a = await w.ask({ kind: 'can', design: d }); if (!on) return; if (a.ok) { possible.set(k, a.can !== false); if (a.can === false) tell((n) => n + 1); } } };
    const t = setTimeout(() => void go(), 400);
    return () => { on = false; clearTimeout(t); w.drop(); };
  }, [key, idle]);
  return useCallback((d: FormDesign) => tooLarge(d) || possible.get(keyOf(d)) === false, []);
}

/** Quick drawings of designs that have no photograph yet, one after the other, once the page is idle. */
export function useSketches(designs: readonly { id: string; design: FormDesign }[], idle: boolean): ReadonlyMap<string, FormPlan> {
  const work = useRef<Room | null>(null), [made, setMade] = useState<ReadonlyMap<string, FormPlan>>(new Map()), have = useRef(made), ids = designs.map((d) => d.id).join(' ');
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
