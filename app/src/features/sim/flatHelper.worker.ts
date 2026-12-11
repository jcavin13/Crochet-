/// <reference lib="webworker" />
// (2026-12-11) A helper of the sim worker for the blocked solve (flatPool.ts): solves the sizes it is sent.
import { createFlatHelper, type FromHelper, type ToHelper } from './flatPool';

const scope = self as unknown as DedicatedWorkerGlobalScope;
// a MessageChannel runs the next slice without the timer clamp (nested timeouts wait at least 4 ms)
const ch = new MessageChannel();
let next: (() => void) | null = null;
ch.port1.onmessage = () => { const fn = next; next = null; fn?.(); };
const helper = createFlatHelper(
  (m: FromHelper, transfer: Transferable[] = []) => scope.postMessage(m, transfer),
  (fn) => { next = fn; ch.port2.postMessage(0); },
);
scope.onmessage = (e: MessageEvent<ToHelper>) => helper.handle(e.data);
