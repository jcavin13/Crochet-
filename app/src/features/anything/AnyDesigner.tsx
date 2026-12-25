/** The page "From a drawing or a model" (#/anything): the wish on one side, what the crocheted piece comes to on the other, then the pattern. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { DesignerHeader } from '@/app/DesignerHeader';
import { TermsNote } from '@/app/TermsNote';
import { useUndo } from '@/app/useUndo';
import { gaugeFromParams } from '@/core/amigurumi';
import { inksOf, inTerms, MODELS, SHAPES } from '@/core/anything';
import { hatYarns } from '@/core/hat';
import { ReadPattern } from '@/features/animals/ReadPattern';
import { copyText, useSaveOpen } from '@/features/designer/DoilyDesigner';
import { Paper } from '@/features/designer/Paper';
import { NumField } from '@/features/yarn/fields';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { useCopy } from '@/store';
import { Badge, Button, Icon, Page, SegmentedControl, Select, Slider, Tabs, Toggle } from '@/ui';
import { Pad, type Tool } from './Pad';
import { cleanName, cleanTitle, COLOURS, drawn, gaugeDraft, ICING, length, makingOf, MOST_COLOURS, picked, SIZE, tipped, tried, turnedOnce, type AnyState, type GaugeDraft } from './state';
import { alikeInked, keyOfColour, useAnything, type Shown } from './useAnything';
import { TOO_MANY, type Made, type Wish } from './work';
import { numbers, sizeWords, verdict } from './words';

const View = lazy(() => import('./View')), ModelView = lazy(() => import('./View').then((m) => ({ default: m.ModelView })));
const HOW = <>
  <p><strong>A drawing</strong> is taken for the outline of a soft body. The page finds its middle lines, makes the thickest way through them the body and sews the rest on as limbs, each as thick as it is wide. A shape like a mushroom or a tree can be worked in one piece instead.</p>
  <p><strong>A 3D model</strong> (STL, OBJ or GLB) is made solid, cut into body and limbs in the same way, and rounds are laid over every part. It is read on your device and sent nowhere.</p>
  <p>A part that bends gets its increases on one side and its decreases on the other. What you see in 3D is worked out from the stitches of the pattern alone, stuffed firmly, and then laid over your wish: the numbers say how near it comes. In yarn it will differ a little more.</p>
  <p>Stuffing makes every part round. Flat things, sharp edges, holes and handles, and parts thinner than a finger are not for this page.</p>
</>;

export function AnyDesigner({ state, setState }: { state: AnyState; setState: (s: AnyState) => void }) {
  const { set, undo, redo } = useUndo(state, setState), [file, setFile] = useState<{ id: string; name: string } | null>(null);
  const model = state.model ?? file?.id, wish = useMemo<Wish | null>(() => (state.from === 'drawing' ? (state.line.length > 2 ? { from: 'drawing', line: state.line, build: state.build } : null) : model ? { from: 'model', model, stood: state.stood } : null), [state.from, state.line, state.build, state.stood, model]);
  const making = useMemo(() => makingOf(state), [state]), { shown, file: read, open } = useAnything(state.from === 'model' && !state.model && file && !file.id ? null : wish, making);
  // which way is up depends on the kind of file
  const stood = useRef(state); stood.current = state;
  useEffect(() => { if (read?.up) set({ ...stood.current, stood: { up: read.up, turn: 0 } }); }, [read]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = (f: File | undefined) => { if (!f) return; const id = `file ${f.name} ${f.size} ${Date.now()}`; setFile({ id, name: f.name }); open(id, f); const { model: _m, ...rest } = state; void _m; set({ ...rest, from: 'model', stood: { up: /\.stl$/i.test(f.name) ? 'z' : 'y', turn: 0 }, title: cleanTitle(f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ')) || 'My model' }); };
  return <AnyPage state={state} set={set} undo={undo} redo={redo} shown={shown} file={file} fileError={read?.error} onFile={take} />;
}

export function AnyPage({ state, set, undo, redo, shown, file, fileError, onFile }: { state: AnyState; set: (s: AnyState) => void; undo?: () => void; redo?: () => void; shown: Shown; file: { id: string; name: string } | null; fileError?: string; onFile: (f: File | undefined) => void }) {
  const { made, current } = shown, ready = current && !!made && !shown.error, text = useMemo(() => (made ? inTerms(made.plan.text, state.terms) : ''), [made, state.terms]), { actions, open } = useSaveOpen(text), stage = useRef<HTMLDivElement>(null);
  return (
    <Page wide className="dz-page ht-page an-page cx-page">
      <DesignerHeader page="anything" how={HOW} history={{ undo, redo }} actions={<fieldset className="an-actions" disabled={!ready} aria-label="Save and open">{actions}</fieldset>}
        picker={<SegmentedControl<AnyState['from']> className="cx-from" label="What to start from" value={state.from} onChange={(from) => set({ ...state, from })} options={[{ value: 'drawing', label: 'Draw a shape' }, { value: 'model', label: 'Open a 3D model' }]} />} />
      <div className="cx-main">
        {state.from === 'drawing' ? <Drawing state={state} set={set} shown={shown} /> : <Model state={state} set={set} shown={shown} file={file} fileError={fileError} onFile={onFile} />}
        <div ref={stage} className="cx-made"><Stage state={state} shown={shown} /></div>
        <Choices state={state} set={set} made={current ? made : null} />
      </div>
      {made && <Results state={state} set={set} made={made} text={text} ready={ready} open={open} picture={stage} />}
    </Page>
  );
}

function Drawing({ state, set, shown }: { state: AnyState; set: (s: AnyState) => void; shown: Shown }) {
  const [tool, setTool] = useState<Tool>('draw'), d = shown.current ? shown.made?.drawing : undefined;
  return (
    <section className="ui-card cx-wish" aria-label="Your drawing">
      <h2 className="ht-h2">Your drawing</h2>
      <Pad line={state.line} mirror={state.mirror} tool={state.line.length ? tool : 'draw'} seen={d?.build === 'parts' ? d.seen : undefined} busy={!shown.current} colours={state.colours.map((c) => c.hex)} onLine={(l) => set(drawn(state, l))} />
      <div className="cx-tools">
        <SegmentedControl<Tool> label="What the finger does" value={tool} onChange={setTool} options={[{ value: 'draw', label: 'Draw new' }, { value: 'pull', label: 'Pull the line' }]} />
        <Toggle label="Both sides alike" checked={state.mirror} onChange={(mirror) => set({ ...state, mirror })} />
      </div>
      <p className="ht-note">{tool === 'pull' && state.line.length ? 'Drag any place of the outline to move it.' : state.mirror ? 'Draw one half, from the middle line round to the middle line. The other half follows by itself.' : 'Draw round the whole shape in one go. It closes by itself.'}</p>
      <div className="ui-field"><span className="ui-field__label">Or begin with one of these</span>
        <div className="an-chips" role="group" aria-label="Start shapes">{SHAPES.map((s) => <button key={s.id} type="button" className="an-chip" aria-pressed={state.shape === s.id} onClick={() => set(picked(state, s.id))}>{s.label}</button>)}</div></div>
      {d?.both && <div className="ui-field"><span className="ui-field__label">How it is made</span>
        <SegmentedControl<'parts' | 'turned'> label="How it is made" value={d.build} onChange={(build) => set({ ...state, build })} options={[{ value: 'parts', label: 'Body and limbs' }, { value: 'turned', label: 'In one piece' }]} /></div>}
    </section>
  );
}

function Model({ state, set, shown, file, fileError, onFile }: { state: AnyState; set: (s: AnyState) => void; shown: Shown; file: { name: string } | null; fileError?: string; onFile: (f: File | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null), [over, setOver] = useState(false), mine = !state.model && !!file;
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files[0]); };
  return (
    <section className="ui-card cx-wish" aria-label="Your model">
      <h2 className="ht-h2">Your model{mine && <span className="cx-file">{file.name}</span>}</h2>
      <div className="cx-pad cx-pad--model" data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        {shown.seen && (state.model || mine) && !fileError ? <Suspense fallback={null}><ModelView mesh={shown.seen} /></Suspense> : <p className="cx-none">{fileError ? <><Icon name="alert" size={18} /> {fileError}</> : state.model || mine ? 'Reading…' : 'Drop a file here, or open one below.'}</p>}
      </div>
      <input ref={input} type="file" accept=".stl,.obj,.glb,model/stl,model/obj,model/gltf-binary" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="ht-btns">
        <Button variant="primary" icon="upload" onClick={() => input.current?.click()}>Open a file</Button>
        {(state.model || mine) && <><Button icon="cube" onClick={() => set({ ...state, stood: tipped(state.stood) })}>Another side up</Button><Button icon="turn-right" onClick={() => set({ ...state, stood: turnedOnce(state.stood) })}>Turn it</Button></>}
      </div>
      <p className="ht-note">STL, OBJ or GLB, up to 30 MB. The file stays on your device. Stand it the way the finished piece is to stand, its face towards you.</p>
      <div className="ui-field"><span className="ui-field__label">Or try one of these</span>
        <div className="an-chips" role="group" aria-label="Models to try">{MODELS.map((m) => <button key={m.id} type="button" className="an-chip" aria-pressed={state.model === m.id} onClick={() => set(tried(state, m.id))}>{m.label}</button>)}</div></div>
    </section>
  );
}

/** The crocheted piece. The last one stays until the next is there. */
function Stage({ state, shown }: { state: AnyState; shown: Shown }) {
  const { made, drawn: d, busy, error, say } = shown, [lay, setLay] = useState({ drawing: true, model: false }), over = lay[state.from], setOver = (v: boolean) => setLay({ ...lay, [state.from]: v }), [seen, setSeen] = useState<string | null>(null), [reset, setReset] = useState(0), [spin, setSpin] = useState(0), l = shown.current && !busy ? made?.likeness : undefined, v = l && verdict(l), what = state.from === 'drawing' ? 'your drawing' : 'your model', large = shown.current && !!made && made.plan.stitches > TOO_MANY, bent = made?.plan.parts.some((p) => p.bent);
  const colours = useMemo(() => { const m = makingOf(state); return inksOf(d && !alikeInked(d, m) ? d.plan.making : m).map((c) => c.hex); }, [state.colours, state.icing, d]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="ui-card" aria-label="Crocheted">
      <div className="cx-made__head"><h2 className="ht-h2">Crocheted</h2>{d && <Toggle label={state.from === 'drawing' ? 'Lay my drawing over it' : 'Lay my model over it'} checked={over} onChange={setOver} />}</div>
      <div className="an-stage cx-stage" data-state={error ? 'error' : large ? 'large' : busy ? 'busy' : 'ready'} data-shown={!busy && d && seen === d.key ? d.key.length : undefined} role="group" aria-label="The crocheted piece in 3D. Drag to turn it.">
        {d && !large && <Suspense fallback={null}><View made={d} over={over} reset={reset} spin={spin} colours={colours} onDrawn={setSeen} /></Suspense>}
        {!d && !busy && !error && <p className="cx-none">{state.from === 'drawing' ? 'Draw a shape, and the crocheted one appears here.' : 'Open a model, and the crocheted one appears here.'}</p>}
        {busy && !error && <p className="an-stage__busy" role="status"><span className="sim-busy__spin" aria-hidden="true" /> {made && shown.current ? 'Putting it together…' : say ?? 'Working it out…'}</p>}
        {large && <p className="an-stage__busy">Too many stitches to draw here. The pattern below is complete.</p>}
        {seen && d && <>
          <button type="button" className="an-round an-reset" aria-label="Look from the front again" title="Look from the front again" onClick={() => setReset((n) => n + 1)}><Icon name="cube" size={18} /></button>
          <button type="button" className="an-round an-turn an-turn--left" aria-label="Turn it to the left" title="Turn it to the left" onClick={() => setSpin((n) => n - 45)}><Icon name="turn-left" size={24} /></button>
          <button type="button" className="an-round an-turn an-turn--right" aria-label="Turn it to the right" title="Turn it to the right" onClick={() => setSpin((n) => n + 45)}><Icon name="turn-right" size={24} /></button>
        </>}
      </div>
      <div className="cx-about" aria-live="polite">
        {error ? <p className="an-warn"><Icon name="alert" size={18} /> <span>{error}</span></p> : made && <>
          <p><strong>{made.plan.makes.length === 1 ? 'One piece' : `${made.plan.makes.length} parts`}, {made.plan.stitches.toLocaleString('en')} stitches</strong>, about {length(state.sizeCm, state.units)} at its longest.</p>
          {v && l && <><p><Badge tone={v.tone} dot>{v.short}</Badge></p><p className="ht-note">{numbers(l, what)}{sizeWords(l)}{v.more && ` ${v.more}`}</p></>}
          {made.plan.notes.map((n) => <p key={n} className="an-warn"><Icon name="info" size={18} /> <span>{n}</span></p>)}
          {made.plan.sewing.some((s) => /, pointing /.test(s.text)) && <p className="ht-note">Parts that leave the body at a slant are drawn curving near their seam. That curve is assumed, not calculated: it depends on how you sew them on.</p>}
          {bent && <p className="ht-note">It has a part that bends. Its rounds are uneven on purpose. The bend is calculated and has not been tried in yarn, so yours may bend more or less. You can help it along with your hands while you stuff.</p>}
        </>}
      </div>
    </section>
  );
}

