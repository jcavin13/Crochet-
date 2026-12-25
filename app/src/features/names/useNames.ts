/** The snowflake on the page, and those of the family sheet: designed at once, then drawn in yarn, each in a worker of its own room. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { NameTrouble } from '@/core/name';
import type { NamesState } from './state';
import { room, type Ask, type Made, type Room } from './work';

export interface Shown { /** the last snowflake that could be made */ made: Made | null; /** it is the name typed */ now: boolean; trouble?: NameTrouble; error?: string }
const WAIT_MS = 160;
const known = new Map<string, Made>(), KEEP = 60, idOf = (a: Omit<Ask, 'kind'>) => JSON.stringify([a.name, a.terms, a.nameless]);
const remember = (id: string, m: Made) => { known.delete(id); known.set(id, m); while (known.size > KEEP) known.delete(known.keys().next().value!); };

export function useName(name: string, s: Pick<NamesState, 'terms' | 'nameless'>): Shown {
  const id = idOf({ name, ...s, terms: s.terms, nameless: s.nameless }), work = useRef<Room | null>(null), first = useRef(true), [it, setIt] = useState<Shown & { id: string }>({ id: '', made: null, now: false });
  useEffect(() => () => { work.current?.close(); work.current = null; }, []);
  useEffect(() => {
    const hit = known.get(id), w = (work.current ??= room());
    w.drop();
    if (hit?.picture) { setIt({ id, made: hit, now: true }); return; }
    let on = true;
    const ask = { name, terms: s.terms, nameless: s.nameless }, go = async () => {
      const a = await w.ask({ kind: 'design', ...ask }); if (!on) return;
      if (!a.ok) { setIt((was) => ({ id, made: was.made, now: false, ...(a.trouble ? { trouble: a.trouble } : { error: a.message }) })); return; }
      // the same snowflake under another title or in other terms: its picture is there already
      setIt((was) => ({ id, made: { ...a.made, ...(was.made?.key === a.made.key ? { picture: was.made.picture } : {}) }, now: true }));
      const b = await w.ask({ kind: 'picture', ...ask }); if (!on || !b.ok) return;
      remember(id, b.made); setIt({ id, made: b.made, now: true });
    };
    const t = setTimeout(() => void go(), first.current ? 0 : WAIT_MS); first.current = false;
    return () => { on = false; clearTimeout(t); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => (it.id === id ? it : { made: it.made, now: false }), [it, id]);
}

/** One name of the sheet: its snowflake, or why there is none, or neither yet. */
export interface Member { name: string; made?: Made; trouble?: NameTrouble; error?: string }
export function useFamily(names: readonly string[]): { members: Member[]; done: number } {
  const key = JSON.stringify(names), work = useRef<Room | null>(null), [got, setGot] = useState<Record<string, Member>>({});
  useEffect(() => () => { work.current?.close(); work.current = null; }, []);
  useEffect(() => {
    let on = true;
    const go = async () => {
      for (const name of names) {
        const ask = { name, terms: 'US' as const, nameless: false }, id = idOf(ask), hit = known.get(id);
        if (hit?.picture) { setGot((g) => (g[name]?.made === hit ? g : { ...g, [name]: { name, made: hit } })); continue; }
        const a = await (work.current ??= room()).ask({ kind: 'picture', ...ask }); if (!on) return;
        if (a.ok) remember(id, a.made);
        setGot((g) => ({ ...g, [name]: a.ok ? { name, made: a.made } : { name, trouble: a.trouble, error: a.message } }));
      }
    };
    const t = setTimeout(() => void go(), 500);
    return () => { on = false; clearTimeout(t); work.current?.drop(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const members = names.map((name) => got[name] ?? { name });
  return { members, done: members.filter((m) => m.made || m.trouble || m.error).length };
}
