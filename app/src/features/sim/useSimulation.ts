// React hook: runs the incremental spring sim in a Web Worker (main-thread fallback) and exposes
// the latest frame. The worker keeps per-round snapshots, so scrubbing rounds is instant once grown.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Pattern } from '@/core/graph';
import { simConfig, type ParamSet } from '@/core/params';
import { ballOf, buildNetwork, closedParts, formParts, mayStand, setDown, standsFree, wayUp, type BallOptions, type BlockPin, type FormOptions, type Network, type PinMode, type StuffOptions } from '@/core/sim';
import { createDriver } from './driver';
import type { FromWorker, SimFrame, ToWorker } from './protocol';

export type SimMode = 'worker' | 'main';

export interface SimulationState {
  network: Network | null;
  error: string | null;
  frame: SimFrame | null;
  /** Where the sim runs. */
  mode: SimMode;
  /**
   * "On a table" shows the free shape: true, set down (a hollow piece, core/sim/standing.ts); 'solving', while its free
   * shape is not ready; false, the piece rests on the table as solved there, or another mode is shown.
   */
  standing: boolean | 'solving';
  /** a piece that "On a table" shows standing (as far as known: until its free shape is solved, one that may be) */
  hollow: boolean;
}

/** Per piece that may be hollow and yarn, once its free shape is solved: which way up it stands, or 'no'. */
const stances = new WeakMap<object, Map<string, 1 | -1 | 'no'>>();

interface Client {
  send(m: ToWorker): void;
  dispose(): void;
  mode: SimMode;
}

let jobSeq = 0;

/**
 * Solved frames per graph and options (main thread, survives the view being closed and reopened):
 * showing a state again — Blocked ↔ Before blocking, or coming back to the 3D tab — is instant,
 * while the worker re-solves underneath.
 */
const solvedFrames = new WeakMap<object, Map<string, SimFrame>>();
const frameKey = (table: boolean, pinsKey: string, upto: number, blocked: boolean) => `${table}|${pinsKey}|${upto}|${blocked}`;
/** The yarn and hook each of them was solved for. */
const solvedFor = new WeakMap<SimFrame, string>();
const optionsKey = (o: SimulationOptions) => (o.pins?.length ? JSON.stringify(o.pins) : '') + (o.pinMode && o.pinMode !== 'auto' ? `|${o.pinMode}` : '')
  + (o.stuff ? `|stuffed ${o.stuff.stretch} ${!!o.stuff.sewn} ${o.stuff.brim ?? ''}` : '') + (o.ball ? `|ball ${o.ball.diameter ?? ''} ${o.ball.thread ?? ''}` : '') + (o.form ? `|form ${JSON.stringify(o.form)}` : '');

/** The whole piece as a 3D view on this page has solved it already with these options, so that nobody waits for the same thing twice. */
export function solvedBefore(graph: Pattern['graph'], params: ParamSet, blocked: boolean, opts: SimulationOptions = {}): SimFrame | undefined {
  const f = solvedFrames.get(graph)?.get(frameKey(!!opts.table, optionsKey(opts), graph.rounds.length - 1, blocked));
  return f && solvedFor.get(f) === JSON.stringify(params) ? f : undefined;
}

function mainThreadClient(onMsg: (m: FromWorker) => void): Client {
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn: () => void) => setTimeout(fn, 16);
  let alive = true;
  const driver = createDriver({
    budget: 8,
    backpressure: true,
    schedule: (fn) => raf(() => { if (alive) fn(); }),
    emit: (f) => onMsg({ type: 'frame', ...f }),
    error: (job, message) => onMsg({ type: 'error', job, message }),
  });
  return { send: (m) => driver.handle(m), dispose: () => { alive = false; }, mode: 'main' };
}

function workerClient(onMsg: (m: FromWorker) => void, onFail: () => void): Client | null {
  if (typeof Worker === 'undefined') return null;
  try {
    const w = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module', name: 'spring-sim' });
    w.onmessage = (e: MessageEvent<FromWorker>) => onMsg(e.data);
    w.onerror = (e) => { e.preventDefault?.(); onFail(); };
    return { send: (m) => w.postMessage(m), dispose: () => w.terminate(), mode: 'worker' };
  } catch {
    return null;
  }
}

