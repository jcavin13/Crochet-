/** The litter on the page, one baby after the other, and portraits of parents and ancestors, from the worker. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ROLE_KEY, ROLES } from '@/core/animal';
import { LITTER } from '@/core/breed';
import { pictureOf } from '@/features/animals/pictures';
import type { Species } from '@/core/animal';
import { svgUrl } from './lace';
import { paintAnimal, type Pen } from './paint';
import type { Pair } from './state';
import { nursery, type Ask, type Kin, type Owned, type Reply, type Seen } from './work';

/** Somebody with a picture. */
export interface Face { seen: Seen; pic: string }
const faces = new Map<string, Face>(), KEEP = 160;
const keep = (id: string, f: Face) => { faces.delete(id); faces.set(id, f); while (faces.size > KEEP) faces.delete(faces.keys().next().value!); };
export const faceOf = (id: string): Face | undefined => faces.get(id);

const SIZE = 420;
function pictureFor(seen: Seen): string {
  if (seen.of === 'doilies') return svgUrl(seen.svg);
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d'); if (!g) return '';
  paintAnimal(g as Pen, SIZE, seen.made.pattern, seen.made.shape!, new Map(ROLES.map((r) => [ROLE_KEY[r], seen.design.colours[r].hex])));
  return c.toDataURL('image/webp', 0.85);
}
/** Without the stitches, which the picture has used up: what is kept of twelve litters is a few hundred kilobytes. */
const light = (seen: Seen): Seen => (seen.of === 'animals' ? { ...seen, made: { ...seen.made, shape: null } } : seen);

type Got = (r: Reply) => void;
interface Room { ask(q: Ask, got: Got): void; close(): void }
function room(): Room {
  const waiting = new Map<number, Got>(), hear = (r: Reply) => { const f = waiting.get(r.job); if (!('seen' in r) || r.at === undefined) waiting.delete(r.job); f?.(r); };
  let worker: Worker | null = null, here: ReturnType<typeof nursery> | null = null; const asked = new Map<number, Ask>();
  try { worker = typeof Worker === 'undefined' ? null : new Worker(new URL('./breed.worker.ts', import.meta.url), { type: 'module', name: 'litters' }); } catch { /* no workers here */ }
  if (worker) {
    worker.onmessage = (e: MessageEvent<Reply>) => hear(e.data);
    // a worker that does not start at all: on the page itself, in small steps
    worker.onerror = (e) => { e.preventDefault?.(); worker?.terminate(); worker = null; here = nursery(hear); for (const [job, q] of asked) if (waiting.has(job)) here.ask(q); };
  } else here = nursery(hear);
  return { ask(q, got) { waiting.set(q.job, got); asked.set(q.job, q); if (asked.size > 40) asked.delete(asked.keys().next().value!); if (worker) worker.postMessage(q); else here!.ask(q); }, close() { worker?.terminate(); worker = null; waiting.clear(); } };
}
let jobs = 0;

export interface Litter { babies: (Face | null)[]; done: boolean; error?: string }
const EMPTY = (): Litter => ({ babies: Array(LITTER).fill(null), done: false });

export function useNursery(of: Kin, pair: Pair, own: Owned): { litter: Litter; face: (id: string) => Face | undefined; want: (id: string) => void } {
  const shop = useRef<Room | null>(null), get = useCallback(() => (shop.current ??= room()), []), owned = useRef(own); owned.current = own;
  useEffect(() => () => { shop.current?.close(); shop.current = null; asking.current.clear(); }, []);
  const key = `${of} ${pair.a} ${pair.b} ${pair.n}`, [state, setState] = useState<{ key: string; litter: Litter }>({ key: '', litter: EMPTY() }), [, more] = useState(0), asking = useRef(new Set<string>());
  useEffect(() => {
    let on = true; setState({ key, litter: EMPTY() });
    if (pair.a === pair.b) { setState({ key, litter: { ...EMPTY(), done: true, error: 'Pick two different parents.' } }); return; }
    const put = (f: (l: Litter) => Litter) => setState((s) => (s.key === key ? { key, litter: f(s.litter) } : s));
    // one picture at a time, with the page free to move between two
    let line = Promise.resolve();
    get().ask({ job: ++jobs, kind: 'litter', of, a: pair.a, b: pair.b, n: pair.n, own: owned.current }, (r) => {
      line = line.then(() => new Promise<void>((next) => setTimeout(() => {
        if (on) {
          if ('error' in r) put((l) => ({ ...l, done: true, error: r.error }));
          else if ('done' in r) put((l) => ({ ...l, done: true }));
          else { const f = { pic: pictureFor(r.seen), seen: light(r.seen) }; keep(r.seen.id, f); put((l) => ({ ...l, babies: l.babies.map((b, i) => (i === r.at ? f : b)) })); }
        }
        next();
      }, 0)));
    });
    return () => { on = false; };
  }, [key, get]); // eslint-disable-line react-hooks/exhaustive-deps
  const want = useCallback((id: string) => {
    if (faces.has(id) || asking.current.has(id)) return; asking.current.add(id);
    get().ask({ job: ++jobs, kind: 'portrait', of, id, own: owned.current }, (r) => { if ('seen' in r) { keep(id, { pic: pictureFor(r.seen), seen: light(r.seen) }); more((x) => x + 1); } });
  }, [of, get]);
  return useMemo(() => ({ litter: state.key === key ? state.litter : EMPTY(), face: faceOf, want }), [state, key, want]);
}
/** The picture of a kind of animal, as the animal page has it. */
export const cardOf = (id: string): string | undefined => pictureOf(id as Species);
