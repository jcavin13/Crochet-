/** The shawl on the page: planned and drawn quickly at once, then tried on the blocking board, once; and the nearest that lies flat where it does not. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Pattern } from '@/core/graph';
import { compilePattern } from '@/core/notation';
import type { ParamSet } from '@/core/params';
import { liesFlat, paramsOf, settled, shawlSteps, shawlWord, type ShawlDesign, type ShawlKeep } from '@/core/shawl';
import { newSeed, useDrawn } from '@/features/balls/useBall';
import type { SimFrame } from '@/features/sim/protocol';
import { keyOf, kindOf } from './state';
import { startTrial } from './trial';
import { room, type Quick, type Room } from './work';

/** A shawl that has been looked at in this session. */
export interface Known extends Quick { /** compiled once, whatever its name and colours */ pattern: Pattern; params: ParamSet; /** as it came off the board */ frame?: SimFrame }
const known = new Map<string, Known>(), KEEP = 40, FRAMES = 12;
const compiled = (q: Quick): Known => { const c = compilePattern(q.sheet.text); if (!c.pattern) throw new Error(c.diagnostics[0]?.message ?? 'no pattern'); return { ...q, pattern: c.pattern, params: paramsOf(q.sheet.design) }; };
/** Keeps one, and throws the oldest away; of the solved ones, which are large, only a few stay. */
export function remember(q: Quick): Known {
  const k = keyOf(q.sheet.design), was = known.get(k), one = was ?? compiled(q);
  known.delete(k); known.set(k, one);
  while (known.size > KEEP) known.delete(known.keys().next().value!);
  return one;
}
const keepFrame = (k: string, one: Known) => {
  known.delete(k); known.set(k, one);
  const solved = [...known].filter(([, x]) => x.frame);
  for (const [key, x] of solved.slice(0, Math.max(0, solved.length - FRAMES))) { const { frame: _f, ...rest } = x; known.set(key, rest); }
};
const widths = new Map<string, readonly number[]>();

export type Near = 'looking' | Known | null;
export interface Shown {
  /** What is on the page; while another is planned, the one before. */
  one: Known | null;
  /** It is the design asked for. */
  now: boolean;
  /** How far the trial on the board has got, 0 to 1; undefined when none is running. */
  progress?: number;
  /** The trial was stopped by the person, or could not be run. */
  untried?: 'stopped' | 'failed';
  error?: string;
}
/** The same stitches under this name, in these colours; its size as it stands. */
export const dressed = (one: Known, d: ShawlDesign): Known => {
  const design = { ...one.sheet.design, title: d.title, colors: d.colors, ...(d.seed === undefined ? {} : { seed: d.seed }) };
  // (the words are written anew with the names of the colours; nothing else in them changes)
  return JSON.stringify([design.title, design.colors]) === JSON.stringify([one.sheet.design.title, one.sheet.design.colors]) ? one : { ...one, sheet: { ...one.sheet, design, text: retold(one.sheet.text, design) } };
};
/** The written pattern under another name and in other colours. */
export function retold(text: string, d: Pick<ShawlDesign, 'title' | 'colors'>): string {
  return text.replace(/^title: .*$/m, () => `title: ${d.title}`).replace(/^colors: .*$/m, () => `colors: ${d.colors.map((c, k) => `${'ABC'[k]} ${c.name} ${c.hex}`).join('; ')}`);
}

