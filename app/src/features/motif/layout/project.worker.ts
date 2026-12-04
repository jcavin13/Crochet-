/// <reference lib="webworker" />
// Web Worker: plans, emits and compiles the motif project off the main thread — a throw of 80
// granny squares is about 24 000 nodes (≈ 150 ms to compile, ≈ 350 ms with the checks).
import { paramSetById } from '@/core/params';
import { blanketParams } from '@/core/blanket';
import { planLayout, type LayoutSpec } from '@/core/motif/layout';
import type { MotifDesign } from '@/core/motif/types';
import { runCheck, type WireCheck } from './projectCheck';

export interface CheckRequest { id: number; spec: LayoutSpec; designs: MotifDesign[]; paramsId: string }
export type CheckReply = { id: number; ok: true; check: WireCheck } | { id: number; ok: false; error: string };

self.onmessage = (e: MessageEvent<CheckRequest>) => {
  const { id, spec, designs, paramsId } = e.data;
  try {
    const params = paramSetById(paramsId) ?? blanketParams(paramsId);
    const plan = planLayout(spec, designs, params);
    const check = runCheck(plan, params);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ok: true, check } satisfies CheckReply);
  } catch (err) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) } satisfies CheckReply);
  }
};
