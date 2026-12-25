/** What the worker makes of the wish on the page; the last one stays until the next is there. Names and colours change at once. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { anyText, inksOf, type Making } from '@/core/anything';
import { ROLE_KEY } from '@/core/animal';
import { bench, keyOf, type Made, type Mesh, type Order, type Reply, type Wish } from './work';

const ROLES = ['main', 'light', 'dark', 'accent', 'blush'] as const;
/** The letter of the n-th colour in the pattern. */
export const keyOfColour = (n: number) => ROLE_KEY[ROLES[n]];

export const alikeInked = (m: Made, making: Making) => m.plan.making.colours.length === making.colours.length && !!m.plan.making.icing === !!making.icing;
export function dressed(m: Made, making: Making): Made {
  // (another number of colours is another pattern: this one keeps its own until that is there)
  if (!alikeInked(m, making)) return m;
  const inks = inksOf(making), plan = { ...m.plan, making: { ...m.plan.making, title: making.title, colours: making.colours, ...(making.icing ? { icing: making.icing } : {}) }, text: '' };
  plan.text = anyText(plan);
  return { ...m, plan, pattern: { ...m.pattern, notation: plan.text, meta: { ...m.pattern.meta, title: making.title, palette: (m.pattern.meta.palette ?? []).map((p) => { const c = inks[ROLES.findIndex((r) => ROLE_KEY[r] === p.key)]; return c ? { ...p, ...c } : p; }) } } };
}

export interface Shown { /** the pattern on the page */ made: Made | null; /** the last one put together in 3D */ drawn: Made | null; current: boolean; busy: boolean; /** what is being done */ say?: string; error?: string; /** the model as it is understood */ seen: Mesh | null }
const WAIT = 220;

export function useAnything(wish: Wish | null, making: Making) {
  const key = wish ? keyOf({ wish, making }) : '', order = useRef<((o: Order) => void) | null>(null), worker = useRef<Worker | null>(null), next = useRef(0), now = useRef({ key, wish, making }), take = useRef<(r: Reply) => void>(() => {});
  now.current = { key, wish, making };
  const [at, setAt] = useState<{ key: string; made?: Made; done?: boolean; error?: string; say?: string }>({ key: '' }), [last, setLast] = useState<Made | null>(null), [drawn, setDrawn] = useState<Made | null>(null), [seen, setSeen] = useState<Mesh | null>(null), [file, setFile] = useState<{ up?: 'y' | 'z'; error?: string } | null>(null);
  const asked = useRef<{ id: number; key: string }>({ id: -2, key: '' });
  take.current = (r) => {
    if (r.id === -1) { setFile('error' in r ? { error: r.error } : 'say' in r ? { up: r.say as 'y' | 'z' } : null); return; }
    if (r.id !== asked.current.id) return;
    const k = asked.current.key;
    if ('say' in r) setAt((a) => ({ ...(a.key === k ? a : {}), key: k, say: r.say }));
    else if ('seen' in r) setSeen(r.seen);
    else if ('error' in r) setAt({ key: k, error: r.error });
    else { setAt({ key: k, made: r.made, done: r.done }); setLast(r.made); if (r.made.shape) setDrawn(r.made); }
  };
  const send = useCallback((o: Order) => {
    if (!order.current) {
      const here = () => { const b = bench((r) => take.current(r)); order.current = b; return b; };
      try {
        const w = worker.current = new Worker(new URL('./anything.worker.ts', import.meta.url), { type: 'module', name: 'anything' });
        w.onmessage = (e: MessageEvent<Reply>) => take.current(e.data);
        // (no workers here: on the page itself, in small steps)
        w.onerror = (e) => { e.preventDefault?.(); w.terminate(); worker.current = null; const b = here(), n = now.current; if (n.wish) b({ id: asked.current.id, wish: n.wish, making: n.making }); };
        order.current = (x) => w.postMessage(x);
      } catch { here(); }
    }
    order.current!(o);
  }, []);
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; order.current = null; }, []);
  const first = useRef(true);
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => { const n = now.current; if (!n.wish) return; asked.current = { id: next.current++, key: n.key }; setAt((a) => ({ key: n.key, ...(a.key === n.key ? a : {}), error: undefined })); send({ id: asked.current.id, wish: n.wish, making: n.making }); }, first.current ? 0 : WAIT);
    first.current = false;
    return () => clearTimeout(t);
  }, [key, send]);
  const mine = at.key === key ? at : null, raw = mine?.made ?? last, looks = JSON.stringify([making.title, making.colours, making.icing]);
  const made = useMemo(() => (raw ? dressed(raw, making) : null), [raw, looks]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown: Shown = { made: key ? made : null, drawn: key ? drawn : null, current: !!mine?.made, busy: !!key && !mine?.error && !mine?.done, ...(mine?.say && !mine.made ? { say: mine.say } : {}), ...(mine?.error ? { error: mine.error } : {}), seen };
  return { shown, file, open: useCallback((id: string, f: File) => { setFile(null); setSeen(null); void f.arrayBuffer().then((data) => send({ file: id, name: f.name, data }), () => setFile({ error: 'This file could not be read.' })); }, [send]) };
}
