/**
 * The blanket designer (#/blanket): made in rows with a border (corner to corner too), in the round, or from squares. The piece is the
 * whole blanket to scale in its colours; new colours and stripes show on it at once, everything else when the worker has made it.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { patternHref } from '@/app';
import { DesignerShell, KindRow, TAB_WORDS } from '@/app/DesignerShell';
import { useFrozenText } from '@/app/frozen/frozen';
import { stableStringify, type GeneratorCall } from '@/app/frozen/key';
import type { FrozenEntry } from '@/app/frozen/manifest';
import blanketTexts from '@/app/frozen/texts/blanket';
import { usePageTerms, usePageWords, useDesignText } from '@/app/pageTerms';
import { toastWhenSaved } from '@/app/savedToast';
import { useUndo } from '@/app/useUndo';
import { C2C_ID, NEAR, type BlanketDesign, type BlanketSpec } from '@/core/blanket';
import { plainFlatness } from '@/core/flatness';
import { copyShareLink, FrozenNote, savedDesign } from '@/features/designer/contract';
import { Paper } from '@/features/designer/Paper';
import { missWords, sizeBy } from '@/features/shared/sizeWords';
import { useLibrary } from '@/store';
import { Button, Dialog, Icon, type MenuItem } from '@/ui';
import { BORDER_FOLD, Controls, SIZE_FOLD, toFold } from './Controls';
import type { Demo } from './demos';
import { designOf } from './designs';
import { livePicture } from './live';
import { changeMotifs, motifSizeView } from './motifSize';
import { BeforeYouStart, Chart, ChartPaper, InSpace, Picture, PrintSheet, Wait, Written, YarnAndTime, type BlanketTab, type Shown } from './Results';
import { Designs, drawn, LuckyFold, WAYS } from './Start';
import { migrateState, type BlanketState } from './state';
import { useDesign } from './useDesign';
import { patternText, stitchCounts } from './withProject';
import { faults, finished, isTooBig, largeWarning, many, TOO_BIG_TEXT, useBlanketYarn } from './words';

export function Studio({ state, setState, tab: first = 'change', there }: { state: BlanketState; setState: (s: BlanketState) => void; /** the tab to begin with */ tab?: BlanketTab; /** a design that is there already (the tests) */ there?: { design: BlanketDesign; spec: BlanketSpec } }) {
  const spec = state.spec, now = useRef(state); now.current = state;
  const [tab, setTab] = useState<BlanketTab>(first), [paper, setPaper] = useState<'pattern' | 'chart' | null>(null), noPaper = useCallback(() => setPaper(null), []), [big, setBig] = useState(false), folds = useRef<HTMLDivElement>(null);
  /** what is no change to the blanket: units, what is open, the number of the next surprise */
  const patch = useCallback((p: Partial<BlanketState>) => { now.current = { ...now.current, ...p }; setState(now.current); }, [setState]);
  // every change of the blanket is a step for Undo; a slider being dragged, a name being typed, is one
  const { set, undo, redo } = useUndo(spec, useCallback((s: BlanketSpec) => patch({ spec: s }), [patch]));
  const edit = useCallback((p: Partial<BlanketSpec>) => set(changeMotifs(now.current.spec, p)), [set]);

  // (the designer writes US terms, whatever the page shows: the same design, the same frozen text)
  const navigate = useNavigate(), terms = usePageTerms('blanket', spec.terms), say = usePageWords('blanket'), asked = useMemo<BlanketSpec>(() => (spec.terms === 'UK' ? { ...spec, terms: 'US' } : spec), [spec]);
  const made = useDesign(asked, there), { design, error } = made, units = state.units;
  // the blanket of the settings, and no other, is crocheted, printed and saved
  const ready = !!design && !made.pending && !error;
  // an example opens from its frozen text (data/presets), anything else from the generator; only once the design shown is the one asked for
  const call = useMemo<GeneratorCall>(() => ({ generator: 'blanket', input: { spec: asked } }), [asked]);
  const chosen = useFrozenText(ready ? call : undefined, patternText(design), blanketTexts), text = useDesignText(chosen.text, terms), title = /^title: (.*)$/m.exec(text)?.[1] ?? 'Blanket';
  const { save, open } = useSaveOpen(text, ready ? { call, entry: chosen.latest ? undefined : chosen.entry } : undefined);
  const yarn = useBlanketYarn(design);

  const picture = useMemo(() => design && made.spec && livePicture(design, made.spec, asked), [design, made.spec, asked]);
  const shown = useMemo<Shown | undefined>(() => design && picture && { design, spec: ready ? asked : picture.spec, text, terms, units, yarn, title }, [design, picture, ready, asked, text, terms, units, yarn, title]);
  const fits = made.spec?.construction === spec.construction && (spec.construction !== 'rect' || made.spec.body.pattern === spec.body.pattern) ? design : undefined;
  const squares = useMemo(() => (spec.construction === 'motif' ? motifSizeView(asked) : undefined), [spec.construction, asked]);
  const lucky = useMemo(() => stableStringify(asked) === stableStringify(migrateState({ v: 1, spec: drawn(state.seed, asked.construction) }).spec), [state.seed, asked]);

  const draw = (seed: number) => { patch({ seed }); set(drawn(seed, now.current.spec.construction), true); };
  const onNext = () => draw(now.current.seed + 1);
  const onPick = useCallback((d: Demo) => set(d.spec, true), [set]);
  const count = () => { if (design && isTooBig(design)) setBig(true); else open('counter'); };
  const goTo = (fold: string) => { setTab('change'); requestAnimationFrame(() => toFold(folds.current, fold)); };

  const more: MenuItem[] = [{ label: 'Open in the editor', icon: 'edit', onSelect: () => open('editor') }, { label: 'Tally counter, for rows', icon: 'counter', onSelect: () => navigate('/counter/tally') }, { label: 'Copy share link', icon: 'copy', onSelect: () => copyShareLink(text) }];
  const wrong = ready && design ? faults(design) : [], large = ready && design ? largeWarning(design) : undefined, edge = ready ? design?.checks.edges.find((e) => e.class !== 'ok') : undefined, corner = ready && spec.construction === 'rect' && spec.border.enabled && !!design?.checks.polygon.some((p) => p.class !== 'flat' && !p.intended);
  const far = squares?.wish && squares.off > NEAR ? missWords(squares.now, squares.wish, units, NEAR) : '';
  const work = stitchWord(design);

  return (
    <DesignerShell<BlanketTab> page="blanket" className={`bk-page${design && design.size.achieved.widthCm > 1.12 * design.size.achieved.heightCm ? ' bk-wide' : ''}`} ready={ready}
      kinds={<KindRow label="How the blanket is made" items={WAYS} now={spec.construction} onPick={(k) => { if (k !== spec.construction) set(changeMotifs(now.current.spec, { construction: k as BlanketSpec['construction'] }), true); }} />}
      onCrochet={count} first={shown && !isTooBig(shown.design) ? { key: 'blanket', title: spec.construction === 'rect' ? 'Before the first row' : undefined, body: <BeforeYouStart {...shown} /> } : undefined}
      print={[{ label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The chart of a small piece', onSelect: () => setPaper('chart') }]} onSave={save} more={more}
      piece={{ label: 'The blanket', name: design ? title : 'A blanket', line: design ? `${finished(design, units)}, ${work}` : '',
        picture: picture ? <Picture {...picture} label={`${title}, ${sizeBy(picture.design.size.achieved, units)} ${units}, in its colours`} /> : <div className="bk-stage"><span className="bk-wait" /></div>,
        busy: made.pending ? { words: design ? 'Working it out…' : 'Working out your blanket…', alone: !design } : undefined, bad: error ? 'cannot be made' : wrong.length ? 'see what is wrong' : undefined }}
      surprise={{ onClick: onNext }} history={{ undo, redo }}
      notes={<>
        {error && <div className="bk-error" role="alert"><p><Icon name="alert" size={16} /> <strong>This blanket could not be made.</strong> {design && 'The picture and the pattern are of the last one that worked. '}Your settings are kept, so you can change them.</p><p className="small muted">{error}</p>
          {undo && <Button size="sm" onClick={undo}>Undo the last change</Button>}</div>}
        {wrong.length > 0 && <div className="bk-warn" role="status"><ul>{wrong.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{say(plainFlatness(w))}</span></li>)}</ul>
          {(edge || corner) && <div className="bk-ways-out">
            {edge && <Button variant="primary" size="sm" icon="auto" onClick={() => edit({ border: { ...now.current.spec.border, rowEnds: 'auto' } })}>Fix the sides</Button>}
            {corner && <Button size="sm" icon="auto" onClick={() => edit({ border: { ...now.current.spec.border, layers: now.current.spec.border.layers.map((l) => ({ ...l, corner: 'auto' as const })) } })}>Fix the corners</Button>}
            <Button size="sm" onClick={() => goTo(BORDER_FOLD)}>See the border</Button></div>}</div>}
        {far && <p className="bk-know"><Icon name="alert" size={16} /> <span>That is {far} than you asked for. <button type="button" className="ds-link tap-text" onClick={() => goTo(SIZE_FOLD)}>See the size</button></span></p>}
        {large && <details className="ds-safety"><summary><Icon name="info" size={17} /> <span>A large one: the counter does not take it stitch by stitch. <span className="ds-more">More</span></span></summary><p>{large} <Link to="/counter/tally">Open the tally counter</Link>.</p></details>}
        {ready && <FrozenNote chosen={chosen} />}
      </>}
      designs={<Designs now={designOf(asked)} onPick={onPick} />}
      tab={tab} onTab={setTab} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Controls state={state} edit={edit} patch={patch} design={fits} box={folds} size={squares ? `${sizeBy(squares.now, units)} ${units}` : design && finished(design, units)}
          lucky={<LuckyFold seed={state.seed} way={spec.construction} on={lucky} onDraw={draw} onNext={onNext} />} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: tab === 'pattern' && (shown ? <Written shown={shown} now={ready} earlier={!!error} /> : <Wait />) },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && (shown ? <Chart shown={shown} /> : <Wait />) },
        { id: 'yarn', label: 'Yarn', panel: tab === 'yarn' && (shown ? <YarnAndTime shown={shown} edit={edit} spm={spec.spm ?? 20} /> : <Wait />) },
        { id: 'sim', label: 'In 3D', panel: tab === 'sim' && (shown ? <InSpace shown={shown} /> : <Wait />) },
      ]}
      how={<>
        <p>Choose how it is made, then the size, the colours and the stitch, in any order. The size comes from your gauge or the usual one of the yarn; every stitch is counted and checked.</p>
        <p><b>In rows:</b> worked from a foundation chain, then a border in rounds: across the top, down the row ends, along the foundation chain and up the other side. Corner to corner is one of the stitches: small tiles in slanting rows.</p>
        <p><b>In the round:</b> from the centre out, as a square, a circle, a hexagon, an octagon or a rectangle.</p>
        <p><b>From squares:</b> a grid of squares or hexagons in several colourways, written as one pattern with every piece, its colours and its joins (joined as you go, with a seam in {say('sc')}, or whip stitch).</p>
        <p>The picture is drawn to scale. The chart and the 3D view show a small piece, for the way it is made. Surprise me keeps to the way of making it that you have chosen.</p>
      </>}>
      <Dialog open={big} onClose={() => setBig(false)} sheet title="Too large to count stitch by stitch" footer={<><Button onClick={() => { setBig(false); save(); }}>Save the pattern</Button><Link className="ui-btn ui-btn--primary" to="/counter/tally">Open the tally counter</Link></>}><div className="ds-how"><p>{TOO_BIG_TEXT}</p></div></Dialog>
      {paper && shown && ready && <Paper mark="bk-printing" onDone={noPaper}>{paper === 'pattern' ? <PrintSheet shown={shown} /> : <ChartPaper shown={shown} />}</Paper>}
    </DesignerShell>
  );
}

