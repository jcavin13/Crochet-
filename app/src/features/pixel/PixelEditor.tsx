/**
 * Pixel Grid Pattern Editor page (`#/pixel`).
 *
 * Interactive rectangular and round pixel crochet designer supporting:
 * - Paint, erase, flood fill, pan, zoom (1x–6x), continuous drag interpolation, undo/redo (Ctrl/Cmd+Z/Y);
 * - Mirror and valid-divisor rotational symmetry while painting (defaults to Off; clear badge when active);
 * - Editable yarn palette (edit colour, rename, add/remove up to 12 colours, or pick presets);
 * - Yarn-handling choice (carried, bobbins, floated) and round stitch-lean options (turn, blo, preshift, continuous);
 * - Technique conversion preserving the painted picture; seeded "Surprise me" keeping user size;
 * - 25 frozen original examples, reopening saved pixel designs, and image import;
 * - Live grid chart SVG, interactive Row-by-row counting guide, plain-language checks + per-colour yarn estimate,
 *   and written pattern with US/UK "Pattern written in" switch.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { patternHref } from '@/app';
import { PIXEL_IS_NEW, ROUND_PIXEL_UNTRIED_NOTE } from '@/app/newFeatures';
import { TermsNote } from '@/app/TermsNote';
import { PALETTES, paletteFrom } from '@/core/blanket/colors';
import { analyzeFlatness, plainFlatness } from '@/core/flatness';
import { compilePattern, copyIn } from '@/core/notation';
import { paramsFile } from '@/core/params';
import {
  PIXEL_EXAMPLES,
  PIXEL_STITCH_KINDS,
  buildRowByRowGuide,
  checkPixelGrid,
  effectiveYarnHandling,
  gridDimensionsMm,
  gridTechnique,
  imageToRectGrid,
  imageToRoundGrid,
  PIXEL_CHART_PRINT,
  PIXEL_CHART_THEME,
  pixelChartToSvg,
  serializeGrid,
  strongestPair,
  writePixelPattern,
  type BaseStitch,
  type LeanRemedy,
  type PixelGrid,
  type PixelStitchKind,
  type PixelTechnique,
  type RectGrid,
  type RoundGrid,
  type YarnHandling,
} from '@/core/pixel';
import { SeedNote, copyShareLink, seedWords } from '@/features/designer/contract';
import { useCopy, useLibrary, useSettings } from '@/store';
import { toastWhenSaved } from '@/app/savedToast';
import { downloadFile } from '@/store/io';
import {
  Badge,
  Button,
  Card,
  Icon,
  IconButton,
  Input,
  Menu,
  Page,
  PageHeader,
  SegmentedControl,
  Select,
  ShapeBadge,
  Slider,
  SplitPane,
  Toggle,
  toast,
} from '@/ui';
import { GridCanvas } from './GridCanvas';
import { useSelectTool } from './SelectTool';
import { useStampTool } from './StampPicker';
import { MOSAIC_GUIDE, asMosaic, changedNote, changedOnly, settle } from './mosaicEdit';
import { useMosaic, type MosaicBrush } from './useMosaic';
import { ShapeSwitch, TECHNIQUES_BY_SHAPE } from './ShapeSwitch';
import { samePicture } from './shapeSwitch';
import { YarnPreview } from './preview/YarnPreview';
import { YarnAmounts } from './amounts/YarnAmounts';
import { useYarnFor } from '@/features/yarn/useYarn';
import {
  addPaletteColor,
  applySurprise,
  availableRoundFolds,
  brushValue,
  clampRoundSymOrder,
  createHistory,
  markEdited,
  startNewDesign,
  floodFillRect,
  floodFillRound,
  paintRectStroke,
  paintRoundStroke,
  pixelSavedDesign,
  pushGroupedHistory,
  pushHistory,
  redoHistory,
  removePaletteColor,
  replanForParams,
  resolveParams,
  restoreSavedPixelState,
  switchTechniqueWithNotice,
  undoHistory,
  updateGridOptions,
  updateGridTitle,
  updatePaletteColor,
  type HistoryStack,
  type PaintTool,
  type PixelEditorState,
  type RectSymmetry,
  type RoundSymmetry,
} from './state';

const RELIEF_LABELS: Record<PixelStitchKind, string> = {
  plain: 'Plain stitch',
  fp: 'Front post (fpdc)',
  bp: 'Back post (bpdc)',
  blo: 'Back loop (blo)',
  flo: 'Front loop (flo)',
  bobble: 'Bobble stitch (5-dc cluster)',
  popcorn: 'Popcorn stitch',
  puff: 'Puff stitch',
  short: 'Short stitch (sc)',
  tall: 'Tall stitch (tr)',
};

const COUNTER_MAX = 50_000;

const mosaicBrush = (s: PixelEditorState): MosaicBrush => {
  const v = brushValue(s);
  return { key: v.kind === 'color' ? v.key : '', erase: s.tool === 'erase', sym: s.rectSymmetry };
};

function activeSymmetryLabel(state: PixelEditorState): string | null {
  if (state.grid.shape === 'rect') {
    if (state.rectSymmetry === 'mirror-x') return 'Symmetry on: Left / Right';
    if (state.rectSymmetry === 'mirror-y') return 'Symmetry on: Top / Bottom';
    if (state.rectSymmetry === 'mirror-xy') return 'Symmetry on: 4-way mirror';
    return null;
  }
  if (state.roundSymmetry === 'mirror') return 'Symmetry on: Mirror';
  if (state.roundSymmetry === 'rot') return `Symmetry on: ${state.roundSymOrder} repeats`;
  if (state.roundSymmetry === 'rot-mirror') return `Symmetry on: ${state.roundSymOrder} repeats & mirror`;
  return null;
}

/**
 * The terms line over the row-by-row guide and the chart: both quote the pattern's stitches, so
 * they use the pattern's own terms (features/README.md "Stitch terms": a screen showing both says
 * which terms each uses).
 */
export function pixelTermsLabel(patternTerms: 'US' | 'UK', appTerms: 'US' | 'UK'): string {
  const own = `Stitch names in ${patternTerms} terms, as the pattern is written`;
  return patternTerms === appTerms ? `${own}.` : `${own} · the app’s own notes use ${appTerms} terms (Settings).`;
}

