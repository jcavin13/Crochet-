// The mathematical pieces' worker (work.ts).
import { bench, type Ask } from './work';

const scope = self as unknown as { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage(m: unknown): void };
const b = bench((r) => scope.postMessage(r));
scope.onmessage = (e) => b.ask(e.data);
