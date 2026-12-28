// Runs a designer's work without stopping the page: small designs on the page, during render, as
// before; the rest in a worker, the newest request replacing the one before it. The page keeps showing
// the last design that worked, says what it is doing and offers a way to stop.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Button } from '@/ui';
import type { Work } from '@/core/generate';
import { perform, unpack, type Done, type Job } from './make';
import type { JobReply, JobRequest } from './designer.worker';

/** A running job; `stop` ends it at once, whatever it is doing. */
interface Running { stop: () => void }
export type StartJob = <J extends Job>(job: J, on: { done: (d: Done<J>) => void; error: (message: string) => void; work?: (w: Work) => void; broken: () => void }) => Running;

/** One worker, kept between jobs (its plans speed up the next one) and replaced when a running job is stopped. */
export function workerPool(make: () => Worker): { start: StartJob; close: () => void } {
  let w: Worker | null = null, seq = 0, busy = false;
  const drop = () => { w?.terminate(); w = null; busy = false; };
  return {
    start: (job, on) => {
      if (busy) drop();
      const id = ++seq;
      let heard = false;
      const mine = () => id === seq && busy;
      try { w ??= make(); } catch { on.broken(); return { stop: () => {} }; }
      busy = true;
      w.onmessage = (e: MessageEvent<JobReply>) => {
        const m = e.data;
        if (m.id !== seq) return;
        heard = true;
        if ('work' in m) { on.work?.(m.work); return; }
        busy = false;
        if (m.ok) on.done(unpack(job, m.done as Done<typeof job>)); else on.error(m.error);
      };
      // a worker that never answered could not be loaded: the page does the work itself
      w.onerror = (e) => { if (!mine()) return; drop(); if (heard) on.error(e.message || 'The designer stopped unexpectedly.'); else on.broken(); };
      w.postMessage({ id, job } satisfies JobRequest);
      return { stop: () => { if (mine()) drop(); } };
    },
    close: drop,
  };
}
export const canWork = () => typeof Worker !== 'undefined';
export const newWorker = () => new Worker(new URL('./designer.worker.ts', import.meta.url), { type: 'module', name: 'designer' });

/** A pool for the component's life. */
export function usePool() {
  const pool = useRef<ReturnType<typeof workerPool> | null>(null);
  useEffect(() => () => { pool.current?.close(); pool.current = null; }, []);
  return () => (pool.current ??= workerPool(newWorker));
}

/** Runs a job in the pool, or on the page where workers do not run. */
export function runJob<J extends Job>(pool: () => ReturnType<typeof workerPool>, job: J, on: { done: (d: Done<J>) => void; error: (message: string) => void }): Running {
  const here = () => { try { on.done(perform(job)); } catch (e) { on.error(e instanceof Error ? e.message : String(e)); } };
  if (canWork()) return pool().start(job, { ...on, broken: here });
  const t = setTimeout(here, 0);
  return { stop: () => clearTimeout(t) };
}

export interface Made<T> {
  /** The design to show: the one asked for, or the last that worked while that one is being made. */
  value: T;
  /** Nothing has been made since the page opened: `value` only stands in, and is not to be shown as the design. */
  standIn: boolean;
  /** No design has worked since the page opened, also when one was stopped or could not be made: `value` is not to be shown. */
  spare: boolean;
  /** Why the design asked for could not be made. */
  error?: string;
  /** The design asked for is being made. */
  pending: boolean;
  /** The maker stopped it: `value` is an earlier design. */
  stopped: boolean;
  work?: Work;
  stop: () => void;
  again: () => void;
}

/** Designs kept for going back to them: a large one takes most of a minute to make. */
const KEPT = 4;