export function PixelEditor({
  state,
  setState,
}: {
  state: PixelEditorState;
  setState: (next: PixelEditorState) => void;
}) {
  const copy = useCopy();
  const appTerms = useSettings((s) => s.terms);
  const records = useLibrary((s) => s.records);
  const navigate = useNavigate();

  const [pane, setPane] = useState('canvas');
  const [editingPalette, setEditingPalette] = useState(false);
  const [doneRows, setDoneRows] = useState<Set<number>>(() => new Set());
  const [importDither, setImportDither] = useState(false);
  const [importDespeckle, setImportDespeckle] = useState(true);
  const [importMaxColors, setImportMaxColors] = useState(4);
  const [importInvert, setImportInvert] = useState(false);

  const [hist, setHist] = useState<HistoryStack<PixelGrid>>(() => createHistory(state.grid));
  const stateRef = useRef(state);
  stateRef.current = state;
  const strokeBeforeRef = useRef<PixelGrid | null>(null);
  const [strokeFrom, setStrokeFrom] = useState<PixelGrid | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const savedRef = useRef<{ text: string; id: string } | null>(null);

  const params = useMemo(() => resolveParams(state.paramsId), [state.paramsId]);
  const tech = gridTechnique(state.grid);
  const mosaicGrid = asMosaic(state.grid);
  const brushKey = state.grid.palette.some((p) => p.key === state.activeColorKey) ? state.activeColorKey : (state.grid.palette[1] ?? state.grid.palette[0])?.key;

  // Saved pixel designs from My patterns that can be reopened in this editor (E5)
  const savedPixelRecords = useMemo(
    () =>
      Object.values(records)
        .filter((r) => r.design?.settings?.designer === 'pixel')
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [records],
  );

  // Valid exact rotational folds for the current round grid (E2)
  const validFolds = useMemo(
    () => (state.grid.shape === 'round' ? availableRoundFolds(state.grid) : []),
    [state.grid],
  );
  const effectiveFold = useMemo(
    () => (state.grid.shape === 'round' ? clampRoundSymOrder(state.grid, state.roundSymOrder) : state.roundSymOrder),
    [state.grid, state.roundSymOrder],
  );

  const patchState = useCallback(
    (patch: Partial<PixelEditorState>) => {
      setState({ ...stateRef.current, ...patch });
    },
    [setState],
  );

  const mosaic = useMosaic({ grid: state.grid, params, trueAspect: state.trueAspect });
  const mosaicSay = useRef(mosaic.say);
  mosaicSay.current = mosaic.say;

  const commitGrid = useCallback(
    (nextGrid: PixelGrid, extraPatch?: Partial<PixelEditorState>, opts?: { keepExample?: boolean; groupKey?: string; changed?: number; note?: string }) => {
      const s = stateRef.current;
      if (nextGrid === s.grid && !extraPatch) return;
      // mosaic: whatever changed the picture, it ends as one that can be crocheted
      const near = settle(nextGrid);
      let finalGrid = near.grid;
      if (near.changed && samePicture(finalGrid, s.grid)) finalGrid = s.grid;
      mosaicSay.current(finalGrid, opts?.note ?? changedNote(near.changed + (opts?.changed ?? 0)));
      let nextSource = extraPatch?.sourceKind ?? s.sourceKind;
      if (!opts?.keepExample && extraPatch?.sourceKind === undefined && s.sourceKind !== 'custom') {
        // Edits keep the title; only the source changes (an edited example is the user's own design)
        const edited = markEdited(finalGrid, s.sourceKind);
        finalGrid = edited.grid;
        nextSource = edited.sourceKind;
      }
      if (finalGrid !== s.grid) {
        if (opts?.groupKey) {
          setHist((h) => pushGroupedHistory(h, finalGrid, opts.groupKey!));
        } else {
          setHist((h) => pushHistory(h, finalGrid));
        }
      }
      const nextOrder =
        finalGrid.shape === 'round'
          ? clampRoundSymOrder(finalGrid, extraPatch?.roundSymOrder ?? s.roundSymOrder)
          : (extraPatch?.roundSymOrder ?? s.roundSymOrder);
      setState({ ...s, ...extraPatch, grid: finalGrid, sourceKind: nextSource, roundSymOrder: nextOrder });
    },
    [setState],
  );

  // Select and Stamps have buttons under the drawing: on a phone, bring the tools to the top of the
  // screen so that the drawing and those buttons are on it together
  const toolsRef = useRef<HTMLDivElement | null>(null);
  const chooseTool = (tool: PaintTool) => {
    patchState({ tool });
    if ((tool === 'select' || tool === 'stamp') && window.matchMedia('(max-width: 600px)').matches) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame(() => toolsRef.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }));
    }
  };

  const doUndo = useCallback(() => {
    setHist((h) => {
      const next = undoHistory(h);
      if (next !== h) setState({ ...stateRef.current, grid: next.present });
      return next;
    });
  }, [setState]);

  const doRedo = useCallback(() => {
    setHist((h) => {
      const next = redoHistory(h);
      if (next !== h) setState({ ...stateRef.current, grid: next.present });
      return next;
    });
  }, [setState]);

  // Keyboard shortcuts: Ctrl/Cmd+Z (Undo) and Ctrl/Cmd+Shift+Z / Ctrl+Y (Redo)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        doRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doUndo, doRedo]);

  // Interactive painting / erasing / flood fill handler with stroke interpolation (E3)
  const handleCellsAction = useCallback(
    (cells: [number, number][], isStart: boolean) => {
      if (!cells.length) return;
      const s = stateRef.current;
      if (s.tool === 'pan' || s.tool === 'select' || s.tool === 'stamp') return;
      const val = brushValue(s);
      if (s.tool === 'fill') {
        if (!isStart) return;
        const [a, b] = cells[0];
        const filled =
          s.grid.shape === 'rect'
            ? floodFillRect(s.grid, a, b, val, s.rectSymmetry)
            : floodFillRound(s.grid, a, b, val, s.roundSymmetry, clampRoundSymOrder(s.grid, s.roundSymOrder));
        commitGrid(filled);
        return;
      }

      if (isStart) {
        strokeBeforeRef.current = s.grid;
      }
      const m = asMosaic(s.grid);
      if (m && isStart) setStrokeFrom(m);
      const painted = m
        ? mosaic.paint(m, cells, isStart, mosaicBrush(s))
        : s.grid.shape === 'rect'
          ? paintRectStroke(s.grid, cells, val, s.rectSymmetry)
          : paintRoundStroke(s.grid, cells, val, s.roundSymmetry, clampRoundSymOrder(s.grid, s.roundSymOrder));
      if (painted !== s.grid) {
        const edited = markEdited(painted, s.sourceKind);
        // the next squares of a fast stroke can come before the page is drawn again: they go on from here
        stateRef.current = { ...s, grid: edited.grid, sourceKind: edited.sourceKind };
        setState(stateRef.current);
      }
    },
    [commitGrid, setState, mosaic],
  );

  const handleStrokeEnd = useCallback(() => {
    const before = strokeBeforeRef.current;
    strokeBeforeRef.current = null;
    setStrokeFrom(null);
    let after = stateRef.current.grid;
    const m = before && asMosaic(after);
    if (m) {
      after = mosaic.end(m, mosaicBrush(stateRef.current));
      if (after !== m) setState({ ...stateRef.current, grid: after, sourceKind: 'custom' });
    }
    if (before && after !== before) {
      setHist((h) => pushHistory({ ...h, present: before }, after));
    }
  }, [mosaic, setState]);

  // Roll back any stray single-finger tap if the user places a second finger to pinch-zoom (W3)
  const handleStrokeCancel = useCallback(() => {
    const before = strokeBeforeRef.current;
    strokeBeforeRef.current = null;
    setStrokeFrom(null);
    mosaic.cancel();
    if (before && stateRef.current.grid !== before) {
      setState({ ...stateRef.current, grid: before });
    }
  }, [mosaic, setState]);

  const selectTool = useSelectTool({
    active: state.tool === 'select',
    grid: state.grid,
    params,
    trueAspect: state.trueAspect,
    symmetryOn: activeSymmetryLabel(state) !== null,
    commit: commitGrid,
  });
  const stampTool = useStampTool({
    active: state.tool === 'stamp',
    state,
    params,
    symmetryOn: activeSymmetryLabel(state) !== null,
    commit: commitGrid,
  });
  const pointTool = state.tool === 'select' ? selectTool : state.tool === 'stamp' ? stampTool : undefined;

  // Mosaic grids can be large: the pattern, chart and yarn view are made again when the brush is lifted
  const workedGrid = strokeFrom ?? state.grid;

  // Live pattern generation (E1: respects state.terms), compilation, v0.4.4 flatness, checks, guide, SVG chart
  const written = useMemo(
    () =>
      writePixelPattern(workedGrid, {
        params,
        terms: state.terms,
        source: 'original (written for this app)',
        license: 'CC0-1.0',
      }),
    [workedGrid, params, state.terms],
  );

  const compiled = useMemo(() => compilePattern(written.text), [written.text]);

  const flatness = useMemo(() => {
    if (!compiled.pattern || workedGrid.shape !== 'round') return undefined;
    return analyzeFlatness(compiled.pattern.graph, params, { rule: 'v0.4.4' });
  }, [compiled.pattern, workedGrid.shape, params]);

  const yarnInUse = useYarnFor(params);
  const checks = useMemo(
    () =>
      checkPixelGrid(workedGrid, params, {
        flatness,
        pattern: compiled.pattern,
        effectivePlan: written.effectivePlan,
        flatnessConverged: written.flatnessConverged,
        yarn: yarnInUse.spec,
      }),
    [workedGrid, params, flatness, compiled.pattern, written.effectivePlan, written.flatnessConverged, yarnInUse.spec],
  );

  // The guide and the chart legend name the stitches of THIS pattern, so they use the pattern's own
  // terms (the "Pattern written in" switch), and say so when the app setting differs.
  const patternTerms = state.terms;
  const termsLabel = pixelTermsLabel(patternTerms, appTerms);
  const rowGuide = useMemo(
    () => buildRowByRowGuide(workedGrid, patternTerms),
    [workedGrid, patternTerms],
  );

  const chartOptions = useMemo(
    () => ({
      params,
      trueAspect: state.trueAspect,
      terms: patternTerms,
      symmetryOrder:
        workedGrid.shape === 'round'
          ? state.roundSymmetry === 'rot' || state.roundSymmetry === 'rot-mirror'
            ? effectiveFold
            : workedGrid.symmetryOrder
          : undefined,
    }),
    [workedGrid, params, state.trueAspect, patternTerms, state.roundSymmetry, effectiveFold],
  );
  // On screen the chart uses the app's theme tokens (light / dark); the downloaded file keeps fixed
  // light colours so it stays legible outside the app and in print.
  const chartSvg = useMemo(
    () => pixelChartToSvg(workedGrid, { ...chartOptions, colors: PIXEL_CHART_THEME }),
    [workedGrid, chartOptions],
  );

  const dims = useMemo(() => gridDimensionsMm(workedGrid, params), [workedGrid, params]);
  const compileErrors = compiled.diagnostics.filter((d) => d.severity === 'error');
  const nodeCount = compiled.pattern?.graph.nodes.length ?? written.estimatedStitches;
  const tooBigForCounter = nodeCount > COUNTER_MAX;
  const symBadge = activeSymmetryLabel({ ...state, roundSymOrder: effectiveFold });
  const currentYarnHandling = effectiveYarnHandling(state.grid);

  // Save & "Open in…" (E5: keeps written text as the canonical pattern, attaches settings for reopening)
  const ensureSaved = () => {
    const lib = useLibrary.getState();
    if (savedRef.current?.text === written.text && lib.records[savedRef.current.id]) {
      return savedRef.current.id;
    }
    const existing = Object.values(lib.records).find(
      (r) => r.origin === 'designer' && r.text === written.text && r.design?.settings?.designer === 'pixel',
    );
    if (existing) {
      savedRef.current = { text: written.text, id: existing.id };
      return existing.id;
    }
    const rec = lib.create({
      text: written.text,
      origin: 'designer',
      design: pixelSavedDesign(stateRef.current),
    });
    savedRef.current = { text: written.text, id: rec.id };
    return rec.id;
  };

  const handleSave = () => {
    const id = ensureSaved();
    void toastWhenSaved(id, 'Saved to My patterns', { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } });
  };

  // Image import -> offscreen canvas -> pure imageToRectGrid / imageToRoundGrid
  const handleImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode image file'));
        el.src = url;
      });
      URL.revokeObjectURL(url);

      const maxDim = 256;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable in this browser');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const rgba = ctx.getImageData(0, 0, w, h).data;

      const cur = stateRef.current.grid;
      const mosaicOn = !!asMosaic(cur);
      let nextGrid: PixelGrid =
        cur.shape === 'rect'
          ? imageToRectGrid(rgba, w, h, {
              width: cur.width,
              height: cur.height,
              mode: cur.mode,
              params,
              baseStitch: cur.baseStitch,
              c2c: cur.c2c,
              filetMeshWidth: cur.filetMeshWidth,
              maxColors: mosaicOn ? 2 : importMaxColors,
              dither: importDither,
              despeckle: importDespeckle,
              invertFilet: importInvert,
              title: file.name.replace(/\.[^.]+$/, ''),
            })
          : imageToRoundGrid(rgba, w, h, {
              rings: cur.rings,
              mode: cur.mode,
              params,
              baseStitch: cur.baseStitch,
              startSectors: cur.plan[0]?.sectors,
              leanRemedy: cur.leanRemedy,
              maxColors: importMaxColors,
              dither: importDither,
              despeckle: importDespeckle,
              invertFilet: importInvert,
              finishingRound: cur.finishingRound,
              title: file.name.replace(/\.[^.]+$/, ''),
            });

      let note: string | undefined;
      if (mosaicOn) {
        ({ grid: nextGrid, note } = switchTechniqueWithNotice(nextGrid, 'rect-mosaic', params));
        if ((cur as RectGrid).fringe) nextGrid = updateGridOptions(nextGrid, params, { fringe: true });
      }
      commitGrid(nextGrid, undefined, { note });
      setDoneRows(new Set());
      toast(note ? `Image mapped onto grid. ${changedOnly(note)}` : 'Image mapped onto grid');
    } catch (err) {
      toast((err as Error).message || 'Could not import image', { tone: 'error' });
    }
  };

  // E4: Surprise me keeps the user's current grid size
  const handleSurprise = () => {
    const next = applySurprise(stateRef.current, params);
    setHist((h) => pushHistory(h, next.grid));
    setState(next);
    setDoneRows(new Set());
  };

  const toggleRowDone = (rowNum: number) => {
    setDoneRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowNum)) next.delete(rowNum);
      else next.add(rowNum);
      return next;
    });
  };

  const sizeLabel =
    dims.diameterMm !== undefined
      ? `≈ ${(dims.diameterMm / 10).toFixed(1)} cm diameter (est., not measured)`
      : `≈ ${(dims.widthMm / 10).toFixed(1)} × ${(dims.heightMm / 10).toFixed(1)} cm (est., not measured)`;

  const headerActions = (
    <>
      <Button variant="primary" icon="library" onClick={handleSave}>
        Save to my patterns
      </Button>
      <Menu
        label="Open in…"
        trigger={<Button icon="more">Open in…</Button>}
        items={[
          { label: 'Editor', icon: 'edit', onSelect: () => navigate(patternHref('editor', ensureSaved())) },
          { label: 'Symbol chart', icon: 'chart', onSelect: () => navigate(patternHref('chart', ensureSaved())) },
          {
            label: tooBigForCounter ? 'Counter (too big — tally instead)' : 'Counter',
            icon: 'counter',
            onSelect: () =>
              navigate(tooBigForCounter ? '/counter/tally' : patternHref('counter', ensureSaved())),
          },
          'separator',
          { label: 'Copy share link', icon: 'copy', onSelect: () => copyShareLink(written.text) },
        ]}
      />
    </>
  );

  const yarnView = { grid: workedGrid, params, pattern: compiled.pattern, effectivePlan: written.effectivePlan };

  // Left pane: interactive painting canvas + tools + settings
  const canvasPane = (
    <div className="px-col">
      <Card className="px-canvas-card">
        <ShapeSwitch state={state} params={params} commitGrid={(g, patch) => { commitGrid(g, patch); setDoneRows(new Set()); }} patchState={patchState}>
          <div className="px-history" role="group" aria-label="Undo and redo">
            <IconButton icon="undo" label="Undo" disabled={!hist.past.length} onClick={doUndo} />
            <IconButton icon="redo" label="Redo" disabled={!hist.future.length} onClick={doRedo} />
          </div>
        </ShapeSwitch>
        <div className="px-toolbar" ref={toolsRef}>
          <SegmentedControl<PaintTool>
            label="Canvas tool"
            className="px-tools"
            value={state.tool}
            onChange={chooseTool}
            options={[
              { value: 'paint', label: 'Paint' },
              { value: 'erase', label: 'Erase' },
              { value: 'fill', label: 'Fill' },
              { value: 'select', label: 'Select' },
              { value: 'stamp', label: 'Stamps' },
              { value: 'pan', label: 'Pan' },
            ]}
          />
        </div>

        {/* Palette / Brush selector (E6: editable colours & names) */}
        {state.grid.mode === 'color' && (
          <>
            <div className={`px-palette-row px-palette-row--${mosaicGrid ? 'pair' : 'slide'}`} role="group" aria-label="Yarn colours">
              {state.grid.palette.map((c) => {
                const active = (state.tool === 'paint' || state.tool === 'fill' || state.tool === 'stamp') && brushKey === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    className={`px-swatch${active ? ' px-swatch--active' : ''}`}
                    aria-pressed={active}
                    onClick={() =>
                      patchState({
                        activeColorKey: c.key,
                        tool: state.tool === 'fill' || state.tool === 'stamp' ? state.tool : 'paint',
                      })
                    }
                  >
                    <span className="px-swatch__dot" style={{ background: c.hex }} />
                    <span>{c.key} · {c.name}</span>
                  </button>
                );
              })}
              <Button
                size="sm"
                variant="ghost"
                icon="edit"
                aria-label={editingPalette ? 'Done editing colours' : 'Edit colours'}
                onClick={() => setEditingPalette((v) => !v)}
              >
                <span>{editingPalette ? 'Done' : 'Edit'}<span className="px-wide-only">{editingPalette ? ' editing' : ' colours'}</span></span>
              </Button>
            </div>

            {editingPalette && (
              <div className="px-palette-editor" aria-label="Edit yarn palette">
                {state.grid.palette.map((c, idx) => (
                  <div key={c.key} className="px-palette-edit-row">
                    <span className="px-palette-key">{c.key}</span>
                    <input
                      type="color"
                      className="px-color-input"
                      aria-label={`Shade for yarn ${c.key}`}
                      value={c.hex}
                      onChange={(e) =>
                        commitGrid(updatePaletteColor(state.grid, c.key, { hex: e.target.value }), undefined, {
                          groupKey: `palette:hex:${c.key}`,
                        })
                      }
                    />
                    <Input
                      aria-label={`Name for yarn ${c.key}`}
                      value={c.name}
                      onChange={(e) =>
                        commitGrid(updatePaletteColor(state.grid, c.key, { name: e.target.value }), undefined, {
                          groupKey: `palette:name:${c.key}`,
                        })
                      }
                    />
                    {!mosaicGrid && <IconButton
                      icon="trash"
                      label={`Remove yarn ${c.key}`}
                      disabled={idx === 0 || state.grid.palette.length <= 2}
                      onClick={() => {
                        const nextGrid = removePaletteColor(state.grid, c.key);
                        const nextKey =
                          state.activeColorKey === c.key ? (nextGrid.palette[1]?.key ?? nextGrid.palette[0].key) : state.activeColorKey;
                        commitGrid(nextGrid, { activeColorKey: nextKey });
                      }}
                    />}
                  </div>
                ))}
                {mosaicGrid ? <span className="small muted">Mosaic uses two yarns that take turns, row by row. Two that stand well apart, one light and one dark, show the picture best.</span> : <div className="px-actions-row">
                  <Button
                    size="sm"
                    icon="plus"
                    disabled={state.grid.palette.length >= 12}
                    onClick={() => {
                      const added = addPaletteColor(state.grid);
                      if (added.key) commitGrid(added.grid, { activeColorKey: added.key });
                    }}
                  >
                    Add colour
                  </Button>
                  <span className="small muted">Yarn A is the background shade.</span>
                </div>}
              </div>
            )}
          </>
        )}

        {state.grid.mode === 'filet' && (
          <div className="px-palette-row">
            <Badge tone="neutral">Tap or drag with Paint to fill blocks; Erase opens them into spaces.</Badge>
          </div>
        )}

        {state.grid.mode === 'stitch' && (
          <div className="px-palette-row px-palette-row--slide" role="group" aria-label="Relief stitch kind">
            {PIXEL_STITCH_KINDS.map((k) => {
              const active = (state.tool === 'paint' || state.tool === 'fill' || state.tool === 'stamp') && state.activeStitch === k;
              return (
                <button
                  key={k}
                  type="button"
                  className={`px-swatch${active ? ' px-swatch--active' : ''}`}
                  aria-pressed={active}
                  onClick={() =>
                    patchState({
                      activeStitch: k,
                      tool: state.tool === 'fill' || state.tool === 'stamp' ? state.tool : 'paint',
                    })
                  }
                >
                  <span>{copy(RELIEF_LABELS[k])}</span>
                </button>
              );
            })}
          </div>
        )}

        {symBadge && (
          <div className="px-actions-row">
            <Badge tone="accent">{symBadge}</Badge>
          </div>
        )}

        {mosaic.line}

        {/* Interactive Zoomable / Pannable Canvas (E3 / W3) */}
        <GridCanvas
          grid={pointTool?.preview ?? state.grid}
          params={params}
          trueAspect={state.trueAspect}
          tool={state.tool}
          rectSymmetry={state.rectSymmetry}
          roundSymmetry={state.roundSymmetry}
          roundSymOrder={effectiveFold}
          onCellsAction={handleCellsAction}
          onStrokeEnd={handleStrokeEnd}
          onStrokeCancel={handleStrokeCancel}
          onPoint={pointTool?.onPoint}
          overlay={pointTool?.overlay ?? mosaic.overlay}
          actions={
            <>
              <Button size="sm" icon="sparkle" title={seedWords(state.seed + 1)} onClick={handleSurprise}>
                Surprise me
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Start a new blank design"
                onClick={() => commitGrid(startNewDesign(state.grid), { sourceKind: 'custom' })}
              >
                Clear
              </Button>
            </>
          }
        />
        <YarnPreview {...yarnView} place="under">{pointTool?.panel}</YarnPreview>

        {/* Symmetry controls while painting (E2: only exact ring divisors on round grids) */}
        {state.grid.shape === 'rect' ? (
          <div className="px-toolbar">
            <span className="small muted">Symmetry:</span>
            <SegmentedControl<RectSymmetry>
              label="Mirror symmetry"
              value={state.rectSymmetry}
              onChange={(rectSymmetry) => patchState({ rectSymmetry })}
              options={[
                { value: 'none', label: 'Off' },
                { value: 'mirror-x', label: 'Left / Right' },
                { value: 'mirror-y', label: 'Top / Bottom' },
                { value: 'mirror-xy', label: '4-way' },
              ]}
            />
          </div>
        ) : (
          <div className="px-toolbar">
            <span className="small muted">Symmetry:</span>
            <SegmentedControl<RoundSymmetry>
              label="Round symmetry"
              value={state.roundSymmetry}
              onChange={(roundSymmetry) => patchState({ roundSymmetry, roundSymOrder: effectiveFold })}
              options={[
                { value: 'none', label: 'Off' },
                { value: 'mirror', label: 'Mirror' },
                { value: 'rot', label: 'Repeat' },
                { value: 'rot-mirror', label: 'Repeat & mirror' },
              ]}
            />
            {(state.roundSymmetry === 'rot' || state.roundSymmetry === 'rot-mirror') && validFolds.length > 0 && (
              <Select
                aria-label="Matching repeats around"
                value={effectiveFold}
                onChange={(e) => patchState({ roundSymOrder: Number(e.target.value) })}
              >
                {validFolds.map((n) => (
                  <option key={n} value={n}>{n} repeats</option>
                ))}
              </Select>
            )}
          </div>
        )}

        <div className="px-stat-strip" aria-live="polite">
          <b>{sizeLabel}</b>
          <span>· {written.estimatedStitches.toLocaleString('en')} stitches</span>
          <span>· {written.rowCount} {state.grid.shape === 'rect' ? 'rows' : 'rounds'}</span>
        </div>
        {state.sourceKind === 'seed' && <SeedNote seed={state.seed} />}
      </Card>

      {/* Technique, grid size & gauge */}
      <details className="ui-card px-details" open>
        <summary>
          <span>Technique, size &amp; gauge</span>
          <Icon name="chevron-down" size={18} />
        </summary>
        <div className="px-details__body">
          <div className="px-field-grid">
            <label className="ui-field">
              <span className="ui-label">Pattern name</span>
              <Input
                placeholder="Untitled pixel grid"
                value={state.grid.title ?? ''}
                onChange={(e) =>
                  commitGrid(updateGridTitle(state.grid, e.target.value), { sourceKind: 'custom' }, {
                    keepExample: true,
                    groupKey: 'grid:title',
                  })
                }
              />
            </label>
          </div>

          <Select
            label="Technique (converts your current picture)"
            value={tech}
            onChange={(e) => {
              const nextTech = e.target.value as PixelTechnique;
              const { grid: converted, note } = switchTechniqueWithNotice(state.grid, nextTech, params);
              commitGrid(converted, undefined, { note });
              setDoneRows(new Set());
              if (note) toast(nextTech === 'rect-mosaic' ? changedOnly(note) : note); // the whole note stands over the drawing
            }}
          >
            {TECHNIQUES_BY_SHAPE[state.grid.shape].map((t) => (
              <option key={t.id} value={t.id}>{copy(t.label)}</option>
            ))}
          </Select>

          <div className="px-field-grid">
            <Select
              label="Yarn &amp; hook (typical gauge)"
              value={state.paramsId}
              onChange={(e) => {
                const nextId = e.target.value;
                const nextParams = resolveParams(nextId);
                const nextGrid = replanForParams(state.grid, nextParams);
                setHist((h) => pushHistory(h, nextGrid));
                setState({ ...state, paramsId: nextId, grid: nextGrid });
              }}
            >
              {paramsFile.sets.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </Select>

            {state.grid.mode === 'color' && (
              <Select
                label="Palette preset"
                value=""
                onChange={(e) => {
                  const chosen = PALETTES.find((p) => p.id === e.target.value);
                  if (!chosen) return;
                  const nextPal = paletteFrom(mosaicGrid ? strongestPair(chosen.colors) : chosen.colors);
                  const next = { ...state.grid, palette: nextPal };
                  commitGrid(next, { activeColorKey: nextPal[1]?.key ?? 'A' });
                }}
              >
                <option value="">Choose a preset…</option>
                {PALETTES.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            )}
          </div>

          {state.grid.shape === 'rect' ? (
            <div className="px-field-grid">
              <Slider
                label={state.grid.mode === 'filet' ? 'Meshes wide' : state.grid.c2c ? 'Tiles wide' : 'Stitches wide'}
                min={4}
                max={state.grid.c2c ? 24 : state.grid.mode === 'filet' ? 28 : mosaicGrid ? 60 : Math.max(42, state.grid.width)}
                value={state.grid.width}
                onChange={(width) => commitGrid(updateGridOptions(state.grid, params, { width }), undefined, { groupKey: 'slider:width' })}
              />
              <Slider
                label={
                  state.grid.c2c
                    ? 'Tiles tall'
                    : tech === 'rect-relief' && ((state.grid as RectGrid).reliefRowsPerCell ?? (state.grid.baseStitch === 'sc' ? 2 : 1)) === 2
                      ? 'Squares tall (2 rows each)'
                      : 'Rows tall'
                }
                min={mosaicGrid ? 5 : 4}
                max={state.grid.c2c ? 24 : mosaicGrid ? 61 : Math.max(42, state.grid.height)}
                step={mosaicGrid ? 2 : 1}
                value={state.grid.height}
                onChange={(height) => commitGrid(updateGridOptions(state.grid, params, { height }), undefined, { groupKey: 'slider:height' })}
              />
            </div>
          ) : (
            <div className="px-field-grid">
              <Slider
                label="Rounds"
                min={4}
                max={14}
                value={state.grid.rings}
                onChange={(rings) => commitGrid(updateGridOptions(state.grid, params, { rings }), undefined, { groupKey: 'slider:rings' })}
              />
              {state.grid.mode === 'filet' && (
                <Select
                  label="Spaces in the first round"
                  value={state.grid.plan[0]?.sectors ?? 6}
                  onChange={(e) =>
                    commitGrid(updateGridOptions(state.grid, params, { startSectors: Number(e.target.value) }))
                  }
                >
                  <option value={6}>6 spaces</option>
                  <option value={8}>8 spaces</option>
                  <option value={12}>12 spaces</option>
                </Select>
              )}
            </div>
          )}

          {/* Technique-specific options */}
          {tech === 'rect-tapestry' && (
            <div className="px-field-grid">
              <Select
                label="Base stitch"
                value={state.grid.baseStitch}
                onChange={(e) =>
                  commitGrid(updateGridOptions(state.grid, params, { baseStitch: e.target.value as BaseStitch }))
                }
              >
                <option value="sc">{copy('Single crochet (sc — nearly square)')}</option>
                <option value="hdc">{copy('Half double crochet (hdc)')}</option>
                <option value="dc">{copy('Double crochet (dc — tall)')}</option>
              </Select>
              <Select
                label="How unused yarn is handled"
                value={currentYarnHandling}
                onChange={(e) =>
                  commitGrid(updateGridOptions(state.grid, params, { yarnHandling: e.target.value as YarnHandling }))
                }
              >
                <option value="carried">Carried inside stitches (tapestry)</option>
                <option value="bobbins">Separate bobbins per colour block</option>
                <option value="floated">Floated across the back</option>
              </Select>
            </div>
          )}

          {mosaicGrid && (
            <Toggle
              label="Leave the yarn ends as a fringe at both sides"
              checked={!!mosaicGrid.fringe}
              onChange={(fringe) => commitGrid(updateGridOptions(state.grid, params, { fringe }), undefined, { keepExample: true })}
            />
          )}

          {tech === 'rect-filet' && (
            <Select
              label="Filet mesh width"
              value={(state.grid as RectGrid).filetMeshWidth ?? 3}
              onChange={(e) =>
                commitGrid(updateGridOptions(state.grid, params, { filetMeshWidth: Number(e.target.value) as 2 | 3 }))
              }
            >
              <option value={3}>{copy('Classic 3-column mesh (dc, ch 2)')}</option>
              <option value={2}>{copy('Compact 2-column mesh (dc, ch 1 — narrower mesh)')}</option>
            </Select>
          )}

          {tech === 'rect-relief' && (
            <Select
              label="Texture"
              value={(state.grid as RectGrid).reliefRowsPerCell ?? 1}
              onChange={(e) => {
                const rpc = Number(e.target.value) as 1 | 2;
                commitGrid(
                  updateGridOptions(state.grid, params, {
                    reliefRowsPerCell: rpc,
                    baseStitch: rpc === 2 ? 'sc' : 'dc',
                  }),
                );
              }}
            >
              <option value={1}>{copy('Raised stitches: 1 row per square (dc)')}</option>
              <option value={2}>{copy('Bobbles: 2 rows per square (a bobble row, then a plain row back)')}</option>
            </Select>
          )}

          {tech === 'round-tapestry' && (
            <div className="px-field-grid">
              <Select
                label="Base stitch"
                value={state.grid.baseStitch}
                onChange={(e) =>
                  commitGrid(updateGridOptions(state.grid, params, { baseStitch: e.target.value as BaseStitch }))
                }
              >
                <option value="sc">{copy('Single crochet (sc)')}</option>
                <option value="hdc">{copy('Half double crochet (hdc)')}</option>
                <option value="dc">{copy('Double crochet (dc)')}</option>
              </Select>
              <Select
                label="How rounds keep straight"
                value={(state.grid as RoundGrid).leanRemedy ?? 'turn'}
                onChange={(e) =>
                  commitGrid(updateGridOptions(state.grid, params, { leanRemedy: e.target.value as LeanRemedy }))
                }
              >
                <option value="turn">Turn every round (cancels slant)</option>
                <option value="blo">{copy('Back loop only (blo — right side facing)')}</option>
                <option value="preshift">Pre-shift pattern against slant (unturned)</option>
                <option value="none">Continuous unturned rounds</option>
              </Select>
              <Select
                label="How unused yarn is handled"
                value={currentYarnHandling === 'bobbins' ? 'carried' : currentYarnHandling}
                onChange={(e) =>
                  commitGrid(updateGridOptions(state.grid, params, { yarnHandling: e.target.value as YarnHandling }))
                }
              >
                <option value="carried">Carried inside stitches (tapestry)</option>
                <option value="floated">Floated across the back</option>
              </Select>
            </div>
          )}

          {tech === 'round-filet' && (
            <div className="px-actions-row">
              <Toggle
                label={copy('Add sc finishing border')}
                checked={!!(state.grid as RoundGrid).finishingRound}
                onChange={(finishingRound) => commitGrid(updateGridOptions(state.grid, params, { finishingRound }))}
              />
              <Toggle
                label="Colour stripes by ring"
                checked={!!(state.grid as RoundGrid).ringColors?.length}
                onChange={(ringStripes) => commitGrid(updateGridOptions(state.grid, params, { ringStripes }))}
              />
              <Toggle
                label="Hoop mounting note"
                checked={!!(state.grid as RoundGrid).hoopNote}
                onChange={(hoopNote) => commitGrid(updateGridOptions(state.grid, params, { hoopNote }))}
              />
            </div>
          )}

          {state.grid.shape === 'rect' && (
            <Toggle
              label="Show true stitch proportions"
              checked={state.trueAspect}
              onChange={(trueAspect) => patchState({ trueAspect })}
            />
          )}
        </div>
      </details>

      {/* Examples, saved pixel designs (E5) & image import */}
      <details className="ui-card px-details">
        <summary>
          <span>Examples, saved grids &amp; image import</span>
          <Icon name="chevron-down" size={18} />
        </summary>
        <div className="px-details__body">
          {savedPixelRecords.length > 0 && (
            <Select
              label="Reopen one of your saved pixel grids"
              value=""
              onChange={(e) => {
                const rec = savedPixelRecords.find((r) => r.id === e.target.value);
                const restored = restoreSavedPixelState(rec);
                if (!restored || !rec) return;
                setHist((h) => pushHistory(h, restored.grid));
                setState(restored);
                setDoneRows(new Set());
                toast(`Reopened “${rec.title}”`);
              }}
            >
              <option value="">Choose a saved design…</option>
              {savedPixelRecords.map((r) => (
                <option key={r.id} value={r.id}>{r.title}</option>
              ))}
            </Select>
          )}

          <Select
            label="Load an original example"
            value=""
            onChange={(e) => {
              const ex = PIXEL_EXAMPLES.find((x) => x.id === e.target.value);
              if (!ex) return;
              const nextGrid = ex.build();
              setHist((h) => pushHistory(h, nextGrid));
              setState({
                ...state,
                grid: nextGrid,
                shapePair: undefined,
                earlierPictures: undefined,
                paramsId: ex.paramsId,
                sourceKind: 'example',
                activeColorKey: nextGrid.palette[1]?.key ?? nextGrid.palette[0]?.key ?? 'A',
                roundSymOrder:
                  nextGrid.shape === 'round'
                    ? clampRoundSymOrder(nextGrid, state.roundSymOrder)
                    : state.roundSymOrder,
              });
              setDoneRows(new Set());
              toast(`Loaded ${ex.title}`);
            }}
          >
            <option value="">Choose one of {PIXEL_EXAMPLES.length} examples…</option>
            {PIXEL_EXAMPLES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} — {copy(ex.matrixCell)}
              </option>
            ))}
          </Select>

          <hr className="px-divider" />

          <div className="px-actions-row">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="px-file-input"
              onChange={(e) => void handleImageFile(e)}
            />
            <Button icon="upload" onClick={() => fileInputRef.current?.click()}>
              Import image onto grid
            </Button>
            <Toggle label="Smooth single dots" checked={importDespeckle} onChange={setImportDespeckle} />
            <Toggle label="Blend shades (more colour changes)" checked={importDither} onChange={setImportDither} />
            {state.grid.mode === 'filet' && (
              <Toggle label="Swap filled and open" checked={importInvert} onChange={setImportInvert} />
            )}
          </div>
          {state.grid.mode === 'color' && !mosaicGrid && (
            <Slider
              label="Colours extracted from image"
              min={2}
              max={6}
              value={importMaxColors}
              onChange={setImportMaxColors}
            />
          )}
        </div>
      </details>
    </div>
  );

  // Right pane: stacked cards (no nested tab bar — E7!) for Chart, Row-by-row guide, Checks, Written pattern
  const outputPane = (
    <div className="px-col">
      <YarnPreview {...yarnView} place="side" />
      {/* 1. Grid chart */}
      <Card className="px-canvas-card">
        <div className="px-toolbar">
          <strong>Grid chart</strong>
          <span className="px-toolbar__spacer" />
          <Button
            size="sm"
            icon="download"
            onClick={() =>
              downloadFile({
                name: `${(state.grid.title ?? 'pixel-chart').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`,
                content: pixelChartToSvg(state.grid, { ...chartOptions, colors: PIXEL_CHART_PRINT }),
                mime: 'image/svg+xml',
              })
            }
          >
            Download chart
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon="download"
            onClick={() =>
              downloadFile({
                name: `${(state.grid.title ?? 'pixel-grid').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.grid.json`,
                content: serializeGrid(state.grid),
                mime: 'application/json',
              })
            }
          >
            Save grid copy
          </Button>
        </div>
        <p className="muted small terms-note" data-terms-label="chart">{termsLabel}</p>
        <div className="px-chart-box" dangerouslySetInnerHTML={{ __html: chartSvg }} />
      </Card>

      {/* 2. Row-by-row counting guide (E9) */}
      <details className="ui-card px-details" open>
        <summary>
          <span>
            Row-by-row guide{' '}
            <Badge tone="neutral">{rowGuide.length} {state.grid.shape === 'rect' ? 'rows' : 'rounds'}</Badge>
          </span>
          <Icon name="chevron-down" size={18} />
        </summary>
        <div className="px-details__body">
          <div className="px-actions-row">
            <span className="small muted">
              Follow each line in working direction. Arrows are as seen on the chart (the right side):{' '}
              {state.grid.shape === 'round'
                ? '↺ counter-clockwise, ↻ clockwise (turned rounds).'
                : state.grid.mode === 'color' && state.grid.c2c
                  ? 'Row 1 starts in the bottom-left corner.'
                  : mosaicGrid
                    ? `every row starts at stitch 1, at the right edge, and is worked with the right side facing. ${copyIn(MOSAIC_GUIDE, patternTerms)}`
                  : 'RS rows run ← from the right edge, WS rows →.'}{' '}
              Tap a row to cross it off as you crochet.
            </span>
            {doneRows.size > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setDoneRows(new Set())}>
                Reset ticks
              </Button>
            )}
          </div>
          <p className="muted small terms-note" data-terms-label="guide">{termsLabel}</p>
          <ul className="px-guide-list" aria-label="Row-by-row counting guide">
            {rowGuide.map((entry) => {
              const done = doneRows.has(entry.rowNumber);
              return (
                <li key={entry.rowNumber}>
                  <button
                    type="button"
                    className={`px-guide-row${mosaicGrid ? ' px-guide-row--long' : ''}${done ? ' px-guide-row--done' : ''}`}
                    aria-pressed={done}
                    onClick={() => toggleRowDone(entry.rowNumber)}
                  >
                    <span className="px-guide-row__label">{entry.label}</span>
                    <span className="px-guide-row__dir">{entry.direction}</span>
                    <span className="px-guide-row__runs">{entry.runs}</span>
                    <span className="px-guide-row__total">{entry.totalLabel}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </details>

      {/* 3. Craft & flatness checks + per-colour yarn estimate (B1-B3) */}
      <details className="ui-card px-details" open>
        <summary>
          <span>
            Craft &amp; flatness checks{' '}
            {checks.ok && compileErrors.length === 0 ? (
              <Badge tone="ok">OK</Badge>
            ) : (
              <Badge tone="warning">
                {checks.warnings.length + (compileErrors.length > 0 ? 1 : 0)} to check
              </Badge>
            )}
          </span>
          <Icon name="chevron-down" size={18} />
        </summary>
        <div className="px-details__body">
          <div className="px-metrics">
            {state.grid.mode === 'color' && (
              <>
                <div className="px-metric">
                  <span className="px-metric__label">
                    Most colours in one {state.grid.shape === 'rect' ? 'row' : 'round'}
                  </span>
                  <span className="px-metric__val">{checks.metrics.maxColorsPerRow}</span>
                </div>
                {currentYarnHandling === 'floated' && (
                  <div className="px-metric">
                    <span className="px-metric__label">Longest float</span>
                    <span className="px-metric__val">{checks.metrics.longestFloat} stitches</span>
                  </div>
                )}
                <div className="px-metric">
                  <span className="px-metric__label">{mosaicGrid ? (mosaicGrid.fringe ? 'Yarn ends, two in every row (left as a fringe)' : 'Yarn ends to weave in, two in every row') : 'Yarn ends to weave in (est.)'}</span>
                  <span className="px-metric__val">{checks.metrics.estimatedEnds}</span>
                </div>
              </>
            )}
            <div className="px-metric">
              <span className="px-metric__label">Lone single stitches</span>
              <span className="px-metric__val">{checks.metrics.isolatedCells}</span>
            </div>
            {state.grid.shape === 'round' && checks.metrics.seamMotifRings > 0 && (
              <div className="px-metric">
                <span className="px-metric__label">Join seam runs through the picture</span>
                <span className="px-metric__val">
                  {checks.metrics.seamMotifRings} round{checks.metrics.seamMotifRings === 1 ? '' : 's'}
                </span>
              </div>
            )}
            <div className="px-metric">
              <span className="px-metric__label">Pattern status</span>
              <span className="px-metric__val">
                {compileErrors.length === 0 ? 'Good to crochet' : `${compileErrors.length} issues`}
              </span>
            </div>
          </div>

          {checks.metrics.yarnByColor.length > 0 && (
            <div className="px-col" style={{ gap: 'var(--s-1)' }}>
              <span className="small muted">
                Yarn estimate (est., not measured — total ≈ {checks.metrics.totalYarnMeters.toFixed(0)} m /{' '}
                {checks.metrics.totalYarnYards.toFixed(0)} yd, {checks.metrics.yarnIncludesAllowance ? 'spare included' : 'without spare'}). Per colour, with balls and cost: under Yarn needed.
              </span>
            </div>
          )}

          {state.grid.shape === 'round' &&
            checks.metrics.seamCutsMotif &&
            checks.metrics.suggestedSeamSpoke !== (state.grid.seamSpoke ?? 0) && (
              <div>
                <Button
                  size="sm"
                  onClick={() =>
                    commitGrid(updateGridOptions(state.grid, params, { seamSpoke: checks.metrics.suggestedSeamSpoke }))
                  }
                >
                  Move join seam to position {checks.metrics.suggestedSeamSpoke + 1} (into background)
                </Button>
              </div>
            )}

          {PIXEL_IS_NEW && state.grid.shape === 'round' && (
            <p className="small muted px-new-note">{ROUND_PIXEL_UNTRIED_NOTE}</p>
          )}

          {flatness && flatness.applicable && (
            <div className="px-col" style={{ gap: 'var(--s-2)' }}>
              <div className="px-actions-row">
                <strong className="small">Flatness check:</strong>
                <ShapeBadge
                  shape={flatness.worst ? (flatness.worst.class === 'cup' ? 'cup' : 'ruffle') : 'flat'}
                  qualifier={
                    !flatness.worst && flatness.rounds.some((r) => r.afterBlocking)
                      ? 'after-blocking'
                      : !flatness.worst && flatness.rounds.some((r) => r.slackOnly)
                        ? 'loose-loops'
                        : undefined
                  }
                />
              </div>
              <ul className="px-warn-list">
                {flatness.rounds.map((r) => (
                  <li key={r.round} className="px-warn-item">
                    <span>{copy(plainFlatness(r.message))}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {checks.warnings.length === 0 ? (
            <p className="small muted">No craft warnings for this grid.</p>
          ) : (
            <ul className="px-warn-list">
              {checks.warnings.map((w, idx) => (
                <li
                  key={`${w.code}-${idx}`}
                  className={`px-warn-item${w.severity === 'warning' ? ' px-warn-item--warning' : ''}`}
                >
                  <Badge tone={w.severity === 'warning' ? 'warning' : 'info'}>
                    {w.severity === 'warning' ? 'Warning' : 'Note'}
                  </Badge>
                  <span>{copy(w.message)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      <YarnAmounts grid={workedGrid} params={params} metrics={checks.metrics} yarn={yarnInUse} />

      {/* 4. Written pattern with US/UK switch (E1, E8) */}
      <details className="ui-card px-details" open>
        <summary>
          <span>Written pattern ({state.terms} terms)</span>
          <Icon name="chevron-down" size={18} />
        </summary>
        <div className="px-details__body">
          <div className="px-toolbar">
            <SegmentedControl<'US' | 'UK'>
              label="Pattern written in"
              value={state.terms}
              onChange={(terms) => patchState({ terms })}
              options={[
                { value: 'US', label: 'US terms' },
                { value: 'UK', label: 'UK terms' },
              ]}
            />
            <span className="px-toolbar__spacer" />
            <Button
              size="sm"
              icon="copy"
              onClick={() => {
                void navigator.clipboard.writeText(written.text).then(
                  () => toast('Pattern copied'),
                  () => toast('Could not copy pattern', { tone: 'error' }),
                );
              }}
            >
              Copy pattern
            </Button>
            <Button
              size="sm"
              icon="download"
              onClick={() =>
                downloadFile({
                  name: `${(state.grid.title ?? 'pixel-pattern').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.cro`,
                  content: written.text + '\n',
                  mime: 'text/plain;charset=utf-8',
                })
              }
            >
              Download pattern
            </Button>
          </div>
          <TermsNote text={written.text} />
          <pre className="px-pattern-pre">{written.text}</pre>
        </div>
      </details>
    </div>
  );

  return (
    <Page wide className="px-page">
      <PageHeader
        kicker="Design studio"
        title="Pixel grid"
        description={copy(
          'Paint tapestry, corner-to-corner, mosaic, filet lace or relief stitch pictures on flat or round grids. Every design builds a checked written pattern.',
        )}
        actions={headerActions}
      />
      <SplitPane
        label="Pixel grid editor"
        className="px-split"
        columns="minmax(320px, 500px) minmax(0, 1fr)"
        active={pane}
        onActiveChange={setPane}
        panes={[
          { id: 'canvas', label: 'Paint & setup', content: canvasPane },
          { id: 'output', label: 'Chart & pattern', content: outputPane },
        ]}
      />
    </Page>
  );
}
