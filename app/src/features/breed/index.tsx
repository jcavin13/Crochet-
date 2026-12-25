// The page where designs have young (#/breed): two parents, a litter of six, and on from there. ?a=dragon&b=bunny&n=3 opens a litter, ?baby=<id> one of it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DesignerHeader } from '@/app/DesignerHeader';
import type { GeneratorCall } from '@/app/frozen/key';
import { patternHref } from '@/app';
import { toastWhenSaved } from '@/app/savedToast';
import { usePageTerms } from '@/app/pageTerms';
import { ANIMAL_GENERATOR_VERSION, animalInTerms } from '@/core/animal';
import { designInTerms } from '@/core/notation';
import { BREED_VERSION, DOILY_THREAD, inOrder, LAST_LITTER, LITTER } from '@/core/breed';
import { paramSetById } from '@/core/params';
import { STATE_KEY as ANIMALS_KEY, initialAnimalsState } from '@/features/animals/state';
import { saveDesignText } from '@/features/designer/DoilyDesigner';
import { SeedNote } from '@/features/designer/contract';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { initialState as DOILY_START, type DesignerState } from '@/features/designer/state';
import { setPersistent, usePersistentState } from '@/store';
import { Button, Dialog, Icon, Page, SegmentedControl, toast } from '@/ui';
import { Detail } from './Detail';
import { nameOf, Portrait, type Album } from './Picture';
import { Picker } from './Picker';
import { birthplace, cleanBreed, fromLink, initialBreed, lucky, pairOf, STATE_KEY, withPair, type BreedState } from './state';
import { useNursery, type Face, type Litter } from './useLitter';
import type { Seen } from './work';
import '@/features/designer/designer.css';
import '@/features/hats/hats.css';
import '@/features/sim/sim.css';
import './breed.css';

const INITIAL = initialBreed();

export default function BreedPageRoute() {
  const [raw, setRaw, hydrated] = usePersistentState<BreedState>(STATE_KEY, INITIAL), [params, setParams] = useSearchParams(), state = useMemo(() => cleanBreed(raw), [raw]), [which, setWhich] = useState<number>();
  const link = params.toString(), done = useRef('');
  useEffect(() => {
    if (!link) { done.current = ''; return; }
    if (!hydrated || done.current === link) return;
    done.current = link;
    const got = fromLink(params, state);
    if (got) { setRaw(got.state); setWhich(got.which); } else toast('That link names nobody this page knows.', { tone: 'error' });
    setParams(new URLSearchParams(), { replace: true });
  }, [hydrated, link, params, setParams, setRaw, state]);
  if (!hydrated || link) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <Breeding state={state} store={setRaw} first={which} />;
}