export interface SimulationOptions {
  /** Grow flat and rest on a table (viewer option, see core/sim/table.ts). */
  table?: boolean;
  /** Explicit pins for the blocked state (see core/sim BlockPin). */
  pins?: BlockPin[];
  /** Which pins a blocker uses when there are no explicit pins (core/sim PinMode). */
  pinMode?: PinMode;
  /** Fill the closed piece (viewer option, see core/sim/stuff.ts). Nothing runs for a piece that does not close. */
  stuff?: StuffOptions;
  /** Put ball lace on a balloon (viewer option, see core/sim/onBall.ts). Nothing runs for a piece that is no ball. */
  ball?: BallOptions;
  /** Put stiffened lace on the forms its pattern names (viewer option, see core/sim/onForm.ts). */
  form?: FormOptions;
  /** false: build and run nothing (a large piece waiting for "Run anyway"). Default true. */
  enabled?: boolean;
  /** The whole piece solved elsewhere, by the same solver (features/shawls/trial.ts): it is shown as it is and nothing runs. */
  solved?: SimFrame;
}

/** Run `fn` once the browser has painted (a frame, then a task), so a busy state shows first. */
function afterPaint(fn: () => void): () => void {
  if (typeof requestAnimationFrame !== 'function') { const t = setTimeout(fn, 0); return () => clearTimeout(t); }
  let t: ReturnType<typeof setTimeout> | undefined;
  const r = requestAnimationFrame(() => { t = setTimeout(fn, 0); });
  return () => { cancelAnimationFrame(r); if (t !== undefined) clearTimeout(t); };
}

function build(graph: Pattern['graph'], params: ParamSet): { network: Network | null; error: string | null } {
  try {
    return { network: buildNetwork(graph, params, simConfig), error: null };
  } catch (e) {
    return { network: null, error: e instanceof Error ? e.message : String(e) };
  }
}