/** Under the picture, after the size: how much it is to crochet. */
const stitchWord = (d?: BlanketDesign) => d && (d.motif ? `${many(d.motif.grid.length * d.motif.grid[0].length, d.motif.shape)}, ` : '') + many(stitchCounts(d).stitches, 'stitch', 'stitches');
/** Saves the pattern once, however often it is asked for, and opens it in the other parts of the app. */
function useSaveOpen(text: string, source?: { call?: GeneratorCall; entry?: FrozenEntry }) {
  const navigate = useNavigate(), saved = useRef<{ text: string; id: string } | null>(null);
  const ensureSaved = () => {
    const lib = useLibrary.getState();
    if (saved.current?.text === text && lib.records[saved.current.id]) return saved.current.id;
    const existing = Object.values(lib.records).find((r) => r.origin === 'designer' && r.text === text), id = existing?.id ?? lib.create({ text, origin: 'designer', design: savedDesign(source?.call, source?.entry) }).id;
    saved.current = { text, id };
    return id;
  };
  const save = () => {
    const again = Object.values(useLibrary.getState().records).some((r) => r.origin === 'designer' && r.text === text), id = ensureSaved();
    void toastWhenSaved(id, again ? 'Already in My patterns' : 'Saved to My patterns', { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } });
  };
  return { save, open: (feature: string) => navigate(patternHref(feature, ensureSaved())) };
}
