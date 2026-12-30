/**
 * Pixel pictures (`#/pixel`), on the shared page of the designers. The piece is the picture, in squares or in yarn; it is painted in a
 * room of its own that fills the screen (PaintRoom.tsx). Everything else about it is under "Change it" (Settings.tsx); the pattern, the
 * chart, the rows to tick off and the yarn have a tab each (Results.tsx). Flat and round are kept side by side (shapeSwitch.ts).
 */
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { patternHref } from '@/app';
import { DesignerShell, TAB_WORDS } from '@/app/DesignerShell';
import { PIXEL_IS_NEW, ROUND_PIXEL_UNTRIED_NOTE } from '@/app/newFeatures';
import { toastWhenSaved } from '@/app/savedToast';
import { analyzeFlatness } from '@/core/flatness';
import { compilePattern } from '@/core/notation';
import { buildRowByRowGuide, checkPixelGrid, gridDimensionsMm, PIXEL_CHART_THEME, pixelChartToSvg, writePixelPattern, type PixelExampleSpec, type PixelGrid } from '@/core/pixel';
import { copyShareLink } from '@/features/designer/contract';
import { Paper } from '@/features/designer/Paper';
import { useYarnFor } from '@/features/yarn/useYarn';
import { useCopy, useLibrary, useSettings } from '@/store';
import { Button, SegmentedControl, toast, type MenuItem } from '@/ui';
import { YarnAmounts } from './amounts/YarnAmounts';
import { StillGrid } from './GridCanvas';
import { activeSymmetryLabel, PaintRoom, ROOM_WIDE } from './PaintRoom';
import { useMedia, useYarnLayout, useYarnViews, YarnPicture, YarnWords, type YarnLayout } from './preview/YarnPreview';
import { BeforeYouStart, ChartPaper, ChartTab, Flatness, LookOut, pixelTermsLabel, PrintSheet, rowsWord, RowsTab, Written, type ChartOptions, type Shown } from './Results';
import { useSelectTool } from './SelectTool';
import { Settings } from './Settings';
import { samePicture } from './shapeSwitch';
import { EarlierNote, ShapeRow } from './ShapeSwitch';
import { useStampTool } from './StampPicker';
import { Designs, startGrids } from './Starts';
import { applySurprise, clampRoundSymOrder, pixelSavedDesign, resolveParams, startNewDesign, updateGridOptions, type PixelEditorState } from './state';
import { useEditing } from './useEditing';

const COUNTER_MAX = 50_000;
export type PixelTab = 'change' | 'pattern' | 'chart' | 'rows' | 'yarn';