export function useSimulation(pattern: Pattern, params: ParamSet, uptoRound: number | undefined, blocked: boolean, opts: SimulationOptions = {}): SimulationState {
  const graph = pattern.graph;
  const enabled = opts.enabled !== false;
  // (A1, 2026-12-10) The network is built after the busy state has been painted: a big piece's
  // takes a moment on the main thread (a 49k-stitch throw: 0.7 s on a desktop CPU, several times
  // that on a phone). Nothing is built while the view holds a large piece back (enabled false).
  const [built, setBuilt] = useState<{ graph: object; params: ParamSet; network: Network | null; error: string | null } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return afterPaint(() => setBuilt({ graph, params, ...build(graph, params) }));
  }, [enabled, graph, params]);
  const current = enabled && built && built.graph === graph && built.params === params ? built : null;
  const network = current?.network ?? null;
  const buildError = current?.error ?? null;
  const [frame, setFrame] = useState<SimFrame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<SimMode>('worker');
  const clientRef = useRef<Client | null>(null);
  const shownCached = useRef(false);
  const jobRef = useRef(-1);
  const nRounds = graph.rounds.length;
  // "On a table", a hollow piece: its free shape, solved once for both modes. Whether it stands and which way up is read
  // off the finished shape, so that is solved first, whatever round is asked for
  const mayBeHollow = useMemo(() => !!network && mayStand(network), [network]);
  const paramsKey = useMemo(() => JSON.stringify(params), [params]);
  const [way, setWay] = useState<{ graph: object; key: string; way: 1 | -1 | 'no' } | null>(null);
  const known = way?.graph === graph && way.key === paramsKey ? way.way : stances.get(graph)?.get(paramsKey);
  const hollow = mayBeHollow && known !== 'no';
  const asFree = !!opts.table && !blocked && hollow;
  const upto = asFree && known === undefined ? nRounds - 1 : Math.max(0, Math.min(nRounds - 1, uptoRound ?? nRounds - 1));
  const latest = useRef({ upto, blocked });
  latest.current = { upto, blocked };
  const table = !!opts.table && !asFree;
  const pinsKey = optionsKey(opts);
  const extra = useRef(opts);
  extra.current = opts;

  const given = opts.solved;
  useEffect(() => {
    if (!network) return;
    if (given) { jobRef.current = -1; setError(null); setFrame(given); return; }
    if (extra.current.stuff && !closedParts(network, extra.current.stuff.sewn, simConfig, extra.current.stuff.brim).ok) { jobRef.current = -1; setFrame(null); return; }
    if (extra.current.ball && !ballOf(network).ok) { jobRef.current = -1; setFrame(null); return; }
    if (extra.current.form && !formParts(network, extra.current.form.forms).ok) { jobRef.current = -1; setFrame(null); return; }
    const job = ++jobSeq;
    jobRef.current = job;
    const cache = solvedFrames.get(graph) ?? new Map<string, SimFrame>();
    solvedFrames.set(graph, cache);
    const hit = cache.get(frameKey(table, pinsKey, latest.current.upto, latest.current.blocked));
    shownCached.current = !!hit;
    setFrame(hit ?? null);
    setError(null);
    let cancelAck: (() => void) | null = null;
    const ack = () => {
      cancelAck?.();
      cancelAck = afterPaint(() => { cancelAck = null; client?.send({ type: 'ack', job }); });
    };
    const onMsg = (m: FromWorker) => {
      if (m.job !== jobRef.current) return;
      if (m.type === 'error') { setError(m.message); return; }
      const { type: _t, ...f } = m;
      if (f.step.done) {
        cache.set(frameKey(table, pinsKey, f.step.shownRound, latest.current.blocked), f);
        solvedFor.set(f, JSON.stringify(params));
        // the finished free shape of a piece that may be hollow
        if (mayBeHollow && !table && !f.block && f.metric && f.step.shownRound === nRounds - 1 && !stances.get(graph)?.has(paramsKey)) {
          const w = standsFree(f.metric) ? wayUp(network, f.positions, f.metric.axis) : 'no';
          stances.set(graph, (stances.get(graph) ?? new Map<string, 1 | -1 | 'no'>()).set(paramsKey, w));
          setWay({ graph, key: paramsKey, way: w });
        }
        shownCached.current = false;
      } else if (shownCached.current) { ack(); return; }   // keep the solved picture while the worker catches up
      setFrame(f);
      // (A1) the next in-between frame once this one has been painted (driver backpressure)
      if (!f.step.done) ack();
    };
    const init = (): ToWorker => ({
      type: 'init', job, graph, params, config: simConfig, uptoRound: latest.current.upto, blocked: latest.current.blocked,
      table, pins: extra.current.pins?.length ? extra.current.pins : undefined, pinMode: extra.current.pinMode, start: 'form', stuff: extra.current.stuff, ball: extra.current.ball, form: extra.current.form,
    });
    let client: Client | null = null;
    const fallback = () => {
      client?.dispose();
      client = mainThreadClient(onMsg);
      clientRef.current = client;
      setMode('main');
      client.send(init());
    };
    client = workerClient(onMsg, fallback);
    if (!client) { fallback(); }
    else { clientRef.current = client; setMode('worker'); client.send(init()); }
    return () => {
      cancelAck?.();
      client?.send({ type: 'dispose', job });
      client?.dispose();
      clientRef.current = null;
    };
  }, [network, graph, params, table, pinsKey, given]);

  const showCached = () => {
    if (extra.current.solved) return;
    const hit = solvedFrames.get(graph)?.get(frameKey(table, pinsKey, latest.current.upto, latest.current.blocked));
    shownCached.current = !!hit;
    if (hit) setFrame(hit);
  };
  useEffect(() => { showCached(); clientRef.current?.send({ type: 'upto', job: jobRef.current, round: upto }); }, [upto]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { showCached(); clientRef.current?.send({ type: 'blocked', job: jobRef.current, blocked }); }, [blocked]); // eslint-disable-line react-hooks/exhaustive-deps

  const standing = asFree && network && frame?.step.done && !frame.block && typeof known === 'number' ? true : asFree ? 'solving' : false;
  const shown = useMemo<SimFrame | null>(() => (standing === true && network && frame && typeof known === 'number'
    ? { ...frame, positions: setDown(network, frame.positions, known), metric: frame.metric && { ...frame.metric, axis: [0, 0, 1] } } : frame), [standing, network, frame, known]);
  return { network, error: buildError ?? error, frame: shown, mode, standing, hollow };
}