/** `job` made on the page (`quick`) or in the worker. `key`: what the design depends on. */
export function useMade<J extends Job>(job: J, key: string, quick: boolean, fallback: () => Done<J>): Made<Done<J>> {
  const [broken, setBroken] = useState(() => !canWork());
  const inline = quick || broken;
  const attempt = (): { value?: Done<J>; error?: string } => {
    try { return { value: perform(job) }; } catch (e) {
      console.error('[designer] the generator failed', e);
      return { error: e instanceof Error && e.message ? e.message : String(e) };
    }
  };
  const here = useMemo(() => (inline ? attempt() : null), [key, inline]); // eslint-disable-line react-hooks/exhaustive-deps
  const [away, setAway] = useState<{ key: string; value?: Done<J>; error?: string; stopped?: boolean } | null>(null);
  const [work, setWork] = useState<Work | undefined>();
  const [nonce, again] = useReducer((x: number) => x + 1, 0);
  const pool = usePool();
  const running = useRef<Running | null>(null);
  const good = useRef<Done<J> | null>(null);
  // Undo, or the setting put back: the design is still there
  const kept = useRef(new Map<string, Done<J>>());
  const got = here ?? (away?.key === key ? away : kept.current.has(key) ? { value: kept.current.get(key)! } : null);

  useEffect(() => {
    if (inline || got) { running.current?.stop(); return undefined; }
    setWork(undefined);
    // a slider being dragged asks once, when it rests
    const t = setTimeout(() => {
      running.current = pool().start(job, {
        done: (value) => { const k = kept.current; k.set(key, value); if (k.size > KEPT) k.delete(k.keys().next().value!); setAway({ key, value }); },
        error: (error) => { console.error('[designer] the generator failed', error); setAway({ key, error }); },
        work: setWork,
        broken: () => setBroken(true),
      });
    }, 150);
    return () => { clearTimeout(t); running.current?.stop(); running.current = null; };
  }, [key, inline, nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (got?.value) good.current = got.value; }, [got]);
  const real = got?.value ?? good.current;
  const spare = useRef<Done<J> | null>(null);
  const value = real ?? (spare.current ??= fallback());
  return {
    value,
    standIn: !real && !got,
    spare: !real,
    error: got?.error,
    pending: !got,
    stopped: !!(got && 'stopped' in got && got.stopped),
    work,
    stop: () => { running.current?.stop(); setAway({ key, stopped: true }); },
    again: () => { setAway(null); again(); },
  };
}

/** Seconds a design has been in the making; undefined while nothing is made, and at first (most are there before a word could be read). */
export function useWaiting(pending: boolean): number | undefined {
  const [secs, setSecs] = useState<number | undefined>();
  useEffect(() => {
    if (!pending) { setSecs(undefined); return undefined; }
    const from = Date.now(), at = () => Math.floor((Date.now() - from) / 1000);
    const first = setTimeout(() => setSecs(at()), 400), t = setInterval(() => setSecs(at()), 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [pending]);
  return pending ? secs : undefined;
}

/** What the designer is doing, with a way to stop it; or that it was stopped. */
export function Working({ made, what }: { made: Pick<Made<unknown>, 'pending' | 'stopped' | 'work' | 'stop' | 'again'>; what: string }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!made.pending) return undefined;
    setSecs(0);
    const from = Date.now();
    const t = setInterval(() => setSecs(Math.round((Date.now() - from) / 1000)), 1000);
    return () => clearInterval(t);
  }, [made.pending]);
  if (made.stopped) {
    return (
      <div className="dz-working">
        <p role="status"><strong>Stopped.</strong> Your settings are kept; what you see is an earlier design.</p>
        <Button onClick={made.again}>Make it now</Button>
      </div>
    );
  }
  // most designs are there before a notice could be read
  if (!made.pending || secs < 1) return null;
  const w = made.work;
  return (
    <div className="dz-working">
      <div className="dz-working__text">
        <p role="status"><strong>Making your {what}…</strong> {what === 'snowflake' ? '' : 'Large ones can take a minute or more. '}You can keep using the page.</p>
        <p className="small muted">{[w && w.draw > 0 ? `design ${w.draw} tried` : '', w && w.plans > 0 ? `${w.plans} ${w.plans === 1 ? 'layout' : 'layouts'} worked out` : '', `${secs} s`].filter(Boolean).join(' · ')}</p>
        <div className="dz-working__bar" aria-hidden="true"><span /></div>
      </div>
      <Button onClick={made.stop}>Stop</Button>
    </div>
  );
}
