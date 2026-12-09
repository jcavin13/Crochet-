// The compiled check of a layout plan, as plain data (it crosses a worker boundary), and the
// hook that runs it off the main thread (latest request wins; synchronous fallback without
// workers). The planner shows its own estimate at once and the checked figures when they arrive.
import { useEffect, useRef, useState } from 'react';
import type { ParamSet } from '@/core/params';
import { checkProject, type LayoutPlan, type LayoutSpec, type ProjectCheck } from '@/core/motif/layout';
import type { MotifDesign } from '@/core/motif/types';
import type { CheckReply, CheckRequest } from './project.worker';
import { hash64 } from '@/app/frozen/key';

/** A ProjectCheck without the functions (side maps): what the worker sends. */
export type WireCheck = Omit<ProjectCheck, 'emit'> & { emit: Omit<ProjectCheck['emit'], 'maps'> & { maps: [] } };

export function runCheck(plan: LayoutPlan, params: ParamSet): WireCheck {
  const c = checkProject(plan, { params });
  return { ...c, emit: { ...c.emit, maps: [] } };
}

/** Designs as the worker needs them: without their compiled patterns (the text is enough). */
const plain = (designs: MotifDesign[]) => designs.map((d) => { const { pattern: _p, ...rest } = d; return rest as MotifDesign; });

export interface CheckState { check?: WireCheck; pending: boolean; error?: string; ms?: number; key?: string; /** fingerprint of the inputs this check was made from */ input?: string }

/** Fingerprint of everything the check depends on (the planner's step / paint UI state does not matter). */
export function checkInputKey(spec: LayoutSpec, designs: MotifDesign[], params: ParamSet): string {
  return hash64(JSON.stringify({ spec: { ...spec, pace: 0, name: '' }, d: designs.map((d) => [d.id, d.text, d.edge.sideMm, d.part]), p: params.id }));
}

export function useProjectCheck(spec: LayoutSpec, designs: MotifDesign[], params: ParamSet, plan: LayoutPlan, enabled = true): CheckState {
  const [state, setState] = useState<CheckState>({ pending: true });
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);
  const sent = useRef(0);
  const inputs = useRef(new Map<number, string>());
  const key = checkInputKey(spec, designs, params);
  useEffect(() => {
    if (typeof Worker === 'undefined') return;
    try {
      const w = new Worker(new URL('./project.worker.ts', import.meta.url), { type: 'module', name: 'motif-project' });
      worker.current = w;
      w.onmessage = (e: MessageEvent<CheckReply>) => {
        if (e.data.id !== seq.current) return;
        const ms = Math.round(performance.now() - sent.current);
        if (e.data.ok) setState({ check: e.data.check, pending: false, ms, key: String(e.data.id), input: inputs.current.get(e.data.id) });
        else setState((s) => ({ ...s, pending: false, error: (e.data as { error: string }).error }));
      };
      return () => { w.terminate(); worker.current = null; };
    } catch { worker.current = null; return undefined; }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const id = ++seq.current;
    inputs.current.clear();
    inputs.current.set(id, key);
    setState((s) => ({ ...s, pending: true }));
    const t = setTimeout(() => {
      sent.current = performance.now();
      const w = worker.current;
      if (w) w.postMessage({ id, spec, designs: plain(designs), paramsId: params.id } satisfies CheckRequest);
      else {
        try { const check = runCheck(plan, params); if (id === seq.current) setState({ check, pending: false, ms: Math.round(performance.now() - sent.current), key: String(id), input: key }); }
        catch (err) { if (id === seq.current) setState((s) => ({ ...s, pending: false, error: err instanceof Error ? err.message : String(err) })); }
      }
    }, 250);
    return () => clearTimeout(t);
  }, [key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
