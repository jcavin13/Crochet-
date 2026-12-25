/** The page of mathematical pieces (#/maths): pick one, change it, see it in 3D with its numbers, and leave with the pattern. */
import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DesignerHeader } from '@/app/DesignerHeader';
import type { GeneratorCall } from '@/app/frozen/key';
import { TermsNote } from '@/app/TermsNote';
import { useUndo } from '@/app/useUndo';
import { COLOUR_SETS, CORAL_FORMS, factsOf, MATHS_GENERATOR_VERSION, mostOf, NAMES, type Fact, type MathDesign, type PieceId } from '@/core/maths';
import { rewrite } from '@/core/notation';
import { paramsFile } from '@/core/params';
import { GrowButton } from '@/features/film/GrowButton';
import { ChartView } from '@/features/chart/ChartView';
import { copyText, useSaveOpen } from '@/features/designer/DoilyDesigner';
import { Paper } from '@/features/designer/Paper';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, Icon, Input, Page, SegmentedControl, Select, Slider, Tabs } from '@/ui';
import { pictureOf } from './pictures';
import { ReadMaths } from './ReadMaths';
import { Start } from './Start';
import { change, cleanTitle, newSeed, pick, sizeWords, type MathsState } from './state';
import { useMaths, type Shown } from './useMaths';
import { CURL_WORDS, FORM_WORDS, groupOf, seenFrom, sizeLabel } from './words';
import type { Made } from './work';

const MathsView = lazy(() => import('./MathsView'));
const TURN = 45, QUIET_MS = 250;
export const callOf = (s: MathsState): GeneratorCall => ({ generator: 'maths', input: { design: s.design, terms: s.terms, version: MATHS_GENERATOR_VERSION } });
const still = (a: MathsState, b: MathsState) => a.view !== b.view && a.design === b.design;
type Tab = 'pattern' | 'chart' | 'yarn';

export function MathsDesigner({ state, setState: store }: { state: MathsState; setState: (s: MathsState) => void }) {
  const { set, undo, redo } = useUndo(state, store, still);
  const shown = useMaths(state.design), look = (view: MathsState['view']) => set({ ...state, view });
  return <MathsPage state={state} commit={set} look={look} shown={shown} undo={undo} redo={redo} />;
}

/** The page for what is known so far, without work of its own, so that it can be looked at in any state (page.test.tsx). */
export function MathsPage({ state, commit, look, shown, undo, redo }: { state: MathsState; commit: (s: MathsState) => void; look: (v: MathsState['view']) => void; shown: Shown; undo?: () => void; redo?: () => void }) {
  const d = state.design, { made } = shown, top = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), view = useRef(state.view), living = d.piece === 'coral' || d.piece === 'reef';
  const text = useMemo(() => (made ? (state.terms === 'UK' ? rewrite(made.plan.text, { terms: 'UK' }) : made.plan.text) : ''), [made, state.terms]), call = useMemo(() => callOf(state), [state]), { actions, open } = useSaveOpen(text, { call }), ready = shown.current && !!made;
  useEffect(() => { if (state.view !== view.current) { view.current = state.view; top.current?.scrollIntoView?.({ block: 'start' }); } }, [state.view]);
  const lucky = () => commit(state.view === 'start' || !living ? change(pick(state, 'reef'), { seed: newSeed() }) : change(state, { seed: newSeed() }));
  const how = <>
    <p>Pick a piece. The page writes its pattern, works out how the finished fabric lies, and counts its sides, edges and holes from the stitches themselves.</p>
    <p>The numbers under the picture are of two kinds. Those from the stitches need no picture: they follow from which stitch is worked into which. The others are measured on the shape you see.</p>
    <p>Sizes come from usual stitch sizes, so they are estimates. Your own piece may lie differently: soft fabric has many ways to fall.</p>
  </>;
  if (state.view === 'start') return (
    <Page wide className="dz-page ht-page an-page ms-page"><div ref={top} className="an-top" />
      <DesignerHeader page="maths" how={how} surprise={{ onClick: lucky, title: 'A little reef from a number' }} />
      <Start now={state.begun ? d.piece : undefined} onPick={(p: PieceId) => commit(pick(state, p))} onBack={state.begun ? () => look('make') : undefined} />
    </Page>);
  return (
    <Page wide className="dz-page ht-page an-page ms-page"><div ref={top} className="an-top" />
      <DesignerHeader page="maths" actions={<fieldset className="an-actions" disabled={!ready} aria-label="Save and open">{actions}</fieldset>} how={how} start={{ label: 'Another piece', short: 'Pieces', onClick: () => look('start') }}
        surprise={living ? { onClick: lucky, title: 'Another number, another reef or coral' } : undefined} history={{ undo, redo }} />
      <div className="an-main ms-main">
        <div className="an-show" ref={stage}><Stage state={state} shown={shown} /></div>
        <Choices state={state} commit={commit} />
        <div className="an-about-place"><About state={state} shown={shown} /></div>
      </div>
      <div className="an-outcome">{made && <Results made={made} text={text} ready={ready} state={state} commit={commit} open={open} picture={() => (shown.drawing ? '' : stage.current?.querySelector('canvas')?.toDataURL('image/png') ?? '')} />}</div>
    </Page>
  );
}

