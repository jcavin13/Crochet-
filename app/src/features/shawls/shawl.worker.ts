// The worker of the lace shawls (work.ts): plans a shawl and draws it quickly, off the main thread.
import { answer, type Ask } from './work';

const scope = self as unknown as { onmessage: ((e: MessageEvent<{ id: number; a: Ask }>) => void) | null; postMessage(m: unknown): void };
scope.onmessage = (e) => scope.postMessage({ id: e.data.id, a: answer(e.data.a) });
