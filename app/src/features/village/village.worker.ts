// The village page's worker (build.ts): plans one piece after the other and puts its stitches in their places, off the main thread.
import { build, type Answer, type Kept } from './build';
import type { PieceDesign } from '@/core/village';

export interface Ask { id: number; design: PieceDesign; kept?: Kept }
export interface Reply { id: number; answer: Answer; keep?: Kept }
const scope = self as unknown as { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage(m: Reply): void };
scope.onmessage = (e) => { let keep: Kept | undefined; const answer = build(e.data.design, e.data.kept, (k) => { keep = k; }); scope.postMessage({ id: e.data.id, answer, ...(keep ? { keep } : {}) }); };