function Stage({ state, shown }: { state: MathsState; shown: Shown }) {
  const { drawn, drawing, error, share } = shown, [seen, setSeen] = useState<string | null>(null), [reset, setReset] = useState(0), [spin, setSpin] = useState(0), [wait, setWait] = useState(false), behind = !error && (drawing || (!!drawn && seen !== drawn.key));
  useEffect(() => { if (!behind) { setWait(false); return; } const t = setTimeout(() => setWait(true), QUIET_MS); return () => clearTimeout(t); }, [behind]);
  const pic = pictureOf(state.design.piece), name = NAMES[state.design.piece].name;
  return (
    <figure className="an-figure"><div className="an-stage ms-stage" data-state={error ? 'error' : behind ? 'busy' : 'ready'} data-key={drawn && seen === drawn.key ? drawn.key : undefined} role="group" aria-label={`${name} in 3D. Drag to turn it.`}>
      {!seen && pic && <img src={pic} alt="" className="an-stage__first" />}
      {drawn && <Suspense fallback={null}><MathsView made={drawn} reset={reset} spin={spin} onDrawn={setSeen} /></Suspense>}
      {wait && <p className="an-stage__busy" role="status"><span className="sim-busy__spin" aria-hidden="true" /> Working out the shape…{share > 0.05 ? ` ${Math.round(100 * share)} %` : ''}</p>}
      {seen && <>
        <button type="button" className="an-round an-reset" aria-label="Look from the front again" title="Look from the front again" onClick={() => setReset((n) => n + 1)}><Icon name="cube" size={18} /></button>
        <button type="button" className="an-round an-turn an-turn--left" aria-label="Turn it to the left" title="Turn it to the left" onClick={() => setSpin((n) => n - TURN)}><Icon name="turn-left" size={24} /></button>
        <button type="button" className="an-round an-turn an-turn--right" aria-label="Turn it to the right" title="Turn it to the right" onClick={() => setSpin((n) => n + TURN)}><Icon name="turn-right" size={24} /></button>
      </>}
    </div>{drawn?.shape && !behind && !error && <GrowButton size="sm" className="film-beside" pattern={drawn.pattern} params={drawn.plan.params} title={drawn.plan.title} solved={{ kind: 'free', axis: drawn.shape.up, seen: seenFrom(drawn.plan.design.piece), positions: drawn.shape.positions, network: drawn.shape.network }} />}</figure>
  );
}

