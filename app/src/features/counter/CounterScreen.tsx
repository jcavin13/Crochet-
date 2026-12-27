// The counter for one pattern: a pointer into the stitch graph, driven by one big tap zone, with the
// piece itself beside the words (crochet along, docs/crochet_along.md).
import { yarnStatusWords } from '@/features/yarn/words';
import { GrowButton } from '@/features/film/GrowButton';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCurrentPattern, patternHref, useStitchParams } from '@/app';
import { usePersistentState, useSettings, type Terms } from '@/store';
import {
  Button, ConfirmDialog, Dialog, EmptyState, Icon, Menu, SegmentedControl, buttonClass, toast,
} from '@/ui';
import {
  buildSteps, colorStepAt, jumpToNode, jumpToRound, migrateProgress, newProgress, patternAst, patternHash, positionOf,
  reconcile, reset as resetProgress, setGranularity, setNote,
  sewingSteps, stepAt, undo as undoProgress, type CounterProgress, type Granularity, type Step, type StepList,
} from '@/core/counter';
import { advance, back, placeAt, positionAt, roundEnd, roundName, sayPlace, stepSaid, type Hint, type Place } from '@/core/along';
import type { Pattern } from '@/core/graph';
import { YARN_FALLBACK } from '@/core/chart';
import { click, useKeys, useReducedMotion, useTapSwipe, useWakeLock, vibrate, vibrateSupported } from './device';
import { NotationLine } from './NotationLine';
import { asWritten, writtenIn } from './along/written';
import { DEFAULT_PREFS, PREFS_KEY, checkpointKey, progressKey, writeIndexEntry, type AlongView, type CounterPrefs, type SavedCheckpoint } from './persist';
import { CountHelp } from './along/CountHelp';
import { LostDialog } from './along/Lost';
import { Picture, useLayoutSoon } from './along/Picture';
import { MAX_CHART_NODES } from '@/features/chart/ChartView';
import { hush, say, speechSupported } from './along/speak';
import { EndWords, NowWords } from './along/Words';
import { ALONG_IS_NEW } from '@/app/newFeatures';
import { NewBadge } from '@/app/NewBadge';
import './along/along.css';
import { countBy, isRow, jumpTo } from './by';
import { CtrIcon } from './icons';
import type { ParamSet } from '@/core/params';
import { formatLength, formatMass, formatRange, nodeLengths, remainingFromLengths, resolveYarn } from '@/core/yarn';
import { useYarnFor } from '@/features/yarn/useYarn';
import { YarnPanel } from '@/features/yarn/YarnPanel';

const VIEW_OPTIONS: { value: AlongView; label: string; title: string }[] = [
  { value: 'chart', label: 'Chart', title: 'The chart, turned so that your work is always in the same spot' },
  { value: '3d', label: '3D', title: 'The piece in 3D, as far as you have made it' },
  { value: 'words', label: 'Words', title: 'The words only' },
];

