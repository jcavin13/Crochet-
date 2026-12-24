// The animal page's worker (work.ts): plans an animal, checks its pattern and puts it together, off the main thread.
import { bench, type Ask } from './work';

const scope = self as unknown as { onmessage: ((e: MessageEvent<Ask | 'forget'>) => void) | null; postMessage(m: unknown): void };
const b = bench((r) => scope.postMessage(r));
scope.onmessage = (e) => { if (e.data === 'forget') b.forget(); else b.ask(e.data); };
