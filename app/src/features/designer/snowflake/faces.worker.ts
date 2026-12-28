/// <reference lib="webworker" />
// The pictures of the premade snowflakes, one after the other (faces.ts).
import { DESIGNS, faceOf, type Face } from './faces';

for (const d of DESIGNS) (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id: d.id, shape: faceOf(d.spec) } satisfies Face);
