// The worker of the name snowflakes (work.ts): designs and pictures, off the main thread. Names stay here on the device.
import { answer, type Ask } from './work';

const scope = self as unknown as { onmessage: ((e: MessageEvent<{ id: number; a: Ask }>) => void) | null; postMessage(m: unknown): void };
scope.onmessage = (e) => scope.postMessage({ id: e.data.id, a: answer(e.data.a) });
