// The lace ball page's worker (work.ts): works a ball out and tries it on its balloon, off the main thread.
import { onTried } from '@/core/ball';
import { answer, type Ask } from './work';

const scope = self as unknown as { onmessage: ((e: MessageEvent<{ id: number; a: Ask }>) => void) | null; postMessage(m: unknown): void };
onTried(() => scope.postMessage({ tried: true }));
scope.onmessage = (e) => scope.postMessage({ id: e.data.id, a: answer(e.data.a) });