const WAIT_MS = 120, PAUSE_MS = 500;
export function useShawl(design: ShawlDesign): Shown & { near?: Near; stop: () => void; again: () => void; steps: readonly number[] } {
  const key = keyOf(design), latest = useRef(design), first = useRef(true); latest.current = design;
  const front = useRef<Room | null>(null), aside = useRef<Room | null>(null), widthRoom = useRef<Room | null>(null);
  const [at, setAt] = useState<{ key: string; one?: Known; error?: string } | null>(() => { const k = known.get(key); return k ? { key, one: k } : null; });
  const [last, setLast] = useState<Known | null>(null), [progress, setProgress] = useState<{ key: string; share: number } | null>(null), [untried, setUntried] = useState<{ key: string; why: 'stopped' | 'failed' } | null>(null), [near, setNear] = useState<{ key: string; found: Near } | null>(null);
  const halt = useRef<(() => void) | null>(null);
  useEffect(() => () => { halt.current?.(); front.current?.close(); aside.current?.close(); widthRoom.current?.close(); front.current = aside.current = widthRoom.current = null; }, []);
  const put = useCallback((k: string, one: Known) => { setAt({ key: k, one }); setLast(one); }, []);

  // the plan and the quick drawing
  useEffect(() => {
    halt.current?.(); halt.current = null; setProgress(null); aside.current?.drop();
    const work = (front.current ??= room()), hit = known.get(key);
    work.drop();
    if (hit) { put(key, hit); return; }
    let on = true;
    const go = async () => {
      const a = await work.ask({ kind: 'plan', design: latest.current }); if (!on) return;
      if (!a.ok || !a.plan) { setAt({ key, error: a.ok ? 'This shawl could not be worked out.' : a.message }); return; }
      put(key, remember(a.plan));
    };
    const t = setTimeout(() => void go(), first.current ? 0 : WAIT_MS); first.current = false;
    return () => { on = false; clearTimeout(t); };
  }, [key, put]);

  const now = at?.key === key ? at : null, raw = now?.one, halted = untried?.key === key ? untried.why : undefined;
  // the trial, after a moment: somebody who is still choosing does not wait for it
  const wants = !!raw && !raw.frame && !halted;
  useEffect(() => {
    if (!wants || !raw) return;
    const t = setTimeout(() => {
      setProgress({ key, share: 0 });
      halt.current = startTrial(raw.pattern.graph, raw.params, {
        onProgress: (share) => setProgress({ key, share }),
        onDone: (frame) => { halt.current = null; setProgress(null); const b = frame.block?.flat; if (!b) { setUntried({ key, why: 'failed' }); return; } const one = { ...raw, sheet: settled(raw.sheet, b), frame }; keepFrame(key, one); put(key, one); },
        onError: () => { halt.current = null; setProgress(null); setUntried({ key, why: 'failed' }); },
      });
    }, PAUSE_MS);
    return () => { clearTimeout(t); halt.current?.(); halt.current = null; };
  }, [key, wants, put]); // eslint-disable-line react-hooks/exhaustive-deps

  // one that cannot be made, or does not lie flat: look for the nearest that does
  const bad = !!now?.error || (!!raw?.sheet.verdict && raw.sheet.verdict.verdict !== 'not judged' && !liesFlat(raw.sheet));
  useEffect(() => {
    if (!bad) return;
    let on = true; const work = (aside.current ??= room());
    setNear({ key, found: 'looking' });
    void work.ask({ kind: 'near', design: latest.current }).then((a) => { if (on) setNear({ key, found: a.ok && a.plan ? remember(a.plan) : null }); });
    return () => { on = false; work.drop(); };
  }, [key, bad]);

  // the widths it can be made in, once the plan is there
  const kind = kindOf(design), [, tell] = useState(0), quick = !!raw;
  useEffect(() => {
    if (!quick || widths.has(kind)) return;
    if (latest.current.shape === 'crescent') { widths.set(kind, shawlSteps(latest.current)); tell((n) => n + 1); return; }
    let on = true; const work = (widthRoom.current ??= room());
    void work.ask({ kind: 'steps', design: latest.current }).then((a) => { if (a.ok && a.steps?.length) { widths.set(kind, a.steps); if (on) tell((n) => n + 1); } });
    return () => { on = false; work.drop(); };
  }, [kind, quick]);

  const one = useMemo(() => (raw ? dressed(raw, design) : last), [raw, last, design]);
  const stop = useCallback(() => { halt.current?.(); halt.current = null; setProgress(null); setUntried({ key, why: 'stopped' }); }, [key]), again = useCallback(() => setUntried(null), []);
  return { one, now: !!raw, ...(progress?.key === key ? { progress: progress.share } : {}), ...(halted ? { untried: halted } : {}), ...(now?.error ? { error: now.error } : {}), ...(bad && near?.key === key ? { near: near.found } : {}), stop, again, steps: widths.get(kind) ?? [] };
}

/** Numbers whose names begin with a word that the last ones do not have: no two in a row are called the same. */
const lately: string[] = [];
export function freshSeed(make: () => number = newSeed): number {
  let s = make(); for (let k = 0; k < 40 && lately.includes(shawlWord(s)); k++) s = make();
  lately.push(shawlWord(s)); if (lately.length > 12) lately.shift(); return s;
}
/** The next surprise, planned while this one is looked at (features/balls/ahead.ts). */
const seed = () => freshSeed(), keep = (q: Quick) => { remember(q); };
export const useSurprises = (kept: ShawlKeep, idle: boolean) => useDrawn<Quick, ShawlKeep>(room, keep, kept, idle, seed);
