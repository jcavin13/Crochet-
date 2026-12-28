/** The animal page (#/animals): pick an animal, change it, see it stuffed in 3D beside the choices, and leave with the pattern. */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { GeneratorCall } from '@/app/frozen/key';
import { DesignerShell, elsewhere, TAB_WORDS } from '@/app/DesignerShell';
import { ANIMAL_GENERATOR_VERSION, animalInTerms, LOOKS, needsOf, ROLE_KEY, ROLES } from '@/core/animal';
import { GrowButton } from '@/features/film/GrowButton';
import { inked } from '@/features/film/inked';
import { SeedNote } from '@/features/designer/contract';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { Paper } from '@/features/designer/Paper';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { Button, Icon } from '@/ui';
import { Controls } from './Controls';
import { readPattern } from './ReadPattern';
import { Chart, EyesWarning, NeedsTab, PrintSheet, Written, type AnimalTab } from './Results';
import { Stage, useStage } from './Stage';
import { Designs, LuckyFold } from './Start';
import { change, cleanTitle, designOf, keepOf, length, pick, surprised, type AnimalsState } from './state';
import { useAnimal, useSurprise, type Shown } from './useAnimal';
import { SAFETY, SAFETY_SHORT, stands, STITCHED, STITCHED_SHORT } from './words';

/** Changes of one control within this time are one step for Undo (dragging a slider, typing a name). */
const TOGETHER_MS = 900;

/** What a saved animal keeps beside its text: the design, and the version of the designer that made it. */
export const callOf = (s: AnimalsState): GeneratorCall => ({ generator: 'animal', input: { design: designOf(s), terms: s.terms, version: ANIMAL_GENERATOR_VERSION } });

export function AnimalDesigner({ state, setState, before }: { state: AnimalsState; setState: (s: AnimalsState) => void; /** the page before a link opened this animal, for Undo */ before?: AnimalsState }) {
  const [hist, setHist] = useState<History<AnimalsState>>(() => (before ? record(historyOf(before), state) : historyOf(state))), histRef = useRef(hist); histRef.current = hist;
  const last = useRef<{ key?: string; at: number }>({ at: 0 });
  const go = useCallback((h: History<AnimalsState>) => { histRef.current = h; setHist(h); setState(h.present); }, [setState]);
  const commit = useCallback((s: AnimalsState, key?: string) => {
    // (from the first change on it is the person's own animal, also for a copy of the app that still opens with the sixteen: state.ts)
    const next: AnimalsState = { ...s, view: 'make', begun: true }, h = histRef.current, now = Date.now(), same = key !== undefined && key === last.current.key && now - last.current.at < TOGETHER_MS;
    last.current = { key, at: now };
    go(same && h.past.length ? { ...h, present: next, future: [] } : record(h, next));
  }, [go]);
  const step = useCallback((f: typeof undo) => { last.current = { at: 0 }; const h = f(histRef.current); if (h !== histRef.current) go(h); }, [go]);
  const back = useCallback(() => step(undo), [step]), again = useCallback(() => step(redo), [step]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null, k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y')) return;
      // a text field undoes its own typing
      if (t?.closest?.('textarea, input:not([type=range]):not([type=color]):not([type=checkbox])')) return;
      e.preventDefault(); if (k === 'y' || e.shiftKey) again(); else back();
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [back, again]);

  const design = useMemo(() => designOf(state), [state]), shown = useAnimal(design), next = useSurprise(useMemo(() => keepOf(state), [state]), !shown.drawing, shown.shop);
  // one step for Undo, like any other change
  const onSurprise = () => { const s = next(); commit(surprised(state, s.seed, s.design)); };
  return <AnimalPage state={state} commit={commit} shown={shown} onSurprise={onSurprise} undo={hist.past.length ? back : undefined} redo={hist.future.length ? again : undefined} />;
}

