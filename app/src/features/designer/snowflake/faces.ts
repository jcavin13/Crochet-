/** The premade designs, each with its picture. The shapes take a moment (the pull of the body is worked out), so a worker does them once. */
import { useEffect, useState } from 'react';
import { blockedShape, normaliseSpec, planSnowflake, SNOWFLAKE_BRANCH_PRESETS, SNOWFLAKE_PRESETS, type BlockedShape, type SnowflakeSpec } from '@/core/generate/snowflake';
import { snowParams, THREAD } from './params';

export const DESIGNS = [...SNOWFLAKE_PRESETS, ...SNOWFLAKE_BRANCH_PRESETS];

/** What a design looks like, in the thread the page begins with. */
export function faceOf(spec: SnowflakeSpec): BlockedShape {
  const s = normaliseSpec(spec), params = snowParams(THREAD);
  return blockedShape(s, planSnowflake(s, params), params);
}

/** The premade design that is shown now, if it is one. */
export const designShown = (spec: SnowflakeSpec): string | undefined => { const now = JSON.stringify(spec); return DESIGNS.find((d) => JSON.stringify(d.spec) === now)?.id; };

export interface Face { id: string; shape: BlockedShape }
let known: ReadonlyMap<string, BlockedShape> = new Map();

/** The pictures that are ready; the rest follow, without holding up the page. */
export function useFaces(): ReadonlyMap<string, BlockedShape> {
  const [faces, setFaces] = useState(known);
  useEffect(() => {
    if (known.size === DESIGNS.length) return undefined;
    let worker: Worker | undefined, timer: ReturnType<typeof setTimeout> | undefined;
    const got = ({ id, shape }: Face) => { known = new Map(known).set(id, shape); setFaces(known); if (known.size === DESIGNS.length) worker?.terminate(); };
    // where workers do not run: here, one at a time
    const here = () => { const d = DESIGNS.find((x) => !known.has(x.id)); if (!d) return; got({ id: d.id, shape: faceOf(d.spec) }); timer = setTimeout(here, 30); };
    try {
      worker = new Worker(new URL('./faces.worker.ts', import.meta.url), { type: 'module', name: 'snowflake pictures' });
      worker.onmessage = (e: MessageEvent<Face>) => got(e.data);
      worker.onerror = () => { worker?.terminate(); timer = setTimeout(here, 300); };
    } catch { timer = setTimeout(here, 300); }
    return () => { worker?.terminate(); clearTimeout(timer); };
  }, []);
  return faces;
}