function Breeding({ state, store, first }: { state: BreedState; store: (s: BreedState) => void; first?: number }) {
  const navigate = useNavigate(), pair = pairOf(state), [hist, setHist] = useState<History<BreedState>>(() => historyOf(state)), [picking, setPicking] = useState<'a' | 'b' | null>(null), [open, setOpen] = useState<number | null>(null), asked = useRef(first);
  const go = useCallback((h: History<BreedState>) => { setHist(h); store(h.present); }, [store]);
  const commit = useCallback((s: BreedState, show: number | null = null) => { setOpen(show); go(record(hist, s)); }, [go, hist]);
  const { litter, face, want } = useNursery(state.of, pair, state.own), album = useMemo<Album>(() => ({ face, want, own: state.own }), [face, want, state.own]);
  // a link to one of them: opened as soon as it is there
  const here = asked.current ? litter.babies[asked.current - 1] : null;
  useEffect(() => { if (here && asked.current) { setOpen(asked.current - 1); asked.current = undefined; } }, [here]);
  const shown = open === null ? null : litter.babies[open] ?? null;

  const terms = usePageTerms('breed'), text = (s: Seen) => (s.of === 'animals' ? animalInTerms(s.made.plan.text, terms) : designInTerms(s.text, terms));
  const save = (s: Seen) => {
    const bred = { id: s.id, version: BREED_VERSION }, call: GeneratorCall = s.of === 'animals' ? { generator: 'animal', input: { design: s.design, terms, version: ANIMAL_GENERATOR_VERSION, bred } } : { generator: 'doily', input: { spec: s.spec, params: paramSetById(DOILY_THREAD), bred } };
    const id = saveDesignText(text(s), { call }); void toastWhenSaved(id, `${s.title} is in My patterns`, { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } });
  };
  const copy = (query: string, what: string) => { const url = `${window.location.origin}${window.location.pathname}#/breed?${query}`; navigator.clipboard.writeText(url).then(() => toast(`The link to ${what} is copied.`), () => toast('Could not copy the link.', { tone: 'error' })); };
  const share = (s: Seen) => (s.id.includes('own-') ? toast('This family began with a design of your own, which a link cannot carry. Save it and share the pattern instead.', { ms: 7000 }) : copy(`baby=${encodeURIComponent(s.id)}`, s.title));
  const openIn = async (s: Seen) => {
    // (straight into the designer as it was left last: the design is the page's own from then on)
    if (s.of === 'animals') { await setPersistent(ANIMALS_KEY, { ...initialAnimalsState(), view: 'make' as const, begun: true, design: s.design }); navigate('/animals'); return; }
    const d: DesignerState = { ...DOILY_START, kind: 'doily', mode: 'guided', symmetry: s.spec.symmetry, rounds: s.spec.rounds, title: s.title, lacy: s.spec.style?.lacy ?? 0.6, heights: s.spec.style?.heights ?? DOILY_START.heights, mirror: s.spec.mirror, engine: s.spec.engine, presetId: undefined, paramsId: DOILY_THREAD };
    await setPersistent('designer:state', d); navigate('/designer?kind=doily');
  };
  const toLitter = (id: string) => { const b = birthplace(state, id); if (b) commit(b.state, b.which - 1); };

  return <BreedView {...{ state, litter, album, commit }} onPick={setPicking} onOpen={setOpen} history={{ undo: hist.past.length ? () => { setOpen(null); go(undo(hist)); } : undefined, redo: hist.future.length ? () => { setOpen(null); go(redo(hist)); } : undefined }}
    onShare={() => ([pair.a, pair.b].some((x) => x.includes('own-')) ? toast('One of the parents is a design of your own, which a link cannot carry.') : copy(`a=${encodeURIComponent(pair.a)}&b=${encodeURIComponent(pair.b)}&n=${pair.n}`, 'this litter'))}>
    <Picker open={picking !== null} place={picking ?? 'a'} state={state} album={album} onClose={() => setPicking(null)} onPick={(id, s) => { const place = picking!; setPicking(null); commit(withPair(s ?? state, { [place]: id, n: 1 })); }} />
    <Dialog open={open !== null} onClose={() => setOpen(null)} sheet className="br-dialog br-dialog--one" title={shown?.seen.title ?? 'On its way…'}>
      {shown ? <Detail key={shown.seen.id} face={shown} parents={pair} album={album} act={{ onOpen: () => void openIn(shown.seen), onSave: () => save(shown.seen), onShare: () => share(shown.seen), onLitter: toLitter,
        onParent: (place) => { commit(withPair(state, { [place]: shown.seen.id, n: 1 })); toast(`${shown.seen.title} is a parent now.`); window.scrollTo({ top: 0 }); } }} />
        : litter.done ? <p>{litter.error ?? 'It could not be worked out.'}</p> : <p className="ht-note" role="status">This one is still being worked out.</p>}
    </Dialog>
  </BreedView>;
}