/** The page for what is known so far, without work of its own, so that it can be looked at in any state (page.test.tsx). */
export function AnimalPage({ state, commit, shown, onSurprise, tab: first = 'change', undo: onUndo, redo: onRedo }: { state: AnimalsState; commit: (s: AnimalsState, key?: string) => void; shown: Shown; onSurprise: () => void; /** the tab to begin with */ tab?: AnimalTab; undo?: () => void; redo?: () => void }) {
  const [tab, setTab] = useState<AnimalTab>(first), [picture, setPicture] = useState<string | null>(null), printed = useCallback(() => setPicture(null), []), frame = useRef<HTMLDivElement>(null), at = useStage(shown);
  const { made, error } = shown, plan = made?.plan, d = state.design, u = state.units, ready = shown.current && !!made, stood = plan ? stands(plan.design) : '';
  const text = useMemo(() => (made ? animalInTerms(made.plan.text, state.terms) : ''), [made, state.terms]), needs = useMemo(() => (plan ? needsOf(plan) : null), [plan]);
  // (the pattern below is written out when the choices have had their turn)
  const paper = useDeferredValue(useMemo(() => (made ? { made, text } : null), [made, text])), call = useMemo(() => callOf(state), [state]), { save, open } = useSaveOpen(text, { call });
  // what found no room on the face: any slider can bring that about, so it is said under the picture
  const crowded = ready ? plan!.notes.filter((n) => n.by === 'extras' && / no room for /.test(n.why)) : [];
  // while the next one is worked out, or if it cannot be made, the animal before is still there: the warning holds for both
  const stitched = d.eyes === 'stitched' && (!plan || plan.design.eyes === 'stitched');
  const wait = <p className="ds-small" role="status">Working it out…</p>;
  return (
    <DesignerShell<AnimalTab> page="animals" kind={d.cross ? 'a cross' : LOOKS[d.species].title.toLowerCase()} className="ht-page an-page" ready={ready}
      onCrochet={() => open('counter')} first={{ key: `animal, ${stitched ? 'stitched' : 'safety'} eyes`, body: <>{text && readPattern(text).before.map((t) => <p key={t}>{t}</p>)}{needs && <EyesWarning needs={needs} />}</> }}
      print={[{ label: 'The pattern', onSelect: () => setPicture((at.right && frame.current?.querySelector('canvas')?.toDataURL('image/png')) || '') }]} onSave={save} more={elsewhere(open, text)}
      piece={{ label: 'The animal', name: d.title.trim() || 'Your animal',
        line: shown.unchanged && !error ? <><span aria-hidden="true">Less than one stitch: nothing changes</span><span className="visually-hidden">That change is smaller than one stitch or round, so the pattern stays the same.</span></>
          : plan && `About ${length(plan.heightCm, u)} tall${stood && `, ${stood}`} · ${at.large ? 'too large to draw' : `${plan.makes.length} parts`}`,
        picture: <Stage state={state} shown={shown} at={at} frame={frame} />,
        corner: ready && made.shape && <GrowButton size="sm" className="ds-grow" pattern={inked(made.pattern, ROLES.map((r) => ({ mark: ROLE_KEY[r], color: d.colours[r] })))} title={d.title.trim() || undefined} solved={{ kind: 'stuffed', positions: made.shape.positions, network: made.shape.network, details: made.shape.report.toy?.details }} />,
        busy: at.words ? { words: at.words } : undefined, bad: error ? 'cannot be made' : crowded.length ? 'something left out' : undefined }}
      surprise={{ onClick: onSurprise }} history={{ undo: onUndo, redo: onRedo }}
      safety={{ short: stitched ? STITCHED_SHORT : SAFETY_SHORT, whole: <div className="an-safety"><p>{stitched ? STITCHED : SAFETY}</p>{d.eyes === 'safety' && <Button size="sm" onClick={() => commit(change(state, { eyes: 'stitched' }))}>Take stitched eyes</Button>}</div> }}
      notes={error ? <div className="an-trouble" role="alert"><p><Icon name="alert" size={16} /> <span><strong>This one cannot be made.</strong> {error}</span></p>{onUndo && <Button size="sm" onClick={onUndo}>Undo the last change</Button>}</div>
        : crowded.length > 0 ? <div className="an-said" role="status"><Icon name="info" size={16} /><ul>{crowded.map((n) => <li key={n.why}>{n.why}</li>)}</ul></div> : undefined}
      designs={<Designs now={d.cross ? undefined : d.species} onPick={(s) => commit(pick(state, s))} />}
      tab={tab} onTab={setTab} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Controls state={state} plan={shown.current ? plan ?? null : null} commit={commit} onTitle={(t) => commit(change(state, { title: cleanTitle(t) }), 'title')}
          surprise={<LuckyFold state={state} onState={commit} seed={state.seed !== undefined && <SeedNote seed={state.seed} what="Surprise" />} />} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: paper ? <Written made={paper.made} text={paper.text} ready={ready && paper.made === made} failed={!!error} terms={state.terms} units={u} /> : wait },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && (paper ? <Chart made={paper.made} /> : wait) },
        { id: 'needs', label: 'Materials', panel: tab === 'needs' && (paper ? <NeedsTab made={paper.made} units={u} /> : wait) },
      ]}
      how={<>
        <p>Pick an animal. Every part is worked in rounds, stuffed and sewn on; the page works out the rounds for the height and yarn you choose, and where each part goes.</p>
        <p>What you see in 3D is this pattern: every stitch of every part, stuffed firmly and set where the pattern says. The shape is worked out, not measured, so yours may lean or curve a little differently.</p>
        <p>Drag the picture to turn it, pinch or scroll to come closer. The arrows beside the animal turn it too.</p>
        <p>Sizes come from usual stitch sizes until you enter your own gauge.</p>
      </>}>
      {picture !== null && made && needs && <Paper mark="an-printing" onDone={printed}><PrintSheet made={made} text={text} needs={needs} units={u} terms={state.terms} picture={picture} /></Paper>}
    </DesignerShell>
  );
}