function Choices({ state, set, made }: { state: AnyState; set: (s: AnyState) => void; made: Made | null }) {
  const yarns = hatYarns(), g = gaugeDraft(state), typical = gaugeFromParams(yarns.find((y) => y.id === state.yarnId) ?? yarns[0], 'sc'), st = useCopy()('sc'), gauge = (p: GaugeDraft) => set({ ...state, gauges: { ...state.gauges, [state.yarnId]: Object.fromEntries(Object.entries({ ...g, ...p }).filter(([, v]) => v)) } }), within = (v: number | undefined, lo: number, hi: number) => (v !== undefined && v >= lo && v <= hi ? v : undefined);
  const uses = (k: number) => { if (!made) return k ? 'limbs' : 'body'; const n = Math.max(1, state.colours.length), names = [...new Set(made.plan.parts.filter((p) => p.kind % n === k).map((p) => p.def.replace(/ \d+$/, '').toLowerCase()))]; return names.length ? names.join(', ') : 'not used in this shape'; };
  const colour = (k: number, c: { name?: string; hex?: string }) => set({ ...state, colours: state.colours.map((x, i) => (i === k ? { ...x, ...c } : x)) });
  return (
    <section className="ui-card cx-choices" aria-label="Size, yarn and colours">
      <Slider label="Longest side" min={SIZE.min} max={SIZE.max} step={0.5} value={state.sizeCm} aria-valuetext={length(state.sizeCm, state.units)} onChange={(sizeCm) => set({ ...state, sizeCm })} format={(v) => length(v, state.units)} hint="Larger, or in thinner yarn, it has more stitches and comes nearer to your wish." />
      <Select label="Yarn and hook" value={state.yarnId} onChange={(e) => set({ ...state, yarnId: e.target.value })}>{yarns.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}</Select>
      <SegmentedControl className="ht-left" label="Units" value={state.units} onChange={(units) => set({ ...state, units })} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'inches' }]} />
      <details className="an-gauge" open={!!g.stitches || !!g.rows || undefined}>
        <summary>Use your own gauge</summary>
        <div className="ht-two">
          <NumField label="Stitches in 10 cm" step={0.5} value={g.stitches} placeholder={typical.stitches.toFixed(1)} onChange={(v) => gauge({ stitches: within(v, 4, 80) })} />
          <NumField label="Rounds in 10 cm" step={0.5} value={g.rows} placeholder={typical.rows.toFixed(1)} onChange={(v) => gauge({ rows: within(v, 4, 90) })} />
        </div>
        <p className="ht-note">Measured in {st}, before stuffing. Both numbers are needed; until then the usual gauge is taken.</p>
      </details>
      <div className="ui-field"><span className="ui-field__label">Colours</span>
        <ul className="an-yarns">{state.colours.map((c, k) => (
          <li key={k}><input type="color" aria-label={`Colour ${k + 1}`} value={c.hex} onChange={(e) => colour(k, { hex: e.target.value, ...(COLOURS.some((x) => x.name === c.name) ? { name: 'My colour' } : {}) })} />
            <span className="an-yarns__what"><span><b>{keyOfColour(k)}</b> {uses(k)}</span><input className="ui-input" aria-label={`Name of colour ${k + 1}`} value={c.name} onChange={(e) => colour(k, { name: cleanName(e.target.value) })} /></span></li>))}
          {state.icing && <li><input type="color" aria-label="Colour of the icing" value={state.icing.hex} onChange={(e) => set({ ...state, icing: { name: state.icing!.name === ICING.name ? 'My icing' : state.icing!.name, hex: e.target.value } })} />
            <span className="an-yarns__what"><span><b>{keyOfColour(state.colours.length)}</b> icing, one round on each limb</span><input className="ui-input" aria-label="Name of the icing's colour" value={state.icing.name} onChange={(e) => set({ ...state, icing: { ...state.icing!, name: cleanName(e.target.value) } })} /></span></li>}</ul>
        <Toggle label="A round of icing on each limb" checked={!!state.icing} onChange={(on) => { const { icing: _i, ...rest } = state; void _i; set(on ? { ...rest, icing: ICING } : rest); }} />
        <div className="ht-btns">{state.colours.length < MOST_COLOURS && <Button size="sm" icon="plus" onClick={() => set({ ...state, colours: [...state.colours, COLOURS[state.colours.length]] })}>Another colour</Button>}{state.colours.length > 1 && <Button size="sm" variant="ghost" onClick={() => set({ ...state, colours: state.colours.slice(0, -1) })}>One colour less</Button>}</div></div>
    </section>
  );
}

