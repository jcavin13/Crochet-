/// <reference lib="webworker" />
// Web Worker: the designers' slow work (a large doily is up to 150 layouts worked out and a dozen
// patterns compiled), so the page never stops while a design is made.
import { watchWork, type Work } from '@/core/generate';
import { pack, perform, type Done, type Job } from './make';

export interface JobRequest { id: number; job: Job }
export type JobReply =
  | { id: number; work: Work }
  | { id: number; ok: true; done: Done<Job> }
  | { id: number; ok: false; error: string };

const post = (m: JobReply) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = (e: MessageEvent<JobRequest>) => {
  const { id, job } = e.data;
  // (the clock only spaces out the progress notes; no design depends on it)
  let last = 0;
  watchWork((work) => { const now = performance.now(); if (now - last > 200) { last = now; post({ id, work }); } });
  try {
    post({ id, ok: true, done: pack(job, perform(job)) });
  } catch (err) {
    post({ id, ok: false, error: err instanceof Error && err.message ? err.message : String(err) });
  }
};
