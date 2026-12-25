/** The piece for a design: worked out in the background, the last one standing meanwhile. Colours and the name change at once. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { planMaths, type MathDesign } from '@/core/maths';
import { bench, keyOf, type Ask, type Made, type Reply } from './work';

const LOST = 'The piece could not be worked out in this browser. Reload the page and try again.';
export interface Workshop { ask(d: MathDesign, told: (r: Reply) => void): void; close(): void }
export function workshop(start: () => Worker | null = () => (typeof Worker === 'undefined' ? null : new Worker(new URL('./maths.worker.ts', import.meta.url), { type: 'module', name: 'maths' }))): Workshop {
  let next = 0, now: { id: number; told: (r: Reply) => void } | null = null, worker: Worker | null = null; const got = (r: Reply) => { if (now && r.id === now.id) now.told(r); };
  try { worker = start(); } catch { /* no workers here */ }
  let here = worker ? null : bench(got);
  if (worker) { worker.onmessage = (e: MessageEvent<Reply>) => got(e.data); worker.onerror = (e) => { e.preventDefault?.(); worker?.terminate(); worker = null; here = bench(got); now?.told({ id: now.id, answer: { ok: false, message: LOST } }); }; }
  return { ask(design, told) { const a: Ask = { id: next++, design }; now = { id: a.id, told }; if (worker) worker.postMessage(a); else here!.ask(a); }, close() { now = null; worker?.terminate(); worker = null; here ??= bench(() => {}); } };
}

const known = new Map<string, Made>(), KEEP = 12;
const remember = (m: Made) => { known.delete(m.key); known.set(m.key, m); while (known.size > KEEP) known.delete(known.keys().next().value!); };
/** The same stitches under this name and in these colours. */
export function dressed(m: Made, d: MathDesign): Made {
  const plan = planMaths({ ...m.plan.design, title: d.title, colours: d.colours }), hex = new Map(plan.yarns.map((y) => [y.key, { name: y.name, hex: y.hex }]));
  return { ...m, plan: { ...m.plan, design: plan.design, title: plan.title, text: plan.text, yarns: plan.yarns }, pattern: { ...m.pattern, notation: plan.text, meta: { ...m.pattern.meta, title: plan.title, source: `${m.pattern.meta.source ?? ''}`, palette: (m.pattern.meta.palette ?? []).map((p) => ({ ...p, ...hex.get(p.key) })) } } };
}
export interface Shown { /** the piece chosen, or while it is worked out the one before */ made: Made | null; /** the last one with a shape */ drawn: Made | null; /** `made` is the piece chosen */ current: boolean; drawing: boolean; share: number; error?: string }
export function useMaths(design: MathDesign): Shown {
  const key = keyOf(design), shop = useRef<Workshop | null>(null), first = useRef(true), latest = useRef(design); latest.current = design;
  const [at, setAt] = useState<{ key: string; made?: Made; error?: string } | null>(() => (known.has(key) ? { key, made: known.get(key)! } : null)), [last, setLast] = useState<Made | null>(at?.made ?? null), [seen, setSeen] = useState<Made | null>(at?.made ?? null), [share, setShare] = useState(0);
  useEffect(() => () => { shop.current?.close(); shop.current = null; }, []);
  useEffect(() => {
    let on = true; const show = (m: Made) => { setAt({ key, made: m }); setLast(m); if (m.shape) setSeen(m); }, hit = known.get(key); setShare(0);
    if (hit) { remember(hit); show(hit); return; }
    const t = setTimeout(() => (shop.current ??= workshop()).ask(latest.current, (r) => {
      if (!on) return; if (r.early) show(r.early); if (r.share !== undefined) setShare(r.share);
      if (r.answer?.ok) { remember(r.answer.made); show(r.answer.made); } else if (r.answer) setAt({ key, error: r.answer.message });
    }), first.current ? 0 : 90);
    first.current = false; return () => { on = false; clearTimeout(t); };
  }, [key]);
  const now = at?.key === key ? at : null, raw = now?.made ?? last, made = useMemo(() => (raw ? dressed(raw, design) : null), [raw, design.title, design.colours]); // eslint-disable-line react-hooks/exhaustive-deps
  const drawn = useMemo(() => (seen ? dressed(seen, design) : null), [seen, design.colours]); // eslint-disable-line react-hooks/exhaustive-deps
  return { made, drawn, current: !!now?.made, drawing: !now?.error && !now?.made?.shape, share, ...(now?.error ? { error: now.error } : {}) };
}
