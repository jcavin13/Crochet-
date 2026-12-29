// Runs designBlanket in a Web Worker (latest request wins), with a synchronous fallback when
// workers are unavailable. The page never blocks on a big blanket.
import { useEffect, useRef, useState } from 'react';
import type { BlanketDesign, BlanketSpec } from '@/core/blanket';
import { designWithProject } from './withProject';
import type { DesignReply, DesignRequest } from './blanket.worker';

export interface Made {
  /** the last design that could be made … */ design?: BlanketDesign;
  /** … and what it was made from: while another one is asked for, the two differ */ spec?: BlanketSpec;
  /** the design asked for is being made: `design` is an earlier one */ pending: boolean;
  /** why the design asked for could not be made: `design` is an earlier one */ error?: string;
}
/** A slider being dragged asks once, when it rests. */
const REST_MS = 120;

/** `there`: a design that is there already (the tests, which have no worker). */
export function useDesign(spec: BlanketSpec, there?: { design: BlanketDesign; spec: BlanketSpec }): Made {
  const [good, setGood] = useState<{ key: string; design: BlanketDesign; spec: BlanketSpec } | undefined>(() => there && { key: JSON.stringify(there.spec), ...there });
  const [bad, setBad] = useState<{ key: string; error: string } | undefined>();
  const [onPage, setOnPage] = useState(() => typeof Worker === 'undefined');
  const worker = useRef<Worker | null>(null), asked = useRef({ id: 0, key: '' });
  const key = JSON.stringify(spec), here = good?.key === key;
  // (whether it is there is read off what was asked for, not off a flag that is set a moment later:
  // in between, the design before would pass for the new one)
  const failed = !here && bad?.key === key ? bad.error : undefined;

  useEffect(() => {
    if (typeof Worker === 'undefined') return undefined;
    try {
      const w = new Worker(new URL('./blanket.worker.ts', import.meta.url), { type: 'module', name: 'blanket-design' });
      worker.current = w;
      w.onmessage = (e: MessageEvent<DesignReply>) => {
        const { id, key: k } = asked.current;
        if (e.data.id !== id) return; // a newer request is on its way
        if (e.data.ok) setGood({ key: k, design: e.data.design, spec: JSON.parse(k) }); else setBad({ key: k, error: e.data.error });
      };
      // a worker that could not be loaded: the page does the work itself
      w.onerror = () => { w.terminate(); worker.current = null; setOnPage(true); };
      return () => { w.terminate(); worker.current = null; };
    } catch {
      setOnPage(true);
      return undefined;
    }
  }, []);

  useEffect(() => {
    const id = asked.current.id + 1, first = asked.current.id === 0; asked.current = { id, key };
    if (here || failed !== undefined) return undefined;
    const t = setTimeout(() => {
      if (worker.current) { worker.current.postMessage({ id, spec: JSON.parse(key) } satisfies DesignRequest); return; }
      try { setGood({ key, design: designWithProject(JSON.parse(key)), spec: JSON.parse(key) }); } catch (err) { setBad({ key, error: err instanceof Error ? err.message : String(err) }); }
    }, first ? 0 : REST_MS);
    return () => clearTimeout(t);
  }, [key, onPage]); // eslint-disable-line react-hooks/exhaustive-deps

  return { design: good?.design, spec: good?.spec, pending: !here && failed === undefined, error: failed };
}