/** The page for what is there so far, without work of its own (page.test.tsx). */
export function BreedView({ state, litter, album, commit, onPick, onOpen, onShare, history, children }: {
  state: BreedState; litter: Litter; album: Album; commit: (s: BreedState) => void; onPick: (place: 'a' | 'b') => void; onOpen: (k: number) => void; onShare: () => void; history: { undo?: () => void; redo?: () => void }; children?: React.ReactNode;
}) {
  const pair = pairOf(state), animals = state.of === 'animals', next = (d: number) => commit(withPair(state, { n: pair.n + d })), ready = litter.babies.filter(Boolean).length;
  const how = <>
    <p>Pick two parents. Their litter is six babies, and every part of each comes from one parent or the other, now and then with a small surprise. Tap one to see who gave what.</p>
    <p>{animals ? 'Each is a whole pattern: the rounds are counted anew, and every part has its own place, however odd the animal.' : 'Each is a whole pattern: its layers come from both parents, and the rounds are solved again so that they lie flat.'}</p>
    <p>The same parents and the same number always give the same litter. A baby can be a parent in turn, so go on until you have something nobody has seen before.</p>
  </>;
  const parent = (place: 'a' | 'b') => (
    <button type="button" className="br-parent" onClick={() => onPick(place)} aria-label={`${place === 'a' ? 'First' : 'Second'} parent: ${nameOf(pair[place], album)}. Change`}>
      <Portrait id={pair[place]} album={album} as={inOrder(pair.a, pair.b)[0] === pair[place] ? 'a' : 'b'} /><span className="br-parent__name">{nameOf(pair[place], album)}</span><span className="br-parent__say">Change</span>
    </button>
  );
  return (
    <Page wide className="dz-page ht-page br-page">
      <DesignerHeader page="breed" how={how} surprise={{ onClick: () => commit(lucky(state)), title: 'Two parents and a litter by chance' }} history={history}
        picker={<SegmentedControl<BreedState['of']> label="What to breed" value={state.of} onChange={(of) => commit({ ...state, of })} options={[{ value: 'animals', label: 'Animals' }, { value: 'doilies', label: 'Doilies' }]} />} />
      <section className="br-parents" aria-label="The parents">{parent('a')}<span className="br-and" aria-hidden="true">×</span>{parent('b')}</section>
      <section aria-label="The litter" aria-busy={!litter.done || undefined}>
        <div className="br-bar">
          <h2 className="ht-h2">Litter {pair.n}</h2>
          <span className="br-bar__say" role="status">{litter.error ? '' : litter.done ? '' : `${ready} of ${LITTER} are here…`}</span>
          <span className="spacer" />
          {pair.n > 1 && <Button onClick={() => next(-1)} aria-label="The litter before"><Icon name="chevron-left" size={16} /></Button>}
          <Button variant="primary" icon="sparkle" disabled={pair.n >= LAST_LITTER} onClick={() => next(1)}>Another litter</Button>
        </div>
        {litter.error ? <p className="br-warn" role="alert"><Icon name="alert" size={18} /> <span>{litter.error}</span></p> : (
          <ul className="br-litter" data-of={state.of}>
            {litter.babies.map((b, k) => <li key={`${pair.n} ${k}`}>{b ? <Baby face={b} onOpen={() => onOpen(k)} /> : <span className="br-egg" data-gone={litter.done || undefined} aria-hidden="true"><i /></span>}</li>)}
          </ul>)}
        <div className="br-foot"><SeedNote seed={pair.n} what="Litter" /><Button size="sm" icon="copy" onClick={onShare}>Copy a link to this litter</Button></div>
      </section>
      {children}
    </Page>
  );
}

function Baby({ face, onOpen }: { face: Face; onOpen: () => void }) {
  const { seen } = face, odd = seen.gifts.find((g) => g.by === 'new'), [pet, kind] = seen.of === 'animals' ? seen.title.split(' the ') : [seen.title, ''];
  return (
    <button type="button" className="br-baby" onClick={onOpen} data-id={seen.id}>
      <span className="br-pic" data-lace={seen.of === 'doilies' || undefined}><img src={face.pic} alt="" decoding="async" /></span>
      <span className="br-baby__name">{pet}{kind && <small> the {kind}</small>}</span>
      {odd && <span className="br-baby__odd">Surprise: {odd.what}</span>}
    </button>
  );
}
