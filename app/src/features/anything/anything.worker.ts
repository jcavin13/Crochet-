// The worker of the page "From a drawing or a model" (work.ts).
import { bench, type Order } from './work';

const scope = self as unknown as { onmessage: ((e: MessageEvent<Order>) => void) | null; postMessage(m: unknown): void };
const take = bench((r) => scope.postMessage(r));
scope.onmessage = (e) => take(e.data);