type Tab = 'pattern' | 'yarn';
function Results({ state, set, made, text, ready, open, picture }: { state: AnyState; set: (s: AnyState) => void; made: Made; text: string; ready: boolean; open: (f: string) => void; picture: { current: HTMLElement | null } }) {
  const [tab, setTab] = useState<Tab>('pattern'), [paper, setPaper] = useState<string | null>(null), used = inksOf(state).map((c, k) => [keyOfColour(k), c] as const), inks = useMemo(() => new Map(used), [state.colours, state.icing]); // eslint-disable-line react-hooks/exhaustive-deps
  const panel = (id: Tab, name: string, content: ReactNode) => <div role="tabpanel" aria-label={name} hidden={tab !== id} className="ht-panel">{content}</div>, small = made.plan.sewing.length > 0;
  return (
    <section className="ui-card ht-results an-results an-outcome" aria-label="Pattern" aria-busy={!ready || undefined}>
      <Tabs<Tab> label="Pattern" value={tab} onChange={setTab} tabs={[{ id: 'pattern', label: 'Pattern' }, { id: 'yarn', label: 'Yarn' }]} />
      {panel('pattern', 'Pattern', <>
        <div className="an-row an-row--end">
          <label className="ui-field an-name"><span className="ui-field__label">Name</span><input className="ui-input" value={state.title} onChange={(e) => set({ ...state, title: cleanTitle(e.target.value) })} /></label>
          <SegmentedControl<'US' | 'UK'> label="Pattern written in" value={state.terms} onChange={(terms) => set({ ...state, terms })} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
        </div>
        <div className="ht-btns">
          <Button variant="primary" icon="counter" disabled={!ready} onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="pattern" disabled={!ready} onClick={() => setPaper(picture.current?.querySelector('canvas')?.toDataURL('image/png') ?? '')}>Print</Button>
          <Button icon="copy" disabled={!ready} onClick={() => copyText(text)}>Copy</Button>
          <Button icon="edit" disabled={!ready} onClick={() => open('editor')}>Open in the editor</Button>
        </div>
        <p className="ht-btns">{!ready ? <Badge tone="outline">Working it out…</Badge> : made.problems.length ? <Badge tone="warning" dot>{made.problems[0]}</Badge> : <Badge tone="ok" dot>{small ? 'Checked: rounds count out, parts fit' : 'Checked: every round counts out'}</Badge>}</p>
        <TermsNote text={text} />
        <ReadPattern text={small ? text : asOne(text)} inks={inks} />
        <p className="ht-note">Not for children under 3 when it is small, or has small parts that could come off.</p>
      </>)}
      {panel('yarn', 'Yarn', tab === 'yarn' && <YarnPanel pattern={made.pattern} params={made.plan.params} defaultOpen title={null} colorLabels={Object.fromEntries(used.map(([k, c]) => [k, { label: c.name, css: c.hex }]))} />)}
      {paper !== null && <Paper mark="an-printing" onDone={() => setPaper(null)}><div className="an-sheet"><div className="an-sheet__top">{paper && <img src={paper} alt="" className="an-sheet__pic" />}<div><h1>{state.title}</h1><p><strong>About {length(state.sizeCm, state.units)} at its longest.</strong> {made.plan.makes.length === 1 ? 'One piece' : `${made.plan.makes.length} parts`}, {made.plan.stitches} stitches. {made.plan.params.label}.</p><p>Sizes are estimates{made.plan.measured ? ' from your gauge' : ' from usual stitch sizes: make a swatch'}. Not yet tried in yarn. Written in {state.terms} terms.</p></div></div><ReadPattern text={small ? text : asOne(text)} inks={inks} /></div></Paper>}
    </section>
  );
}
/** A pattern of one piece, for the reader that expects parts with names. */
const asOne = (text: string) => { const L = text.split('\n'), k = L.findIndex((l) => l === '# The body, from the bottom up.' || /^Rnds? 1\b/.test(l) || /^# The (body|middle)/.test(l)); return k < 0 ? text : [...L.slice(0, k), 'piece The whole piece:', ...L.slice(k)].join('\n'); };
