/** The animal for a design: worked out in the background, the last one standing meanwhile. Colours and the name change at once. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hash64 } from '@/app/frozen/key';
import { animalText, randomAnimal, ROLE_KEY, ROLES, type AnimalDesign, type AnimalKeep } from '@/core/animal';
import { bench, keyOf, TOO_MANY, type Answer, type Ask, type Made, type Reply } from './work';

/* ------------------------------------------------------------------ the workshop: one worker for the page */

export interface Workshop {
  /** The latest one asked for; the promise of an earlier one is never kept. `early`: its pattern, as soon as that is there. */
  make(d: AnimalDesign, early?: (m: Made) => void): Promise<Answer>;
  /** Later, when there is nothing else to do. */
  ahead(d: AnimalDesign): Promise<Answer>;
  forget(): void;
  close(): void;
}
const LOST = 'The animal could not be worked out in this browser. Reload the page and try again.';

/** `start` is for tests. */
export function workshop(start: () => Worker | null = () => (typeof Worker === 'undefined' ? null : new Worker(new URL('./animal.worker.ts', import.meta.url), { type: 'module', name: 'animals' }))): Workshop {
  let next = 0, waiting = new Map<number, (r: Reply) => void>(), worker: Worker | null = null;
  const got = (r: Reply) => { const f = waiting.get(r.id); if (!r.early) waiting.delete(r.id); f?.(r); };
  try { worker = start(); } catch { /* no workers here */ }
  let here = worker ? null : bench(got);
  if (worker) {
    worker.onmessage = (e: MessageEvent<Reply>) => got(e.data);
    // a worker that does not start at all: on the page itself instead, what was asked last first
    worker.onerror = (e) => { e.preventDefault?.(); worker?.terminate(); worker = null; const lost = [...waiting.values()]; waiting = new Map(); for (const f of lost) f({ id: -1, answer: { ok: false, message: LOST } }); here = bench(got); };
  }
  const send = (a: Ask, early?: (m: Made) => void) => new Promise<Answer>((done) => { waiting.set(a.id, (r) => { if (!r.early) done(r.answer); else if (r.answer.ok) early?.(r.answer.made); }); if (worker) worker.postMessage(a); else here!.ask(a); });
  return {
    make: (design, early) => send({ id: next++, design }, early), ahead: (design) => send({ id: next++, design, ahead: true }),
    forget: () => { if (worker) worker.postMessage('forget'); else here?.forget(); },
    close: () => { worker?.terminate(); worker = null; waiting = new Map(); here = here ?? bench(() => {}); here.forget(); },
  };
}

/* ------------------------------------------------------------------ what is on the page */

/** Animals worked out before, in this session: going back to one is instant. */
const known = new Map<string, Made>(), KEEP = 24;
const remember = (m: Made) => { known.delete(m.key); known.set(m.key, m); while (known.size > KEEP) known.delete(known.keys().next().value!); };

/** The same stitches under this name and in these colours. */
export function dressed(m: Made, d: AnimalDesign): Made {
  const design = { ...m.plan.design, title: d.title, colours: d.colours }, plan = { ...m.plan, design, text: '' };
  plan.text = animalText(plan);
  const hex = new Map(ROLES.map((r) => [ROLE_KEY[r], d.colours[r]]));
  return { ...m, plan, pattern: { ...m.pattern, notation: plan.text, meta: { ...m.pattern.meta, title: d.title, palette: (m.pattern.meta.palette ?? []).map((p) => ({ ...p, ...hex.get(p.key) })) } } };
}

/** Tells one animal from another by its rounds and its sewing, for the pictures to start from (scripts/animal-cards.mjs). */
export const markOf = (m: { plan: Pick<Made['plan'], 'text'> }): string => hash64(m.plan.text.split('\n').filter((l) => /^(Rnds? |sew |hold |[a-z]+ on )/.test(l)).join('\n'));