function fmtDuration(ms: number): string {
  const m = Math.round(ms / 60000);
  if (m < 1) return '< 1 min';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

/** Slower than this per stitch is real crochet; faster is tapping through (testing, catching up). */
const MIN_MS_PER_NODE = 800;

/**
 * Time left in the current round from the pace of earlier rounds — only rounds that were actually
 * crocheted (not tapped through in a few seconds) count, and none is shown before one such round
 * exists (review N7: "< 1 min left" showed before any timing data).
 */
function roundTimeLeft(p: CounterProgress, graph: Pattern['graph'], nodeIndex: number): number | undefined {
  const rates: number[] = [];
  for (const [k, t] of Object.entries(p.roundTimes)) {
    const R = graph.rounds[Number(k)];
    if (!R || R.first < 0 || t.start === undefined || t.end === undefined || t.end <= t.start) continue;
    const r = (t.end - t.start) / (R.last - R.first + 1);
    if (r >= MIN_MS_PER_NODE) rates.push(r);
  }
  if (!rates.length || nodeIndex >= graph.nodes.length) return undefined;
  rates.sort((a, b) => a - b);
  const R = graph.rounds[graph.nodes[nodeIndex].round];
  return R ? (R.last + 1 - nodeIndex) * rates[Math.floor(rates.length / 2)] : undefined;
}

export function CounterScreen() {
  const { id, status, record, pattern, diagnostics } = useCurrentPattern();
  if (status === 'loading' || !id) return <div className="ctr-screen ctr-screen--empty"><h1 className="ctr-sr">Counter</h1></div>;
  if (status === 'missing') {
    return (
      <div className="ctr-screen ctr-screen--empty">
        <EmptyState title={<h1 className="ctr-h1-inline">Pattern not found</h1>} actions={<Link className={buttonClass('primary')} to="/counter">All counters</Link>}>
          This pattern is not in your library any more.
        </EmptyState>
      </div>
    );
  }
  if (!pattern) {
    const errors = diagnostics.filter((d) => d.severity === 'error').length;
    return (
      <div className="ctr-screen ctr-screen--empty">
        <EmptyState
          title={<h1 className="ctr-h1-inline">{record?.title ?? 'Counter'}</h1>}
          actions={<><Link className={buttonClass('primary')} to={patternHref('editor', id)}>Open in the Editor</Link><Link className={buttonClass()} to="/counter">All counters</Link></>}
        >
          {errors ? `The notation has ${errors} error${errors === 1 ? '' : 's'}; fix ${errors === 1 ? 'it' : 'them'} in the Editor and the counter will follow.` : 'Reading the pattern…'}
        </EmptyState>
      </div>
    );
  }
  return <Counter key={id} id={id} pattern={pattern} title={pattern.meta.title || record?.title || 'Pattern'} />;
}

/** A phone on its side: hardly any height, so the picture stands beside the words, and only what is needed at every stitch (along.css has the same line). */
const LYING = '(min-width: 560px) and (max-height: 500px)';
/** A screen with room for the picture, the pattern, yarn and notes beside the counter. */
const WIDE = '(min-width: 900px) and (min-height: 501px)';
function useScreen(q: string): boolean {
  const [v, setV] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setV(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [q]);
  return v;
}

function Counter({ id, pattern, title }: { id: string; pattern: Pattern; title: string }) {
  const graph = pattern.graph;
  const N = graph.nodes.length;
  const settingTerms = useSettings((s) => s.terms);
  const [prefs, setPrefs, prefsRead] = usePersistentState<CounterPrefs>(PREFS_KEY, DEFAULT_PREFS);
  const [saved, setSaved, hydrated] = usePersistentState<CounterProgress | null>(progressKey(id), null);
  const hash = useMemo(() => patternHash(pattern), [pattern]);
  const ast = useMemo(() => patternAst(pattern), [pattern]);
  const reduced = useReducedMotion();
  const wide = useScreen(WIDE), lying = useScreen(LYING), beside = wide || lying;
  const navigate = useNavigate();
  const P = { ...DEFAULT_PREFS, ...prefs };
  const setPref = (x: Partial<CounterPrefs>) => setPrefs((cur) => ({ ...DEFAULT_PREFS, ...cur, ...x }));
  const view: AlongView = P.view ?? 'chart', hand = P.hand ?? 'right';
  // the words are in the pattern's own terms, so that they match the paper beside them; someone who
  // set the app to UK terms, or switched here, reads those
  const textTerms: Terms = pattern.meta.terms === 'UK' ? 'UK' : 'US';
  const ownTerms: Terms = settingTerms === 'UK' ? 'UK' : textTerms;
  const terms: Terms = P.terms ?? ownTerms;
  const switchTerms = () => { const t: Terms = terms === 'US' ? 'UK' : 'US'; setPref({ terms: t === ownTerms ? undefined : t }); };

  const fitted = useRef(false);
  const [focused, setFocused] = useState(0);
  useEffect(() => {
    const on = () => setFocused((n) => n + 1);
    window.addEventListener('focus', on);
    return () => window.removeEventListener('focus', on);
  }, []);

  // create / reconcile saved progress once storage is read
  useEffect(() => {
    if (!hydrated) return;
    // each of these looks at what is stored at that moment: another tab may have moved on
    const fresh = () => newProgress(id, pattern, Date.now(), P.granularity);
    if (!saved) { setSaved((cur) => cur ?? fresh()); return; }
    // a record saved before colour steps (v1, issue M13): read as v2 and written back only once read;
    // one that cannot be read starts afresh
    if (saved.v !== 2) { setSaved((cur) => (cur && cur.v === 2 ? cur : migrateProgress(cur) ?? fresh())); return; }
    if (saved.textHash !== hash || saved.nodeCount !== N || saved.nodeIndex > N) {
      // two tabs with different versions of one pattern must not keep moving the pointer to and
      // fro: after the first time, only the one in use does it
      if (fitted.current && !document.hasFocus()) return;
      fitted.current = true;
      const now = Date.now();
      const r = reconcile(saved, pattern, now);
      setSaved((cur) => (cur && cur.v === 2 && (cur.textHash !== hash || cur.nodeCount !== N || cur.nodeIndex > N) ? reconcile(cur, pattern, now).progress : cur));
      if (r.message) toast(r.message, { ms: 9000 });
    }
  }, [hydrated, saved, hash, N, focused]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = saved && saved.v === 2 && saved.textHash === hash && saved.nodeCount === N ? saved : null;
  const granularity = p?.granularity ?? P.granularity;
  const list: StepList = useMemo(() => buildSteps(pattern, { granularity, terms, ast }), [pattern, granularity, terms, ast]);
  const nodeIndex = p?.nodeIndex ?? 0;
  const si = stepAt(list, nodeIndex);
  const step: Step | undefined = list.steps[si];
  const pos = positionOf(list, graph, nodeIndex);
  const finished = pos.finished;
  const place = useMemo(() => placeAt(list, graph, nodeIndex), [list, graph, nodeIndex]);
  const text = useMemo(() => sayPlace(graph, list, place, terms, hand), [graph, list, place, terms, hand]);
  const toSew = useMemo(() => (finished ? sewingSteps(pattern) : []), [finished, pattern]);
  // the end-of-round prompt, stored so a reload at a checkpoint still asks to count (I4); it only
  // applies while the pointer is still where that round's last tap left it
  const [savedCp, setSavedCp] = usePersistentState<SavedCheckpoint | null>(checkpointKey(id), null);
  const checkpoint = p && savedCp && savedCp.hash === hash && savedCp.nodeIndex === p.nodeIndex && graph.rounds[savedCp.round] ? savedCp.round : null;
  const setCheckpoint = useCallback((cp: { round: number; nodeIndex: number } | null) => {
    setSavedCp((cur) => (cp ? { ...cp, hash } : cur === null ? cur : null));
  }, [setSavedCp, hash]);
  const awake = P.awake ?? true;
  const wake = useWakeLock(awake);

  // yarn still to work from here (the panel's yarn choice for this weight is shared)
  const yParams = useStitchParams(pattern).selected as unknown as ParamSet;
  const yChoice = useYarnFor(yParams);
  const yarnRes = useMemo(() => resolveYarn(yParams, yChoice.spec), [yParams, yChoice.spec]);
  const yarnLengths = useMemo(() => nodeLengths(graph, yParams, yarnRes), [graph, yParams, yarnRes]);
  const yarnLeft = useMemo(() => remainingFromLengths(graph, yarnLengths, nodeIndex, yarnRes), [graph, yarnLengths, nodeIndex, yarnRes]);
  const ballM = (yarnRes.ballGrams * yarnRes.metersPer100g) / 100;
  const yarnHeadsUp = !finished && yarnLeft.nextBreak && (yarnLeft.nextBreak.metersUntil <= 0.15 * ballM || yarnLeft.nextBreak.round <= pos.round + 1)
    ? yarnLeft.nextBreak : undefined;

  // projects (spec/project.md 5): the piece the pointer is in
  const pieces = graph.pieces;
  const pieceIx = pieces ? (graph.rounds[step?.round ?? pos.round]?.piece ?? 0) : undefined;
  const pieceInfo = pieceIx !== undefined ? list.pieces?.[pieceIx] : undefined;
  const rl = (r: number) => { const Rr = graph.rounds[r]; const Pc = pieces?.[Rr?.piece ?? -1]; return Pc ? `${Pc.name} · ${Rr.label}` : Rr?.label ?? ''; };

  // keep the "continue" index up to date
  useEffect(() => {
    if (!p) return;
    void writeIndexEntry({
      id, title, fraction: pos.pieceFraction, finished,
      where: finished ? 'Finished' : `${rl(pos.round)} · ${pos.done} / ${pos.total}`,
      updatedAt: p.updatedAt,
    });
  }, [p?.nodeIndex, p?.updatedAt, title]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = useCallback((fn: (s: CounterProgress) => CounterProgress) => {
    setSaved((prev) => (prev && prev.textHash === hash ? fn(prev) : prev));
  }, [setSaved, hash]);

  const feedback = (kind: 'tick' | 'round') => {
    if (P.haptics) vibrate(kind === 'tick' ? 12 : [30, 60, 30]);
    if (P.sound) click(kind);
  };

  // ---- "I have lost my place", "my count is different"
  const [lostOpen, setLostOpen] = useState(false);
  const [tapping, setTapping] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [countOpen, setCountOpen] = useState<number | null>(null);
  const [hint, setHint] = useState<{ h: Hint; round: number } | null>(null);
  const [overview, setOverview] = useState(false);
  const cpAt = useRef(-1e9);
  const settle = () => { setPicked(null); setTapping(false); setHint(null); };

  const colorStep = checkpoint === null && p ? colorStepAt(p, list) : undefined;
  const spoken = (at: CounterProgress, cp: number | null) => {
    // what the screen will say after this tap
    if (cp !== null) {
      const e = roundEnd(pattern, cp, terms, list.rounds[cp]?.line);
      return `${roundName(graph, cp)} done. ${e.total ? `You must have ${e.total} stitches. ` : ''}${e.todo.map((t) => t.text).join(' ')}`;
    }
    const c = colorStepAt(at, list);
    if (c) return `Change to ${c.name}.`;
    const pl = placeAt(list, graph, at.nodeIndex), t = sayPlace(graph, list, pl, terms, hand);
    if (!t) return 'Finished. Fasten off and weave in the ends.';
    // in a run only the number: the sentence was said when it began
    return pl.run && pl.run.done > 0 ? `${t.left} to go` : t.now.words;
  };
  const goNext = (all = false) => {
    if (!p) return;
    settle();
    // (a second tap that came with the first must not wipe the end of the round off the screen)
    if (checkpoint !== null && performance.now() - cpAt.current < 450) return;
    if (checkpoint !== null) { setCheckpoint(null); feedback('tick'); if (P.speak) say(spoken(p, null), terms); return; }
    if (!step) return;
    const now = Date.now(), after = advance(p, list, graph, now, all);
    if (after === p) return;
    update((s) => advance(s, list, graph, now, all));
    const ends = after.nodeIndex > p.nodeIndex && after.nodeIndex > graph.rounds[step.round].last;
    const cp = ends && after.nodeIndex < N ? step.round : null;
    if (cp !== null) { cpAt.current = performance.now(); setCheckpoint({ round: cp, nodeIndex: after.nodeIndex }); }
    feedback(ends ? 'round' : 'tick');
    if (P.speak) say(spoken(after, cp), terms);
  };
  const goBack = () => {
    if (!p) return;
    settle();
    // from the end-of-round card back to the round's last stitch, as before
    setCheckpoint(null);
    const now = Date.now();
    update((s) => back(s, list, graph, now));
    if (P.speak) say(spoken(back(p, list, graph, now), null), terms);
  };
  const doUndo = () => {
    if (!p?.history.length) return;
    settle();
    setCheckpoint(null);
    update((s) => undoProgress(s, graph, Date.now()));
  };
  const setGran = (g: Granularity) => {
    update((s) => setGranularity(s, g, Date.now()));
    setPref({ granularity: g });
  };
  const jumped = (where: string) => toast(where, { action: { label: 'Undo', onClick: () => update((s) => undoProgress(s, graph, Date.now())) } });
  const jumpRound = (r: number) => {
    settle(); setCheckpoint(null);
    update((s) => jumpToRound(s, graph, r, Date.now()));
    jumped(`Jumped to ${rl(r)}`);
  };
  const goOnFrom = (node: number) => {
    settle(); setCheckpoint(null); setOverview(false);
    if (node === nodeIndex) return;
    update((s) => jumpToNode(s, graph, node, Date.now()));
    const at = graph.nodes[Math.min(node, N - 1)];
    jumped(`Going on in ${roundName(graph, at.round)}`);
  };

  const tap = useTapSwipe(() => goNext(), (dir) => (dir < 0 ? goNext() : goBack()));
  useKeys((e) => {
    // (arrow keys in a row of choices move the choice)
    if (e.defaultPrevented) return;
    // Space / Enter on a focused button or link activate it instead
    const onControl = !!(e.target as HTMLElement | null)?.closest?.('button, a, [role="radio"]');
    if (e.key === 'ArrowRight' || ((e.key === ' ' || e.key === 'Enter') && !onControl)) { e.preventDefault(); goNext(e.shiftKey); }
    else if (e.key === 'ArrowLeft' || (e.key === 'Backspace' && !onControl)) { e.preventDefault(); goBack(); }
    else if ((e.key === 'z' && e.ctrlKey) || e.key === 'u') { e.preventDefault(); doUndo(); }
    else if (e.key === 'Escape') settle();
  });
  useEffect(() => hush, []);

  // dialogs
  const [roundsOpen, setRoundsOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  // during the end-of-round check, the header still shows the round just finished
  const shownRound = checkpoint ?? pos.round;
  const R = graph.rounds[shownRound];
  const shownDone = checkpoint !== null ? R.stitchCount : pos.done;
  const curRound = step?.round ?? pos.round;
  const end = checkpoint !== null ? roundEnd(pattern, checkpoint, terms, list.rounds[checkpoint]?.line) : undefined;
  const left = p && !finished ? roundTimeLeft(p, graph, nodeIndex) : undefined;
  const note = p?.notes[curRound];
  // the written line speaks the language of the steps; the text as it was written is one tap away
  const mixedTerms = textTerms !== terms;
  const [original, setOriginal] = useState(false), showsText = wide || view === 'words';
  // (a very large pattern takes a second or so: after the counter is there)
  const [settled, setSettled] = useState(N < 8000);
  useEffect(() => { if (settled) return; const t = setTimeout(() => setSettled(true), 400); return () => clearTimeout(t); }, [settled]);
  const inSteps = useMemo(() => (mixedTerms && showsText && settled ? writtenIn(pattern, list, terms, ast) : null), [mixedTerms, showsText, settled, pattern, list, terms, ast]);
  const line = inSteps && !original ? inSteps : asWritten(pattern, list), at = line.rounds[curRound], here = line.steps[si];
  const lines = at ? { from: at.line, to: at.endLine ?? at.line } : undefined;
  const notationText = line.text;
  const lineSays = !mixedTerms ? `as written, in ${textTerms} terms` : line === inSteps ? `shown in ${terms} terms, written in ${textTerms}` : `as written, in ${textTerms} terms; steps in ${terms}`;
  const otherWay = inSteps && <button type="button" className="ctr-termsbtn" onClick={() => setOriginal(!original)}>{original ? `Show in ${terms} terms` : 'Show as written'}</button>;
  // (only where the pattern itself writes a repeat: a likeness the app finds by itself is no help in counting)
  const written = useMemo(() => { const i = step ? list.rounds[step.round] : undefined; return !list.fromNotation || (!!i && list.steps.slice(i.firstStep, i.lastStep + 1).some((x) => x.repeatSrc)); }, [list, step?.round]); // eslint-disable-line react-hooks/exhaustive-deps
  // (the ring and the slip stitches before a round's first stitch belong to no repeat)
  const repeat = written && step && step.countBefore + step.counts > 0 ? step.repeat : undefined;

  // colours (notation.md 3.10): the yarn of the current step, a change step, yarn left per colour
  const palette = pattern.meta.palette ?? [];
  const hexOf = (k?: string) => palette.find((e) => e.key === k)?.hex ?? YARN_FALLBACK;
  const nameOf = (k?: string) => { const e = palette.find((x) => x.key === k); return e && e.name !== k ? `${k} ${e.name}` : k ?? ''; };
  const curColor = step?.color;
  // a change of yarn at the start of a step is a step of its own (v2, issue M13), confirmed with a
  // tap; one inside a step (a round step) stays a note on that step, and a confirmed one is not repeated
  const change = checkpoint === null && !colorStep && step?.colorChange && (step.colorChange.at > step.first || step.colorChange.at === 0) ? step.colorChange : undefined;
  // a round that opens with a banner (a round of reverse sc, notation.md 3.14): shown on the
  // end-of-round check before it and on the round's first step
  const curInfo = step ? list.rounds[step.round] : undefined;
  const roundBanner = checkpoint === null && curInfo?.banner && si === curInfo.firstStep ? curInfo.banner : undefined;
  const nextBanner = checkpoint !== null ? list.rounds[checkpoint + 1]?.banner : undefined;
  const nextRound = checkpoint !== null ? end?.next : undefined;

  // (one step per stitch, for naming a tapped stitch; only built when one is tapped)
  const single = useRef<{ of: unknown; terms: Terms; list: StepList } | null>(null);
  function stitchList(): StepList {
    if (single.current?.of !== pattern || single.current.terms !== terms) single.current = { of: pattern, terms, list: buildSteps(pattern, { granularity: 'stitch', terms, ast }) };
    return single.current.list;
  }

  // ---- the picture: at the end of a round it still shows the round just done, before it is turned
  const layout = useLayoutSoon(pattern, view !== 'words' || tapping || !!hint);
  const shownPlace: Place = useMemo(() => {
    if (checkpoint === null) return place;
    const { now: _n, step: _s, whole: _w, run: _r, next: _x, nextStep: _y, ...rest } = place;
    return { ...rest, into: [] };
  }, [place, checkpoint]);
  const seatFrom = checkpoint !== null ? graph.rounds[checkpoint]?.last : undefined;
  const look = useMemo(() => (hint ? new Set(hint.h.nodes) : undefined), [hint]);
  // a hint about a stitch or two is shown close up, one about many in the whole piece
  const lookAt = useMemo(() => (hint && hint.h.nodes.length <= 4 ? { first: hint.h.nodes[0], last: hint.h.nodes[hint.h.nodes.length - 1] } : undefined), [hint]);
  const searching = tapping || !!hint;
  const position = place.now && checkpoint === null ? positionAt(graph, list, place.now) : undefined;
  const pictureView: Exclude<AlongView, 'words'> | null = view === 'words' ? (tapping || hint ? 'chart' : null) : tapping || hint ? 'chart' : view;
  const label = `${pictureView === '3d' ? 'The piece in 3D' : 'Chart'}, ${roundName(graph, curRound)}. ${checkpoint === null && text ? text.now.words : ''}`;
  const picture = pictureView && (
    <div className="al-pic" data-view={pictureView} data-tapping={tapping || undefined} data-no-tap>
      {/* (not before the choice kept on the device is read: it may be 3D, or words only) */}
      {prefsRead && <Picture
        pattern={pattern} place={shownPlace} seatFrom={seatFrom} hand={hand} view={pictureView} round={curRound} overview={overview || tapping || (!!hint && !lookAt)} onOverview={(v) => { settle(); setOverview(v); }}
        look={look} lookAt={lookAt} picked={picked ?? undefined} onPick={(n) => { if (!hint) setPicked(n); }} reduced={reduced} label={label} layout={layout}
        onWords={() => setPref({ view: 'words' })} on3D={() => setPref({ view: '3d' })}
      />}
      {tapping && picked === null && <Bar onClose={settle}>Tap the stitch you made last. Drag and pinch to find it.</Bar>}
      {hint && <Bar onClose={settle}>{hint.h.text}</Bar>}
      {picked !== null && (
        <PickBar
          what={stepSaid(graph, stitchList(), stitchList().steps[picked], terms).words}
          where={`${roundName(graph, graph.nodes[picked].round)}, ${positionAt(graph, list, { first: picked, last: picked }).text.toLowerCase()}`}
          onMade={() => goOnFrom(picked + 1)} onNext={() => goOnFrom(picked)} onClose={() => setPicked(null)}
        />
      )}
    </div>
  );
  const viewSwitch = <SegmentedControl label="Show" options={VIEW_OPTIONS} value={view} onChange={(v) => { settle(); setOverview(false); setPref({ view: v }); }} className="al-viewseg" />;

  const wakeLabel = wake === 'unsupported' ? 'Keep screen on (not supported in this browser)' : wake === 'on' ? 'Screen stays on (tap to allow sleep)' : wake === 'denied' ? 'Keep screen on (the browser refused; tap to retry)' : 'Keep screen on';
  const speaks = speechSupported();

  const menuItems = [
    { label: pieces ? 'Jump to piece or round…' : `${jumpTo(graph)}…`, icon: 'grid' as const, onSelect: () => setRoundsOpen(true) },
    { label: 'Undo the last change', icon: 'undo' as const, disabled: !p?.history.length, onSelect: doUndo },
    { label: note ? `Edit note for ${graph.rounds[curRound]?.label}` : `Add a note to ${graph.rounds[curRound]?.label}`, icon: 'edit' as const, onSelect: () => setNoteOpen(true) },
    'separator' as const,
    { label: `Left-handed: ${hand === 'left' ? 'on' : 'off'}`, icon: 'move' as const, onSelect: () => setPref({ hand: hand === 'left' ? 'right' : 'left' }) },
    { label: `Stitch names: ${terms} (switch to ${terms === 'US' ? 'UK' : 'US'})`, icon: 'auto' as const, onSelect: switchTerms },
    { label: speaks ? `Read aloud: ${P.speak ? 'on' : 'off'}` : 'Read aloud (no voice here)', icon: 'info' as const, disabled: !speaks, onSelect: () => { const v = !P.speak; setPref({ speak: v }); if (v && p) say(spoken(p, checkpoint), terms); else hush(); } },
    { label: `Click sound: ${P.sound ? 'on' : 'off'}`, icon: 'sparkle' as const, onSelect: () => { const v = !P.sound; setPref({ sound: v }); if (v) click(); } },
    { label: vibrateSupported() ? `Vibrate on tap: ${P.haptics ? 'on' : 'off'}` : 'Vibrate (not possible here)', icon: 'counter' as const, disabled: !vibrateSupported(), onSelect: () => setPref({ haptics: !P.haptics }) },
    'separator' as const,
    { label: 'Open in the Editor', icon: 'edit' as const, onSelect: () => navigate(patternHref('editor', id)) },
    { label: 'Start over…', icon: 'trash' as const, danger: true, onSelect: () => setResetOpen(true) },
  ];

  const run = place.run;
  const doneLabel = finished ? 'Finished' : checkpoint !== null ? (nextRound !== undefined ? `Start ${roundName(graph, nextRound).replace(/^(Round|Row|Foundation)/, (w) => w.toLowerCase())}` : 'Go on') : colorStep ? 'Yarn changed' : 'Done, next';

  const foot = (
    <footer className="al-foot">
      <SegmentedControl label="Count by" options={countBy(isRow(graph, shownRound))} value={granularity} onChange={setGran} className="ctr-gran" />
      <button type="button" className="al-lostbtn" onClick={() => setLostOpen(true)}><Icon name="help" size={18} /><span>Lost?</span></button>
    </footer>
  );

  return (
    <div className="ctr-screen al" data-reduced={reduced || undefined} data-view={pictureView ?? 'words'} data-searching={searching || undefined} data-ready={(p && prefsRead) || undefined}>
      <div className="ctr-main">
        <header className="ctr-bar">
          <Link to="/counter" className="ctr-iconlink" aria-label="All counters"><Icon name="chevron-left" size={22} /></Link>
          <h1 className="ctr-title" title={title}>{title}</h1>
          <button
            type="button" className="ctr-toggle" aria-pressed={awake} disabled={wake === 'unsupported'} title={wakeLabel} aria-label={wakeLabel}
            onClick={() => setPref({ awake: !awake })}
          >
            <CtrIcon name={awake && wake === 'on' ? 'screen-on' : 'screen'} />
          </button>
          {speaks && (
            <button type="button" className="ctr-toggle" aria-pressed={!!P.speak} title="Read each step aloud" aria-label="Read each step aloud" onClick={() => { const v = !P.speak; setPref({ speak: v }); if (v && p) say(spoken(p, checkpoint), terms); else hush(); }}>
              <CtrIcon name={P.speak ? 'voice-on' : 'voice'} />
            </button>
          )}
          <Menu label="Counter options" items={menuItems} />
        </header>

        {pieceInfo && !finished && (
          <section className="ctr-piecehead" aria-label="Piece">
            <p className="ctr-piecehead__title">{pieceInfo.header}</p>
            {pieceInfo.sameAsText && (wide || !pictureView) && <p className="ctr-piecehead__same">{pieceInfo.sameAsText}</p>}
          </section>
        )}
        <section className="al-where" aria-label="Progress">
          <button type="button" className="ctr-roundbtn" onClick={() => setRoundsOpen(true)} aria-label={`${R?.label}, change round`}>
            <span className="ctr-roundbtn__label">{finished ? 'Finished' : R?.label}</span>
            <span className="ctr-roundbtn__of">of {pieces && R ? pieces[R.piece ?? 0].lastRound - pieces[R.piece ?? 0].firstRound + 1 : graph.rounds.length}</span>
            <Icon name="chevron-right" size={16} />
          </button>
          <div className="al-where__at">
            {finished ? <span>all rounds done</span> : checkpoint !== null ? <b>{shownDone} of {R.stitchCount}</b> : <b data-testid="along-position">{position?.text ?? ''}</b>}
          </div>
          <div className="al-bars">
            <div className="al-bar" role="progressbar" aria-label={`${R?.label ?? ''} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((checkpoint !== null ? 1 : pos.nodeFraction) * 100)}><span style={{ width: `${(checkpoint !== null ? 1 : pos.nodeFraction) * 100}%` }} /></div>
            <div className="al-bar al-bar--piece" role="progressbar" aria-label="Whole piece" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos.pieceFraction * 100)}><span style={{ width: `${pos.pieceFraction * 100}%` }} /></div>
          </div>
          <p className="al-where__piece">
            <span>{Math.round(pos.pieceFraction * 100)}% of the {pieces ? `project · piece ${(pieceIx ?? 0) + 1} of ${pieces.length}` : 'piece'}
              {left !== undefined && checkpoint === null && <> · {left < 60000 ? 'under a minute' : `~${fmtDuration(left)}`} left in round</>}</span>
            {curColor && !finished && <span className="ctr-colour" title={`Working in ${nameOf(curColor)}`}><i style={{ background: hexOf(curColor) }} aria-hidden="true" />{nameOf(curColor)}</span>}
            {repeat && !finished && checkpoint === null && <b className="ctr-rep">repeat {repeat.index} of {repeat.total}</b>}
          </p>
        </section>

        {!beside && <div className="al-head">{viewSwitch}{ALONG_IS_NEW && <NewBadge />}</div>}
        {!beside && picture}

        {!beside && !pictureView && notationText && lines && (
          <div className="ctr-src-wrap">
            {mixedTerms && <p className="ctr-terms" data-terms-note><span>{lineSays[0].toUpperCase() + lineSays.slice(1)}</span>{otherWay}</p>}
            <NotationLine strip text={notationText} lines={[{ ...lines, key: curRound }]} hl={here?.src} rep={here?.repeatSrc} label={`Round, ${lineSays}`} />
          </div>
        )}
        {!pictureView && !finished && (
          <div className="ctr-yarn" title={`Likely ${formatRange(yarnLeft.net.metersLow, yarnLeft.net.metersHigh, yChoice.units)} (${yarnStatusWords(yarnRes.status === 'calibrated' ? 'calibrated' : 'nominal')})`}>
            Yarn left to work: ≈ {formatLength(yarnLeft.net.meters, yChoice.units)} <span>({formatMass(yarnLeft.net.grams!, yChoice.units)})</span>
            {yarnLeft.byColor && (
              <span className="ctr-yarn__colours">
                {Object.entries(yarnLeft.byColor).filter(([, m]) => m > 0).map(([k, m]) => (
                  <span key={k}><i style={{ background: hexOf(k) }} aria-hidden="true" />{k === 'main' ? 'main' : k} {formatLength(m, yChoice.units)}</span>
                ))}
              </span>
            )}
          </div>
        )}
        {note && (
          <button type="button" className="ctr-note" onClick={() => setNoteOpen(true)}>
            <Icon name="edit" size={16} /><span>{note}</span>
          </button>
        )}
        {yarnHeadsUp && checkpoint !== null && (
          <div className="ctr-yarnwarn" role="status">
            <Icon name="info" size={16} />
            <span>Heads-up: a {formatMass(yarnRes.ballGrams, yChoice.units)} ball runs out in about {formatLength(yarnHeadsUp.metersUntil, yChoice.units)}{yarnHeadsUp.round !== pos.round ? <>, around {yarnHeadsUp.label}</> : ' — in this round'} (if you started with a full ball). Have the next one ready.</span>
          </div>
        )}

        <div className="ctr-tap al-tap" {...tap} data-state={finished ? 'finished' : checkpoint !== null ? 'checkpoint' : colorStep ? 'colour' : 'step'} data-long={end?.todo.some((t) => t.kind === 'piece' || t.kind === 'sew') || undefined}>
          {finished ? (
            <div className="ctr-done">
              {!pictureView && <div className="ctr-done__badge"><Icon name="check" size={40} /></div>}
              <p className="ctr-done__title">Finished!</p>
              <p className="ctr-done__body">{toSew.length ? 'Every piece is made. Now sew them together:' : 'Fasten off and weave in the ends.'}{p && <> Worked over {fmtDuration(p.updatedAt - p.startedAt)}.</>}</p>
              {toSew.length > 0 && <ol className="ctr-sew" data-testid="ctr-sew">{toSew.map((t) => <li key={t}>{t}</li>)}</ol>}
            </div>
          ) : checkpoint !== null && end ? (
            <EndWords end={end} name={roundName(graph, checkpoint)} note={p?.notes[checkpoint + 1]} banner={nextBanner} onDifferent={() => setCountOpen(checkpoint)} />
          ) : colorStep ? (
            <>
              <div className="ctr-now ctr-colourstep">
                <i className="ctr-colourstep__swatch" style={{ background: colorStep.hex ?? YARN_FALLBACK }} aria-hidden="true" />
                <p className="al-words__now is-2" aria-live="polite">Change to {colorStep.key}{colorStep.name !== colorStep.key ? ` (${colorStep.name})` : ''}</p>
              </div>
              <p className="ctr-now__meta"><span>Finish the last stitch with the new yarn, or join it here</span></p>
              {text && <p className="al-next"><span className="al-next__k">next</span> {text.now.words}</p>}
            </>
          ) : text ? (
            <NowWords
              text={text} banner={roundBanner} shortFirst={granularity === 'round'}
              change={change && (
                <p className="ctr-change" role="status">
                  <i style={{ background: change.hex ?? YARN_FALLBACK }} aria-hidden="true" />
                  <span>Change to <b>{change.key}</b>{change.name !== change.key ? ` (${change.name})` : ''}{change.at > step!.first ? ' during this step' : ''}</span>
                </p>
              )}
            />
          ) : null}
        </div>

        {/* (not inside the zone for taps and swipes: a drag that turns the piece would count) */}
        {finished && <GrowButton className="film-done" pattern={pattern} title={title} badge />}

        <div className="al-go">
          <button type="button" className="al-back" onClick={goBack} disabled={!p || (nodeIndex === 0 && checkpoint === null)} aria-label="Back one step">
            <CtrIcon name="back" size={26} /><span>Back</span>
          </button>
          {finished ? <button type="button" className="al-again" onClick={() => setResetOpen(true)}>Start over</button> : (
            <button type="button" className="al-done" data-long={doneLabel.length > 16 || undefined} onClick={(e) => { goNext(); if (e.detail) (e.currentTarget as HTMLButtonElement).blur(); }} disabled={!p}>
              <Icon name="check" size={28} /><span>{doneLabel}</span>
            </button>
          )}
          {!finished && checkpoint === null && !colorStep && run && run.count - run.done > 1 && (
            <button type="button" className="al-all" onClick={(e) => { goNext(true); if (e.detail) (e.currentTarget as HTMLButtonElement).blur(); }}>
              <b>All {run.count - run.done}</b><span>done</span>
            </button>
          )}
        </div>

        {!lying && foot}
      </div>

      {beside && (
        <aside className="ctr-side" aria-label="Chart and pattern">
          <div className="al-head">{viewSwitch}{ALONG_IS_NEW && <NewBadge />}</div>
          {picture}
          {notationText && (wide || !pictureView) && (
            <div className="ctr-card">
              <h2 className="ctr-card__title">Pattern <small data-terms-note>{lineSays}</small>{otherWay && <> {otherWay}</>}</h2>
              <NotationLine
                text={notationText}
                lines={line.rounds.map((src, r) => (src ? { from: src.line, to: src.endLine ?? src.line, current: r === curRound, key: r } : null)).filter((x, i, a) => x && a.findIndex((y) => y && y.from === x.from) === i) as { from: number; to: number; current?: boolean; key: number }[]}
                hl={here?.src}
                rep={here?.repeatSrc}
                label={`Pattern, ${lineSays}`}
              />
            </div>
          )}
          {lying ? foot : <div className="al-sidefoot">
            <div className="ctr-card">
              <YarnPanel pattern={pattern} params={yParams} compact title="Yarn" />
            </div>
            <div className="ctr-card">
              <h2 className="ctr-card__title">Note for {graph.rounds[curRound]?.label}</h2>
              <NoteEditor key={curRound} value={p?.notes[curRound] ?? ''} rows={2} onSave={(t) => update((s) => setNote(s, curRound, t, Date.now()))} />
            </div>
          </div>}
        </aside>
      )}

      <Dialog open={roundsOpen} onClose={() => setRoundsOpen(false)} title={jumpTo(graph)} sheet>
        <ul className="ctr-rounds">
          {graph.rounds.map((Rr, r) => {
            const done = Rr.last >= 0 && nodeIndex > Rr.last;
            const cur = r === curRound && !finished;
            return (
              <li key={r}>
                <button type="button" className="ctr-rounds__btn" aria-current={cur || undefined} onClick={() => { setRoundsOpen(false); if (!cur) jumpRound(r); }} disabled={Rr.first < 0}>
                  <span className="ctr-rounds__label">{rl(r)}</span>
                  <span className="ctr-rounds__count">{Rr.stitchCount} sts</span>
                  {p?.notes[r] && <Icon name="edit" size={14} aria-label="has a note" />}
                  <span className="ctr-rounds__state">{cur ? 'here' : done ? <Icon name="check" size={16} aria-label="done" /> : ''}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Dialog>

      <LostDialog
        open={lostOpen} onClose={() => setLostOpen(false)} graph={graph} list={list} round={checkpoint ?? curRound} made={checkpoint !== null ? graph.rounds[checkpoint].stitchCount : pos.done}
        canTap={N <= MAX_CHART_NODES} onTap={() => { setLostOpen(false); settle(); setTapping(true); }} onGo={(n) => { setLostOpen(false); goOnFrom(n); }}
        onCount={() => { setLostOpen(false); setCountOpen(checkpoint ?? (curRound > 0 && pos.done === 0 ? curRound - 1 : curRound)); }}
      />
      <CountHelp
        open={countOpen !== null} onClose={() => setCountOpen(null)} graph={graph} round={countOpen ?? 0} terms={terms} canShow={N <= MAX_CHART_NODES}
        onShow={(h) => { const r = countOpen ?? 0; setCountOpen(null); setPicked(null); setTapping(false); setHint({ h, round: r }); }}
      />

      <NoteDialog
        open={noteOpen}
        label={graph.rounds[curRound]?.label ?? ''}
        value={p?.notes[curRound] ?? ''}
        onClose={() => setNoteOpen(false)}
        onSave={(t) => update((s) => setNote(s, curRound, t, Date.now()))}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Start over?"
        body="The counter goes back to the first stitch. Your notes are kept, and Undo brings your place back."
        confirmLabel="Start over"
        danger
        onConfirm={() => { settle(); setCheckpoint(null); update((s) => resetProgress(s, graph, Date.now())); }}
        onClose={() => setResetOpen(false)}
      />
    </div>
  );
}

/** A line over the foot of the picture, with a way to close it. */
function Bar({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="al-barline" role="status"><p>{children}</p><button type="button" className="ui-iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" size={20} /></button></div>
  );
}

/** A stitch was tapped in the chart: which one it is, and whether it is made or comes next (nobody has to wonder whether it was 14 or 15). */
function PickBar({ what, where, onMade, onNext, onClose }: { what: string; where: string; onMade: () => void; onNext: () => void; onClose: () => void }) {
  return (
    <div className="al-barline al-pick" role="dialog" aria-label="Go on from this stitch">
      <p><b>{what}</b><span>{where}</span></p>
      <button type="button" className="ui-iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" size={20} /></button>
      <div className="al-pick__acts">
        <Button size="sm" variant="primary" onClick={onMade}>I made this one last</Button>
        <Button size="sm" onClick={onNext}>This one is next</Button>
      </div>
    </div>
  );
}

function NoteEditor({ value, onSave, rows = 3 }: { value: string; onSave: (t: string) => void; rows?: number }) {
  // kept with the counter on every key, so a note is never left unsaved; `value` changes on its own
  // only when another tab wrote the note
  const [t, setT] = useState(value);
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); setT(value); }
  return (
    <textarea
      className="ctr-notearea"
      aria-label="Note for this round"
      value={t}
      placeholder="e.g. changed to the blue ball here"
      rows={rows}
      onChange={(e) => { setT(e.target.value); onSave(e.target.value); }}
    />
  );
}

function NoteDialog({ open, label, value, onClose, onSave }: { open: boolean; label: string; value: string; onClose: () => void; onSave: (t: string) => void }) {
  const [t, setT] = useState(value);
  useEffect(() => { if (open) setT(value); }, [open, value]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Note for ${label}`}
      sheet
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => { onSave(t); onClose(); }}>Save note</Button></>}
    >
      <textarea className="ctr-notearea" aria-label={`Note for ${label}`} value={t} onChange={(e) => setT(e.target.value)} rows={4} placeholder="e.g. changed to the blue ball here" autoFocus />
    </Dialog>
  );
}

