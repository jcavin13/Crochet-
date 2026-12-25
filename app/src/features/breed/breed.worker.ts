// The worker of the page of the litters (work.ts).
import { nursery, type Ask } from './work';

const scope = self as unknown as { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage(m: unknown): void };
const n = nursery((r) => scope.postMessage(r));
scope.onmessage = (e) => n.ask(e.data);
