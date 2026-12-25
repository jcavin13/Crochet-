// The worker of the lace shapes (work.ts): works a design out and tries it on its form, off the main thread.
import { onTriedForm } from '@/core/form';
import { answer, type Ask } from './work';

const scope = self as unknown as { onmessage: ((e: MessageEvent<{ id: number; a: Ask }>) => void) | null; postMessage(m: unknown): void };
onTriedForm(() => scope.postMessage({ tried: true }));
scope.onmessage = (e) => scope.postMessage({ id: e.data.id, a: answer(e.data.a) });