function Choices({ state, commit }: { state: MathsState; commit: (s: MathsState) => void }) {
  const d = state.design, set = (p: Partial<MathDesign>) => commit(change(state, p)), plane = d.piece === 'hyperbolic' || d.piece === 'trumpet', living = d.piece === 'coral' || d.piece === 'reef', most = mostOf(d.piece);
  return (
    <section className="ui-card an-controls ms-controls" aria-label="Change the piece"><div className="an-panel">
      {d.piece === 'coral' && <div className="ui-field"><span className="ui-field__label">Kind of coral</span><div className="an-chips" role="radiogroup" aria-label="Kind of coral">{CORAL_FORMS.map((f) => <button key={f} type="button" role="radio" aria-checked={d.form === f} className="an-chip" onClick={() => set({ form: f })}>{FORM_WORDS[f]}</button>)}</div></div>}
      <Slider label={d.piece === 'trumpet' ? 'How far' : d.piece === 'kleinhat' ? 'For whom' : 'Size'} min={1} max={most} value={d.size} aria-valuetext={sizeLabel(d)} onChange={(size) => set({ size })} format={(v) => sizeLabel({ ...d, size: v })} />
      {plane && <Slider label="An increase after every" min={1} max={9} value={d.every} aria-valuetext={`${d.every} stitches`} onChange={(every) => set({ every })} format={(v) => `${v} ${v === 1 ? 'stitch' : 'stitches'}`} hint="Fewer stitches: tighter curves and more ruffles." />}
      {living && !(d.piece === 'coral' && d.form === 'finger') && <Slider label="Ruffles" min={1} max={3} value={d.curl} aria-valuetext={CURL_WORDS[d.curl]} onChange={(curl) => set({ curl })} format={(v) => CURL_WORDS[v]} />}
      {(living || d.piece === 'hyperbolic') && <div className="ms-seed"><label className="ui-field"><span className="ui-field__label">{d.piece === 'reef' ? 'Number of the reef' : 'Number of the drape'}</span><Input type="number" inputMode="numeric" min={1} max={9999} value={String(d.seed)} onChange={(e) => set({ seed: Math.max(1, Math.min(9999, Number(e.target.value) || 1)) })} /></label><Button onClick={() => set({ seed: newSeed() })} icon="sparkle">Another</Button></div>}
      <div className="ui-field"><span className="ui-field__label">Colours</span><div className="ms-sets" role="radiogroup" aria-label="Colours">{COLOUR_SETS.map((c) => <button key={c.id} type="button" role="radio" aria-checked={d.colours === c.id} className="an-set" onClick={() => set({ colours: c.id })}><span className="an-set__dots" aria-hidden="true">{c.yarns.slice(0, 4).map(([n, hex]) => <i key={n} style={{ background: hex }} />)}</span>{c.label}</button>)}</div></div>
      <Select label="Yarn and hook" value={d.yarnId} onChange={(e) => set({ yarnId: e.target.value })}>{paramsFile.sets.filter((s) => !/thread/.test(s.yarn_weight)).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>
    </div></section>
  );
}

function About({ state, shown }: { state: MathsState; shown: Shown }) {
  const d = state.design, a = NAMES[d.piece], n = shown.current ? shown.made?.shape?.numbers ?? null : null, facts = useMemo(() => (n ? factsOf(d, n) : []), [d, n]);
  const list = (by: Fact['by']) => facts.filter((f) => f.by === by).map((f) => <div key={f.label}><dt>{f.label}</dt><dd><b>{f.value}</b>{f.note && <span>{f.note}</span>}</dd></div>);
  return (
    <section className="ui-card an-about ms-about" aria-label="What it is" aria-busy={!n || undefined}>
      <p className="ms-kicker">{groupOf(d.piece).title}</p>
      <h2 className="ht-hat__name">{a.name}</h2>
      <p>{a.say}</p>
      <p className="ms-try"><Icon name="hook" size={18} /> <span><b>Try this:</b> {a.try}</span></p>
      {shown.error ? <p className="an-error" role="alert">{shown.error}</p> : <p className="an-about__line" aria-live="polite">{n ? <><strong>About {sizeWords(n.size, state.units)}</strong>, {n.stitches.toLocaleString('en')} stitches.</> : 'Working out the shape…'}</p>}
      {facts.length > 0 && <dl className="ms-facts">{list('stitches').length > 0 && <><h3>Counted from the stitches</h3>{list('stitches')}</>}{list('shape').length > 0 && <><h3>Measured on the shape</h3>{list('shape')}</>}</dl>}
      <p className="ht-note">{a.picture} Drag the picture to turn it, pinch or scroll to come closer.</p>
    </section>
  );
}

function Results({ made, text, ready, state, commit, open, picture }: { made: Made; text: string; ready: boolean; state: MathsState; commit: (s: MathsState) => void; open: (f: string) => void; picture: () => string }) {
  const [tab, setTab] = useState<Tab>('pattern'), [paper, setPaper] = useState<string | null>(null), late = useDeferredValue(text), d = state.design, a = NAMES[d.piece];
  const panel = (id: Tab, label: string, body: ReactNode) => <div role="tabpanel" aria-label={label} hidden={tab !== id} className="ht-panel">{tab === id && body}</div>;
  const setTitle = useCallback((t: string) => commit(change(state, { title: cleanTitle(t) || undefined })), [state, commit]);
  return (
    <section className="ui-card ht-results an-results" aria-label="Pattern" aria-busy={!ready || undefined}>
      <Tabs<Tab> label="Pattern" value={tab} onChange={setTab} tabs={[{ id: 'pattern', label: 'Pattern' }, { id: 'yarn', label: 'Yarn' }, { id: 'chart', label: 'Chart' }]} />
      {panel('pattern', 'Pattern', <>
        <div className="an-row an-row--end">
          <label className="ui-field an-name"><span className="ui-field__label">Name</span><input className="ui-input" value={d.title ?? a.name} onChange={(e) => setTitle(e.target.value)} /></label>
          <SegmentedControl<'US' | 'UK'> label="Pattern written in" value={state.terms} onChange={(terms) => commit({ ...state, terms })} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
        </div>
        <div className="ht-btns">
          <Button variant="primary" icon="counter" disabled={!ready} onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="pattern" disabled={!ready} onClick={() => setPaper(picture())}>Print</Button>
          <Button icon="copy" disabled={!ready} onClick={() => copyText(text)}>Copy</Button>
          <Button icon="edit" disabled={!ready} onClick={() => open('editor')}>Open in the editor</Button>
        </div>
        <p className="ht-btns">{!ready ? <Badge tone="outline">Working it out…</Badge> : made.problems.length ? <Badge tone="error" dot>{made.problems[0]}</Badge> : <Badge tone="ok" dot>Checked: rounds count out, edges meet</Badge>}</p>
        <TermsNote text={text} />
        <ReadMaths text={late} yarns={made.plan.yarns} />
      </>)}
      {panel('yarn', 'Yarn', <YarnPanel pattern={made.pattern} params={made.plan.params} defaultOpen title={null} colorLabels={Object.fromEntries(made.plan.yarns.map((y) => [y.key, { label: y.name, css: y.hex }]))} />)}
      {panel('chart', 'Chart', <><div className="ht-chart"><ChartView pattern={made.pattern} params={made.plan.params} /></div><p className="ht-note">The stitches laid out flat. A flat drawing cannot show how a twist or a tube closes: for that, look at the picture above.</p></>)}
      {paper !== null && <Paper mark="an-printing" onDone={() => setPaper(null)}><div className="an-sheet"><div className="an-sheet__top">{paper && <img src={paper} alt="" className="an-sheet__pic" />}<div><h1>{d.title ?? a.name}</h1><p>{a.say}</p><p>{a.try}</p><p>Sizes are estimates from usual stitch sizes. Written in {state.terms} terms.</p></div></div><ReadMaths text={text} yarns={made.plan.yarns} /></div></Paper>}
    </section>
  );
}