export interface Shown {
  /** The animal on the page, with its pattern; while another is worked out, the last one that came out. */
  made: Made | null;
  /** The last one put together in 3D, in the colours chosen now: its picture stays until the next is ready. */
  drawn: Made | null;
  /** `made` is the animal chosen, not the one before */
  current: boolean;
  /** the picture of the animal chosen is still being worked out */
  drawing: boolean;
  /** Another choice than the one before, but the same stitches: it is said, or the control seems not to work. */
  unchanged?: boolean;
  /** Why this design cannot be made. */
  error?: string;
}
const WAIT_MS = 90;

export function useAnimal(design: AnimalDesign): Shown & { shop: () => Workshop } {
  const key = keyOf(design), shop = useRef<Workshop | null>(null), first = useRef(true), latest = useRef(design); latest.current = design;
  const [at, setAt] = useState<{ key: string; made?: Made; error?: string } | null>(() => (known.has(key) ? { key, made: known.get(key)! } : null)), [last, setLast] = useState<Made | null>(at?.made ?? null), [seen, setSeen] = useState<Made | null>(at?.made ?? null);
  const [marks, setMarks] = useState<{ key: string; mark: string; same: boolean }>(() => ({ key: at?.key ?? '', mark: at?.made ? markOf(at.made) : '', same: false }));
  const get = useCallback(() => (shop.current ??= workshop()), []);
  useEffect(() => () => { shop.current?.close(); shop.current = null; }, []);
  useEffect(() => {
    let on = true;
    const show = (made: Made) => { setAt({ key, made }); setLast(made); setMarks((m) => (m.key === key ? m : { key, mark: markOf(made), same: m.mark === markOf(made) })); if (made.shape) setSeen(made); }, hit = known.get(key);
    if (hit) { remember(hit); show(hit); return; }
    // (the first one at once; after that a moment, for a slider that is still moving)
    const t = setTimeout(() => { void get().make(latest.current, (m) => { if (on) show(m); }).then((a) => { if (a.ok) remember(a.made); if (!on) return; if (a.ok) show(a.made); else setAt({ key, error: a.message }); }); }, first.current ? 0 : WAIT_MS);
    first.current = false;
    return () => { on = false; clearTimeout(t); };
  }, [key, get]);
  const now = at?.key === key ? at : null, raw = now?.made ?? last;
  // the animal before keeps its own design, in the colours chosen now (told by what they are: the same ones are not painted again)
  const inks = JSON.stringify(design.colours), made = useMemo(() => (raw ? dressed(raw, design) : null), [raw, design.title, inks]); // eslint-disable-line react-hooks/exhaustive-deps
  const unchanged = !!now?.made && marks.key === key && marks.same;
  const done = !!now?.made && (!!now.made.shape || now.made.plan.stitches > TOO_MANY);
  return { made, drawn: seen, current: !!now?.made, drawing: !now?.error && !done, ...(unchanged ? { unchanged } : {}), ...(now?.error ? { error: now.error } : {}), shop: get };
}

/* ------------------------------------------------------------------ surprises, worked out ahead */

export const newSeed = () => 1 + Math.floor(Math.random() * 999_999);
/** While one animal is looked at, the next is made ready, so that "Surprise me" shows one at once. */
export function useSurprise(keep: AnimalKeep, idle: boolean, shop: () => Workshop): () => { seed: number; design: AnimalDesign } {
  const kept = JSON.stringify(keep), ahead = useRef<{ kept: string; seed: number; design: AnimalDesign } | null>(null);
  useEffect(() => {
    if (!idle || ahead.current?.kept === kept) return;
    const seed = newSeed(), design = randomAnimal(seed, JSON.parse(kept) as AnimalKeep);
    shop().forget(); ahead.current = { kept, seed, design };
    if (!known.has(keyOf(design))) void shop().ahead(design).then((a) => { if (a.ok) remember(a.made); });
  });
  return useCallback(() => {
    const a = ahead.current; ahead.current = null;
    if (a?.kept === kept) return a;
    const seed = newSeed(); return { seed, design: randomAnimal(seed, JSON.parse(kept) as AnimalKeep) };
  }, [kept]);
}