export function PixelEditor({ state, setState, tab: first = 'change', painting: open = false }: {
  state: PixelEditorState;
  setState: (next: PixelEditorState) => void;
  /** the tab, and the painting room, to begin with (the tests) */
  tab?: PixelTab;
  painting?: boolean;
}) {
  const copy = useCopy(), appTerms = useSettings((s) => s.terms), records = useLibrary((s) => s.records), navigate = useNavigate();
  const [tab, setTab] = useState<PixelTab>(first), [painting, setPainting] = useState(open), [paper, setPaper] = useState<'pattern' | 'chart' | null>(null), noPaper = useRef(() => setPaper(null)).current;
  const [done, setDone] = useState<ReadonlySet<number>>(() => new Set()), afresh = () => setDone(new Set());

  const params = useMemo(() => resolveParams(state.paramsId), [state.paramsId]), { grid } = state;
  const editing = useEditing({ state, setState, params }), { now, patch, commit, replace, undo, redo, can, strokeFrom, mosaic } = editing;

  /* ---- the painting room ---- */
  const symmetryOn = activeSymmetryLabel(state) !== null;
  const select = useSelectTool({ here: painting, active: painting && state.tool === 'select', grid, params, trueAspect: state.trueAspect, symmetryOn, commit });
  const stamp = useStampTool({ active: painting && state.tool === 'stamp', state, params, symmetryOn, commit });
  const views = useYarnViews(), roomWide = useMedia(ROOM_WIDE, true), [instead, setInstead] = useState(false);
  const toPaint = () => { setInstead(false); setPainting(true); };
  // (leaving in the middle of a stroke finishes it)
  const leave = () => { editing.endStroke(); setPainting(false); };

  /* ---- what the picture comes to ---- */
  // Mosaic grids can be large: the pattern, chart and yarn view are made again when the brush is lifted. While somebody paints and
  // nothing of it is in sight, on a phone, it waits until the room is left.
  const inSight = painting ? (roomWide ? views.room : instead) : true, last = useRef(grid);
  if (inSight) last.current = strokeFrom ?? grid;
  const worked = last.current;

  const written = useMemo(() => writePixelPattern(worked, { params, terms: state.terms, source: 'original (written for this app)', license: 'CC0-1.0' }), [worked, params, state.terms]);
  const compiled = useMemo(() => compilePattern(written.text), [written.text]);
  const flatness = useMemo(() => (compiled.pattern && worked.shape === 'round' ? analyzeFlatness(compiled.pattern.graph, params, { rule: 'v0.4.4' }) : undefined), [compiled.pattern, worked.shape, params]);
  const yarn = useYarnFor(params);
  const checks = useMemo(
    () => checkPixelGrid(worked, params, { flatness, pattern: compiled.pattern, effectivePlan: written.effectivePlan, flatnessConverged: written.flatnessConverged, yarn: yarn.spec }),
    [worked, params, flatness, compiled.pattern, written.effectivePlan, written.flatnessConverged, yarn.spec],
  );
  const dims = useMemo(() => gridDimensionsMm(worked, params), [worked, params]);
  const size = dims.diameterMm !== undefined ? `${(dims.diameterMm / 10).toFixed(1)} cm across` : `${(dims.widthMm / 10).toFixed(1)} × ${(dims.heightMm / 10).toFixed(1)} cm`;
  const title = grid.title || 'Untitled picture', errors = compiled.diagnostics.filter((d) => d.severity === 'error').length;
  const shown: Shown = { grid: worked, params, text: written.text, terms: state.terms, termsLabel: pixelTermsLabel(state.terms, appTerms), title, size, stitches: written.estimatedStitches, rows: written.rowCount, checks, flatness, errors };

  const turns = state.roundSymmetry === 'rot' || state.roundSymmetry === 'rot-mirror';
  const chart = useMemo<ChartOptions>(() => ({
    params, trueAspect: state.trueAspect, terms: state.terms,
    symmetryOrder: worked.shape === 'round' ? (turns ? clampRoundSymOrder(worked, state.roundSymOrder) : worked.symmetryOrder) : undefined,
  }), [worked, params, state.trueAspect, state.terms, turns, state.roundSymOrder]);
  // On screen the chart uses the app's theme (light or dark); the downloaded and the printed one have fixed light colours.
  const svg = useMemo(() => (tab === 'chart' ? pixelChartToSvg(worked, { ...chart, colors: PIXEL_CHART_THEME }) : ''), [tab, worked, chart]);
  const guide = useMemo(() => (tab === 'rows' ? buildRowByRowGuide(worked, state.terms) : []), [tab, worked, state.terms]);
  const layout = useYarnLayout({ grid: worked, params, pattern: compiled.pattern, effectivePlan: written.effectivePlan }, painting ? inSight : views.piece);

  /* ---- keep it, crochet it ---- */
  const saved = useRef<{ text: string; id: string } | null>(null);
  const ensureSaved = () => {
    const lib = useLibrary.getState();
    if (saved.current?.text === written.text && lib.records[saved.current.id]) return saved.current.id;
    const there = Object.values(lib.records).find((r) => r.origin === 'designer' && r.text === written.text && r.design?.settings?.designer === 'pixel');
    const id = there?.id ?? lib.create({ text: written.text, origin: 'designer', design: pixelSavedDesign(now.current) }).id;
    saved.current = { text: written.text, id };
    return id;
  };
  const go = (feature: string) => navigate(patternHref(feature, ensureSaved()));
  const save = () => { const id = ensureSaved(); void toastWhenSaved(id, 'Saved to My patterns', { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } }); };
  const tooBig = (compiled.pattern?.graph.nodes.length ?? written.estimatedStitches) > COUNTER_MAX;
  const again = useMemo(() => Object.values(records).filter((r) => r.design?.settings?.designer === 'pixel').sort((a, b) => b.updatedAt - a.updatedAt), [records]);
  const more: MenuItem[] = [
    { label: 'Open in the editor', icon: 'edit', onSelect: () => go('editor') }, { label: 'Large chart', icon: 'chart', onSelect: () => go('chart') },
    { label: 'Copy share link', icon: 'copy', onSelect: () => copyShareLink(written.text) },
  ];

  /* ---- something else in the place of the picture ---- */
  const surprise = () => { replace(applySurprise(now.current, params)); afresh(); };
  const design = useMemo(() => (state.sourceKind === 'example' ? [...startGrids()].find(([, g]) => g.title === grid.title && samePicture(g, grid))?.[0] : undefined), [state.sourceKind, grid]);
  const pick = (ex: PixelExampleSpec) => {
    const s = now.current, next = ex.build(), own = s.sourceKind === 'custom';
    replace({
      ...s, grid: next, shapePair: undefined, earlierPictures: undefined, paramsId: ex.paramsId, sourceKind: 'example', activeColorKey: next.palette[1]?.key ?? next.palette[0]?.key ?? 'A',
      roundSymOrder: next.shape === 'round' ? clampRoundSymOrder(next, s.roundSymOrder) : s.roundSymOrder,
    });
    afresh();
    toast(`Loaded ${ex.title}${own ? '. Undo brings your picture back' : ''}`);
  };
  const starts = useRef({ pick, empty: () => {} });
  starts.current = { pick, empty: () => { commit(startNewDesign(now.current.grid), { sourceKind: 'custom' }); afresh(); toPaint(); } };
  const onPick = useRef((e: PixelExampleSpec) => starts.current.pick(e)).current, onEmpty = useRef(() => starts.current.empty()).current;

  const m = checks.metrics, seam = worked.shape === 'round' && m.seamCutsMotif && m.suggestedSeamSpoke !== (worked.seamSpoke ?? 0) && (
    <Button size="sm" onClick={() => commit(updateGridOptions(grid, params, { seamSpoke: m.suggestedSeamSpoke }))}>Move join seam to position {m.suggestedSeamSpoke + 1} (into background)</Button>
  );
  const flat = grid.shape === 'rect';

  return (
    <DesignerShell<PixelTab> page="pixel" kind={flat ? 'flat' : 'round'} className="px-page" ready
      kinds={<ShapeRow state={state} params={params} commit={(g, p) => { commit(g, p); afresh(); }} />}
      onCrochet={() => (tooBig ? navigate('/counter/tally') : go('counter'))} first={{ key: `pixel-${grid.shape}`, title: flat ? 'Before the first row' : undefined, body: <BeforeYouStart shown={shown} /> }}
      print={[{ label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The chart', onSelect: () => setPaper('chart') }]} onSave={save} more={more}
      piece={{ label: 'The picture', name: title, line: <>≈ {size} (estimate), {written.rowCount} {rowsWord(worked, written.rowCount)}<span className="px-many">, {written.estimatedStitches.toLocaleString('en')} stitches</span></>,
        picture: <Piece grid={worked} state={state} yarn={views.piece ? layout : undefined} title={title} covered={painting} params={params} onPaint={toPaint} />,
        corner: <>
          <SegmentedControl<'squares' | 'yarn'> label="The picture in squares or in yarn" className="px-view" value={views.piece ? 'yarn' : 'squares'} onChange={(v) => views.setPiece(v === 'yarn')} options={[{ value: 'squares', label: 'Squares' }, { value: 'yarn', label: 'In yarn' }]} />
          <Button variant="primary" icon="edit" className="px-paint" onClick={toPaint}>Paint</Button>
        </> }}
      surprise={{ onClick: surprise }} history={{ undo: can.undo ? undo : undefined, redo: can.redo ? redo : undefined }}
      safety={!flat && PIXEL_IS_NEW ? { short: ROUND_PIXEL_UNTRIED_NOTE, whole: flatness ? <Flatness flatness={flatness} /> : null } : undefined}
      notes={<>
        <EarlierNote state={state} commit={commit} patch={patch} />
        {mosaic.note && <p className="px-note" role="status">{mosaic.note}</p>}
        <LookOut shown={shown} seam={seam} />
        {views.piece && layout && !painting && <YarnWords grid={worked} params={params} layout={layout} />}
      </>}
      designs={<Designs shape={grid.shape} now={design} onPick={onPick} onEmpty={onEmpty} />}
      tab={tab} onTab={setTab} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Settings state={state} params={params} size={size} saved={again} commit={commit} replace={replace} patch={patch} afresh={afresh} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: tab === 'pattern' && <Written shown={shown} seam={seam} /> },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && <ChartTab shown={shown} svg={svg} options={chart} /> },
        { id: 'rows', label: flat ? 'Rows' : 'Rounds', panel: tab === 'rows' && <RowsTab shown={shown} guide={guide} done={done} onReset={afresh} onTick={(row) => setDone((was) => { const next = new Set(was); if (!next.delete(row)) next.add(row); return next; })} /> },
        { id: 'yarn', label: 'Yarn', panel: tab === 'yarn' && <YarnAmounts grid={worked} params={params} metrics={checks.metrics} yarn={yarn} /> },
      ]}
      how={<>
        <p>{copy('Paint a picture in tapestry, corner-to-corner, mosaic, filet lace or relief stitches, on a flat grid worked in rows or on a round one worked from the centre: choose Flat or Round above the drawing.')}</p>
        <p>Tap the picture, or Paint, and the grid fills the screen, with its brushes, colours, stamps and mirror. Done brings you back; every stroke is kept as you make it, and Undo works on both sides.</p>
        <p>Every design makes a checked written pattern, square by square. Surprise me keeps the shape, the technique and the size you have.</p>
      </>}>
      {painting && <PaintRoom state={state} params={params} wide={roomWide} editing={editing} tool={state.tool === 'select' ? select : state.tool === 'stamp' ? stamp : undefined} title={title} onDone={leave}
        yarn={{ layout, beside: views.room, setBeside: views.setRoom, instead, setInstead }} />}
      {paper && <Paper mark="px-printing" onDone={noPaper}>{paper === 'pattern' ? <PrintSheet shown={shown} /> : <ChartPaper shown={shown} options={chart} />}</Paper>}
    </DesignerShell>
  );
}

/** The picture on the page, whole and still; a tap on it opens the painting room. While that covers it, it keeps what it showed. */
function Piece({ covered, ...now }: { grid: PixelGrid; state: PixelEditorState; params: ReturnType<typeof resolveParams>; yarn?: YarnLayout; title: string; onPaint: () => void; covered: boolean }) {
  const last = useRef(now); if (!covered) last.current = now;
  const { grid, state, params, yarn, title } = last.current;
  return (
    <div className="px-piece" data-yarn={!!yarn || undefined}>
      {yarn ? <YarnPicture layout={yarn} params={params} title={title} />
        : <StillGrid grid={grid} params={params} trueAspect={state.trueAspect} label={`${title}, in squares: ${grid.shape === 'rect' ? `${grid.width} wide, ${grid.height} tall` : `${grid.rings} rounds`}`} />}
      {/* (for a finger or a mouse; the button Paint is there for the keyboard) */}
      <button type="button" className="px-piece__tap" tabIndex={-1} aria-hidden="true" onClick={now.onPaint} />
    </div>
  );
}
