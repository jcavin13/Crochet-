/** Every different piece of the village, worked out in the background one after the other and remembered; shapes that take long are kept on the device. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { hash64 } from '@/app/frozen/key';
import type { PieceDesign } from '@/core/village';
import { idbKV, memoryKV, type KV } from '@/store/kv';
import { build, keyOf, type Answer, type Kept } from './build';
import type { Ask, Reply } from './village.worker';

let shelf: KV | null = null;
const store = () => (shelf ??= typeof indexedDB === 'undefined' ? memoryKV() : idbKV('crochet-village'));
/** Shapes kept on the device, the oldest go first; a new number when the solvers change. */
const KEEP = 60, SOLVER = 1;
type Stored = Kept & { v: number; at: number };
async function recall(key: string): Promise<Kept | undefined> { try { const s = await store().get<Stored>(`shape:${hash64(key)}`); return s?.v === SOLVER ? s : undefined; } catch { return undefined; } }
async function keep(key: string, k: Kept) {
  try { const all = await store().entries<Stored>(); for (const [id] of all.sort((a, b) => (b[1]?.at ?? 0) - (a[1]?.at ?? 0)).slice(KEEP - 1)) await store().del(id); await store().set(`shape:${hash64(key)}`, { ...k, v: SOLVER, at: Date.now() }); } catch { /* no room: it is worked out again next time */ }
}

/** One worker for the page; where there is none, the work is done here in small breaks. */
class Workshop {
  private worker: Worker | null = null; private next = 0; private waiting = new Map<number, { done: (r: Reply) => void; ask: Ask }>(); private line: Promise<unknown> = Promise.resolve();
  constructor() {
    try { this.worker = typeof Worker === 'undefined' ? null : new Worker(new URL('./village.worker.ts', import.meta.url), { type: 'module', name: 'village' }); } catch { /* no workers here */ }
    if (this.worker) {
      this.worker.onmessage = (e: MessageEvent<Reply>) => { const w = this.waiting.get(e.data.id); this.waiting.delete(e.data.id); w?.done(e.data); };
      this.worker.onerror = (e) => { e.preventDefault?.(); this.worker?.terminate(); this.worker = null; const lost = [...this.waiting.values()]; this.waiting.clear(); for (const w of lost) this.here(w.ask).then(w.done); };
    }
  }
  private here(a: Ask): Promise<Reply> { const p = this.line.then(() => new Promise<Reply>((done) => setTimeout(() => { let k: Kept | undefined; const answer = build(a.design, a.kept, (x) => { k = x; }); done({ id: a.id, answer, ...(k ? { keep: k } : {}) }); }, 10))); this.line = p; return p; }
  async make(design: PieceDesign): Promise<Answer> {
    const slow = design.what === 'animal' || design.what === 'text' || design.what === 'snowman', key = keyOf(design), kept = slow ? await recall(key) : undefined, ask: Ask = { id: this.next++, design, ...(kept ? { kept } : {}) };
    const r = await (this.worker ? new Promise<Reply>((done) => { this.waiting.set(ask.id, { done, ask }); this.worker!.postMessage(ask); }) : this.here(ask));
    if (r.keep) void keep(key, r.keep);
    return r.answer;
  }
  close() { this.worker?.terminate(); this.worker = null; this.waiting.clear(); }
}

/** Pieces worked out before, in this session. */
const known = new Map<string, Answer>(), MOST = 80;
export interface Workbench { /** by `keyOf` */ made: ReadonlyMap<string, Answer>; waiting: number }

/** Works out every design of the list that is not known yet. */
export function useBuilt(designs: readonly PieceDesign[]): Workbench {
  const [, turn] = useState(0), shop = useRef<Workshop | null>(null), busy = useRef(new Set<string>()), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; shop.current?.close(); shop.current = null; busy.current.clear(); }; }, []);
  const want = designs.map(keyOf), missing = want.filter((k, i) => !known.has(k) && want.indexOf(k) === i);
  const ask = useCallback((d: PieceDesign, key: string) => {
    busy.current.add(key); shop.current ??= new Workshop();
    void shop.current.make(d).then((a) => { if (!alive.current) return; busy.current.delete(key); known.delete(key); known.set(key, a); while (known.size > MOST) known.delete(known.keys().next().value!); turn((n) => n + 1); });
  }, []);
  useEffect(() => { designs.forEach((d, k) => { const key = want[k]; if (!known.has(key) && !busy.current.has(key)) ask(d, key); }); });
  return { made: known, waiting: missing.length };
}
