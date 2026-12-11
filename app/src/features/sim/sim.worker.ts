/// <reference lib="webworker" />
// Web Worker running the spring sim off the main thread (see driver.ts / protocol.ts).
import { createDriver } from './driver';
import { createFlatPool, type FromHelper, type HelperPort } from './flatPool';
import type { FromWorker, ToWorker } from './protocol';

const post = (m: FromWorker, transfer: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, transfer);

// (2026-12-11) the next slice through a MessageChannel, not setTimeout(0): nested timeouts wait at
// least 4 ms, a sixth of every 24 ms slice spent idle. Messages from the page still come in between.
const ch = new MessageChannel();
const queue: (() => void)[] = [];
ch.port1.onmessage = () => queue.shift()?.();
const schedule = (fn: () => void) => { queue.push(fn); ch.port2.postMessage(0); };

// (2026-12-11) helpers for the blocked solve (flatPool.ts): two, when the device has the cores for them
const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 2;
const helpers = Math.max(0, Math.min(2, cores - 2));
const spawn = (): HelperPort | null => {
  if (typeof Worker === 'undefined') return null;
  const w = new Worker(new URL('./flatHelper.worker.ts', import.meta.url), { type: 'module', name: 'blocking-helper' });
  const port: HelperPort = {
    post: (m, transfer = []) => w.postMessage(m, transfer),
    onmessage: null,
    onfail: null,
    terminate: () => w.terminate(),
  };
  w.onmessage = (e: MessageEvent<FromHelper>) => port.onmessage?.(e.data);
  w.onerror = (e) => { e.preventDefault?.(); port.onfail?.(); };
  return port;
};

const driver = createDriver({
  budget: 24,
  backpressure: true,
  schedule,
  idle: (fn) => setTimeout(fn, 5),
  emit: (f) => post({ type: 'frame', ...f }, [f.positions.buffer, ...(f.strain ? [f.strain.buffer] : [])]),
  error: (job, message) => post({ type: 'error', job, message }),
  flatPool: helpers > 0 ? (init) => createFlatPool({ size: helpers, spawn, init }) : undefined,
});

self.onmessage = (e: MessageEvent<ToWorker>) => driver.handle(e.data);
